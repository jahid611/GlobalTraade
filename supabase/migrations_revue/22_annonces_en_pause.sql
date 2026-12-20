-- =====================================================================
-- 22 — Annonces en pause : invisibles pour le public
-- Chantier « revue complète », point B10 — décembre 2026
-- =====================================================================
-- Une annonce « en pause » (status = 'inactive' : le vendeur l'a retirée, ou
-- elle n'a pas été confirmée à temps) ne doit plus être lisible que par son
-- propriétaire et les administrateurs.
--
-- Deux portes restaient ouvertes :
--   1. la TABLE public.listings : sa règle de lecture « Listings publics »
--      valait USING (true). Nom, prix, adresse, photos d'une annonce en pause
--      restaient lisibles par n'importe qui, en interrogeant la table directement ;
--   2. la VUE public.listings_secure : le filtre existe depuis
--      _claude_sec_durcissement_2.sql, mais rien ne garantissait qu'il soit
--      appliqué en production (le schéma de référence SCHEMA.md, de juillet,
--      ne l'a pas). On la redéclare ici, complète, avec le filtre.
--
-- Exception volontaire sur la TABLE : l'acheteur qui a SIGNÉ l'engagement de
-- confidentialité garde l'accès à la fiche de base (nom, adresse…) : sans
-- cela, la règle de stockage de la data room (qui lit listings) lui couperait
-- l'accès aux documents dès que le vendeur met l'annonce en pause en pleine
-- négociation. Les chiffres et le texte restent, eux, derrière la vue.
--
-- La partie écran (annonce en pause ouverte depuis le tableau de bord) est
-- traitée par le chantier marketplace (fichiers 50–59, appliqués APRÈS
-- celui-ci : s'ils redéfinissent listings_secure, ils doivent garder le filtre).
--
-- Idempotent, une seule transaction.
-- =====================================================================

BEGIN;

-- Lecture de SES propres engagements, sans repasser par les règles RLS de
-- ndas (qui lisent elles-mêmes listings : sans SECURITY DEFINER, la règle de
-- listings bouclerait sur celle de ndas).
CREATE OR REPLACE FUNCTION public.current_user_signed_nda(p_listing uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.ndas n
    WHERE n.listing_id = p_listing AND n.buyer_id = auth.uid() AND n.status = 'signed'
  )
$$;
REVOKE ALL ON FUNCTION public.current_user_signed_nda(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_signed_nda(uuid) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 1) Table listings : une seule règle de lecture.
-- ---------------------------------------------------------------------
-- Les règles de lecture s'additionnent (OU) : il suffit qu'une ancienne règle
-- « tout le monde » traîne (init_new_project.sql en créait une) pour que le
-- filtre ne serve à rien. On retire donc TOUTES les règles SELECT de la table
-- avant de poser la nôtre.
DO $$
DECLARE pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'listings' AND cmd = 'SELECT'
  LOOP
    RAISE NOTICE 'listings : règle de lecture retirée « % »', pol.policyname;
    EXECUTE format('DROP POLICY %I ON public.listings', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "Listings publics" ON public.listings FOR SELECT
USING (
  status IS DISTINCT FROM 'inactive'
  OR owner_id = auth.uid()
  OR public.current_user_is_admin()
  OR public.current_user_signed_nda(id)
);

-- ---------------------------------------------------------------------
-- 2) Vue listings_secure : définition complète de référence.
-- ---------------------------------------------------------------------
-- = _claude_sec_durcissement_2.sql (masquage SIRET, chiffres, texte) +
--   colonnes pays de _claude_multi_pays_1.sql, dans le même ordre (obligatoire
--   pour CREATE OR REPLACE VIEW). Seule la clause WHERE compte ici.
CREATE OR REPLACE VIEW public.listings_secure
WITH (security_invoker = false) AS
SELECT
  l.id, l.name,
  CASE WHEN COALESCE(l.hide_siret, false) AND NOT (acc.is_admin OR acc.is_owner)
       THEN NULL ELSE l.siret END AS siret,
  l.industry, l.address, l.lat, l.lng, l.location,
  l.price, l.rent, l.employees, l.surface,
  l.created_at, l.owner_id, l.logo_url, l.website_url, l.hide_siret, l.image_urls,
  l.established_year, l.requires_nda, l.management_type, l.client_concentration,
  l.digital_maturity, l.market_trend, l.is_premium, l.updated_at, l.status,
  l.last_confirmed_at, l.renewal_requested_at, l.inactive_since,
  l.renewal_reminder_sent_at, l.boosted_until, l.share_financials,
  CASE WHEN g.fin_ok  THEN l.revenue_n1 END AS revenue_n1,
  CASE WHEN g.fin_ok  THEN l.revenue_n2 END AS revenue_n2,
  CASE WHEN g.fin_ok  THEN l.revenue_n3 END AS revenue_n3,
  CASE WHEN g.fin_ok  THEN l.ebitda     END AS ebitda,
  CASE WHEN g.full_ok THEN l.description        END AS description,
  CASE WHEN g.full_ok THEN l.reason_for_selling END AS reason_for_selling,
  CASE WHEN g.full_ok THEN l.lease_details      END AS lease_details,
  (SELECT count(*) FROM public.listing_views v WHERE v.listing_id = l.id) AS view_count,
  (SELECT count(*) FROM public.favorites f WHERE f.listing_id = l.id) AS favorites_count,
  l.country, l.region, l.city, l.postal_code
FROM public.listings l
CROSS JOIN LATERAL (
  SELECT
    public.current_user_is_admin() AS is_admin,
    COALESCE(l.owner_id = auth.uid(), false) AS is_owner,
    public.current_user_is_paid() AS is_paid,
    public.current_user_has_unlock('listing', l.id) AS is_unlocked
) acc
CROSS JOIN LATERAL (
  SELECT
    (acc.is_admin OR acc.is_owner OR acc.is_paid OR acc.is_unlocked) AS full_ok,
    (acc.is_admin OR acc.is_owner
       OR ((acc.is_paid OR acc.is_unlocked) AND COALESCE(l.share_financials, false))) AS fin_ok
) g
-- En pause : seulement le propriétaire et les admins.
WHERE l.status IS DISTINCT FROM 'inactive' OR acc.is_owner OR acc.is_admin;

REVOKE ALL ON public.listings_secure FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.listings_secure TO anon, authenticated;

COMMIT;

-- Vérification :
--   set local role anon;
--   select count(*) from public.listings where status = 'inactive';         -- attendu : 0
--   select count(*) from public.listings_secure where status = 'inactive';  -- attendu : 0
