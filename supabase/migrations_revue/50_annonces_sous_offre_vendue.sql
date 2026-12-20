-- ============================================================================
-- 50 — Annonces « sous offre » et « vendue »
-- Chantier revue, section E14. À exécuter dans Supabase Studio > SQL Editor,
-- APRÈS accord de l'utilisateur. Idempotent : peut être relancé sans risque.
--
-- Avant : une vente conclue se traduisait par la SUPPRESSION de l'annonce, et
-- rien ne disait qu'une négociation était en cours. Désormais :
--   - 'under_offer' (« Sous offre ») : une offre est en discussion ; l'annonce
--     reste visible et on peut encore contacter le vendeur ;
--   - 'sold' (« Vendue ») : vente conclue ; l'annonce reste visible avec un
--     bandeau (preuve que le site vend), sans prise de contact, puis elle est
--     supprimée automatiquement 90 jours après la vente.
-- Le vendeur choisit l'état depuis son tableau de bord (fonction
-- set_listing_sale_status ci-dessous) au lieu de supprimer son annonce.
--
-- Dépend de : _claude_listing_lifecycle.sql (colonnes du cycle de vie),
-- _claude_sec_durcissement_3.sql (guard_nda), _claude_admin_tour.sql
-- (is_trusted_writer, current_user_is_admin).
--
-- À NOTER pour la section B (quotas) : enforce_publication_quota compte
-- encore les annonces 'sold' comme actives (status <> 'inactive'). Une vente
-- conclue ne devrait plus occuper la place de publication : remplacer ce test
-- par status NOT IN ('inactive', 'sold') dans la version de référence de
-- cette fonction (non modifiée ici pour ne pas écraser le verrou ajouté en B9).
-- ============================================================================

-- 1) Les nouveaux états autorisés
ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_status_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_status_check
  CHECK (status IN ('active', 'pending_renewal', 'inactive', 'under_offer', 'sold'));

-- Date de la vente : sert à retirer l'annonce vendue au bout de 90 jours.
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS sold_at timestamptz;

-- La colonne doit être lisible comme les autres colonnes du cycle de vie
-- (droits par colonne : voir _claude_listings_lock_columns.sql).
GRANT SELECT (sold_at) ON public.listings TO anon, authenticated;

-- 2) Garde-fou : une vente conclue est définitive pour le vendeur
--    (seuls l'administration et le serveur peuvent la défaire), et la date
--    de vente est toujours posée par la base.
CREATE OR REPLACE FUNCTION public.guard_listing_sale_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'sold'
     AND NOT (public.is_trusted_writer() OR public.current_user_is_admin()) THEN
    RAISE EXCEPTION 'Cette annonce est vendue : son état ne peut plus changer.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.status = 'sold' THEN
    NEW.sold_at := now();
  ELSIF OLD.status = 'sold' THEN
    NEW.sold_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_listing_sale_status ON public.listings;
CREATE TRIGGER trg_guard_listing_sale_status
  BEFORE UPDATE OF status ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.guard_listing_sale_status();

-- 3) Le vendeur change l'état de son annonce : en vente / sous offre / vendue.
--    Une annonce en pause se réactive d'abord (confirm_listing_active, qui
--    passe par le contrôle du quota de publication).
CREATE OR REPLACE FUNCTION public.set_listing_sale_status(p_listing_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_status text;
BEGIN
  IF p_status NOT IN ('active', 'under_offer', 'sold') THEN
    RAISE EXCEPTION 'État inconnu : %', p_status USING ERRCODE = '22023';
  END IF;

  SELECT owner_id, status INTO v_owner, v_status
  FROM public.listings WHERE id = p_listing_id
  FOR UPDATE;

  IF v_owner IS NULL OR v_owner IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Annonce introuvable ou non autorisée' USING ERRCODE = '42501';
  END IF;
  IF v_status = 'sold' THEN
    RAISE EXCEPTION 'Cette annonce est vendue : son état ne peut plus changer.' USING ERRCODE = '42501';
  END IF;
  IF v_status = 'inactive' THEN
    RAISE EXCEPTION 'Réactivez d''abord cette annonce.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.listings
  SET status = p_status,
      -- Changer l'état vaut confirmation : l'annonce est suivie par son vendeur.
      last_confirmed_at = now(),
      renewal_requested_at = NULL,
      renewal_reminder_sent_at = NULL,
      inactive_since = NULL
  WHERE id = p_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_listing_sale_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_sale_status(uuid, text) TO authenticated;

-- 4) Cycle de vie quotidien (remplace la version de _claude_listing_lifecycle.sql)
--    - « sous offre » sans nouvelle du vendeur pendant 90 jours : même relance
--      qu'une annonce en vente (l'annonce passe « à confirmer ») ;
--    - « vendue » depuis 90 jours : supprimée.
CREATE OR REPLACE FUNCTION public.process_listing_lifecycle()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 90 jours sans confirmation -> demande de renouvellement
  UPDATE public.listings
  SET status = 'pending_renewal',
      renewal_requested_at = now(),
      renewal_reminder_sent_at = NULL
  WHERE status IN ('active', 'under_offer')
    AND last_confirmed_at < now() - interval '90 days';

  -- 10 jours sans réponse à la relance -> annonce en pause
  UPDATE public.listings
  SET status = 'inactive',
      inactive_since = now()
  WHERE status = 'pending_renewal'
    AND renewal_requested_at < now() - interval '10 days';

  -- 30 jours en pause -> suppression définitive
  DELETE FROM public.listings
  WHERE status = 'inactive'
    AND inactive_since < now() - interval '30 days';

  -- Vendue depuis 90 jours -> suppression (l'exemple a assez servi)
  DELETE FROM public.listings
  WHERE status = 'sold'
    AND sold_at < now() - interval '90 days';
END;
$$;

-- 5) Data room : une annonce « sous offre » reste ouverte aux repreneurs
--    (une offre n'est pas une vente). Même fonction que dans
--    _claude_sec_durcissement_3.sql, seul le test d'état change.
CREATE OR REPLACE FUNCTION public.guard_nda() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_status text;
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;
  SELECT owner_id, status INTO v_owner, v_status FROM listings WHERE id = NEW.listing_id;
  IF TG_OP = 'INSERT' THEN
    IF NEW.buyer_id = v_owner THEN
      RAISE EXCEPTION 'Le vendeur ne signe pas l''engagement de sa propre annonce.' USING ERRCODE = '42501';
    END IF;
    IF v_status IS NULL OR v_status NOT IN ('active', 'under_offer') THEN
      RAISE EXCEPTION 'Cette annonce n''est pas en ligne.' USING ERRCODE = '42501';
    END IF;
    IF NOT (public.current_user_is_paid()
            OR public.current_user_has_unlock('listing', NEW.listing_id)
            OR public.current_user_is_admin()) THEN
      RAISE EXCEPTION 'Débloquez cette annonce pour accéder à sa data room.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status NOT IN ('pending', 'signed') THEN NEW.status := 'pending'; END IF;
    NEW.signed_at := CASE WHEN NEW.status = 'signed' THEN now() END;
    NEW.created_at := now();
  ELSE
    NEW.listing_id := OLD.listing_id;
    NEW.buyer_id := OLD.buyer_id;
    NEW.created_at := OLD.created_at;
    NEW.signature_text := OLD.signature_text;
    NEW.signed_at := CASE WHEN NEW.status = 'signed' AND OLD.status IS DISTINCT FROM 'signed'
                          THEN now() ELSE OLD.signed_at END;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_nda() FROM PUBLIC, anon, authenticated;
-- (le déclencheur trg_guard_nda existe déjà et appelle cette fonction)

-- 6) La vue listings_secure n'a pas besoin de changer : elle renvoie déjà
--    toutes les annonces sauf celles en pause (hors propriétaire et admin).
--    Les états 'under_offer' et 'sold' y passent donc, avec leur colonne status.
--    (sold_at n'y figure pas : l'interface n'en a pas besoin.)
