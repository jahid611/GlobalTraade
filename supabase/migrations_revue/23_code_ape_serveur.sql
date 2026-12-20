-- =====================================================================
-- 23 — Prospection : le verrou du code APE tenu par la base
-- Chantier « revue complète », point B11 — décembre 2026
-- =====================================================================
-- Règle des formules : seul Business (ou un admin) prospecte n'importe quel
-- secteur. En dessous, la prospection est limitée au code APE de SA propre
-- entreprise (profiles.ape_code).
--
-- Avant : la règle n'existait que dans l'écran Radar. profiles.ape_code se
-- modifiait librement par l'API : il suffisait de le changer avant chaque
-- recherche pour prospecter tous les secteurs, et d'ajouter à son CRM des
-- entreprises de n'importe quel secteur.
--
-- Après :
--   1. profiles.ape_code : en dessous de Business, se renseigne librement la
--      première fois, puis ne change qu'une fois tous les 30 jours (une erreur
--      de saisie reste corrigeable, la rotation de secteur ne l'est plus).
--      Nouvelle colonne ape_code_updated_at, tenue par la base.
--   2. prospects (CRM de prospection) : en dessous de Business, une entreprise
--      ajoutée doit avoir le code APE du membre.
--   3. Le relais de recherche du site (functions/api/recherche-entreprises.js)
--      impose de son côté le code APE du membre aux recherches (même commit).
--
-- Limite assumée : l'API « Recherche d'entreprises » de l'État est publique ;
-- ce qu'on protège, ce sont les outils de Globly (CRM, contacts, envois).
--
-- Les admins et le service_role ne sont pas limités. Idempotent, une seule
-- transaction.
-- =====================================================================

BEGIN;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ape_code_updated_at timestamptz;

-- « 10.71C », « 1071c », « 10 71 C » → « 1071C »
CREATE OR REPLACE FUNCTION public.normalize_ape(p text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT NULLIF(upper(regexp_replace(COALESCE(p, ''), '[^0-9A-Za-z]', '', 'g')), '')
$$;
GRANT EXECUTE ON FUNCTION public.normalize_ape(text) TO anon, authenticated, service_role;

-- La formule de l'appelant permet-elle de prospecter tous les secteurs ?
CREATE OR REPLACE FUNCTION public.current_user_prospects_freely()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_is_admin()
      OR COALESCE((SELECT p.plan_type FROM public.profiles p WHERE p.id = auth.uid()), 'free') = 'business'
$$;
REVOKE ALL ON FUNCTION public.current_user_prospects_freely() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_prospects_freely() TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- 1) profiles.ape_code
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_ape_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Seule la base écrit la date de changement.
  IF TG_OP = 'UPDATE' THEN
    NEW.ape_code_updated_at := OLD.ape_code_updated_at;
  ELSE
    NEW.ape_code_updated_at := NULL;
  END IF;

  IF public.normalize_ape(NEW.ape_code) IS NOT DISTINCT FROM public.normalize_ape(
       CASE WHEN TG_OP = 'UPDATE' THEN OLD.ape_code END) THEN
    RETURN NEW; -- pas de changement réel
  END IF;

  IF NOT public.is_trusted_writer()
     AND TG_OP = 'UPDATE'
     AND public.normalize_ape(OLD.ape_code) IS NOT NULL
     AND NOT public.current_user_prospects_freely()
     AND OLD.ape_code_updated_at IS NOT NULL
     AND OLD.ape_code_updated_at > now() - interval '30 days' THEN
    RAISE EXCEPTION 'Votre code APE a été modifié il y a moins de 30 jours. La formule Business permet de prospecter tous les secteurs.'
      USING ERRCODE = 'P0001', HINT = 'ape_locked';
  END IF;

  NEW.ape_code_updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_ape_code() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_ape_code ON public.profiles;
CREATE TRIGGER trg_guard_ape_code
  BEFORE INSERT OR UPDATE OF ape_code, ape_code_updated_at ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_ape_code();

-- ---------------------------------------------------------------------
-- 2) prospects : en dessous de Business, uniquement son propre secteur
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_prospect_ape()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mine text;
BEGIN
  IF public.is_trusted_writer() OR public.current_user_prospects_freely() THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE'
     AND public.normalize_ape(NEW.code_ape) IS NOT DISTINCT FROM public.normalize_ape(OLD.code_ape) THEN
    RETURN NEW; -- fiche CRM mise à jour sans toucher au secteur
  END IF;

  SELECT public.normalize_ape(p.ape_code) INTO mine FROM public.profiles p WHERE p.id = auth.uid();
  IF mine IS NULL THEN
    RAISE EXCEPTION 'Renseignez d''abord le code APE de votre entreprise.'
      USING ERRCODE = 'P0001', HINT = 'ape_required';
  END IF;
  IF public.normalize_ape(NEW.code_ape) IS DISTINCT FROM mine THEN
    RAISE EXCEPTION 'Votre formule limite la prospection à votre propre secteur (code APE %).', mine
      USING ERRCODE = 'P0001', HINT = 'ape_locked';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_prospect_ape() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_prospect_ape ON public.prospects;
CREATE TRIGGER trg_guard_prospect_ape
  BEFORE INSERT OR UPDATE OF code_ape ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.guard_prospect_ape();

COMMIT;
