-- =====================================================================
-- 10 — Administration : version de référence des fonctions de droits,
--      double vérification obligatoire pour les administrateurs,
--      adresse du projet sortie du code.
-- =====================================================================
--
-- Ce que fait ce fichier (chantier « revue complète », points B16, F9, F10) :
--
--  1. current_user_is_admin() : UNE seule version de référence. Elle remplace
--     les définitions de _claude_sec_durcissement_2.sql et de
--     _claude_admin_tour.sql (ces deux fichiers sont désormais OBSOLÈTES pour
--     cette fonction : ne plus les rejouer sans réappliquer celui-ci après).
--     Nouveauté : un administrateur n'est reconnu comme tel QUE si sa session a
--     passé la double vérification (niveau « aal2 » : mot de passe + code à
--     6 chiffres d'une application d'authentification). Un mot de passe volé ne
--     suffit plus pour agir en administrateur.
--
--  2. protect_profile_privileges() : UNE seule version de référence (remplace
--     _claude_sec_privileges.sql et _claude_admin_tour.sql). Même règles
--     qu'avant ; le contrôle « est-ce un administrateur ? » passe désormais par
--     current_user_is_admin(), donc par la double vérification.
--
--  3. call_edge_function() : l'adresse du projet Supabase n'est plus écrite en
--     dur ; elle est lue dans le coffre (secret « project_url »). Ce fichier
--     dépose la valeur actuelle si le secret n'existe pas encore.
--
-- Ordre : à appliquer en premier parmi les fichiers 10 à 19 (les fichiers 11
-- à 14 utilisent call_edge_function et current_user_is_admin).
--
-- AVANT d'appliquer : mettre en ligne la version du site qui contient l'écran
-- « Double vérification » de l'administration (src/components/admin/AdminMfaGate.tsx),
-- puis ouvrir /admin pour enregistrer son application d'authentification.
-- Sinon les écrans d'administration renverront « Réservé aux administrateurs »
-- jusqu'à l'enregistrement du code.
--
-- Secours (téléphone perdu) : dans Supabase Studio > Authentication > Users,
-- ouvrir le compte administrateur et supprimer son facteur « TOTP », puis en
-- enregistrer un nouveau depuis /admin.
--
-- Idempotent : peut être rejoué sans effet de bord.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Qui est administrateur : is_admin ET session en double vérification
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()), false)
     AND COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
$$;

COMMENT ON FUNCTION public.current_user_is_admin() IS
  'Version de référence (supabase/migrations_revue/10_admin_reference.sql) : administrateur ET session aal2 (code à 6 chiffres passé).';

REVOKE ALL ON FUNCTION public.current_user_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_is_admin() TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2) Colonnes sensibles du profil : version de référence
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  caller_is_admin boolean := false;
BEGIN
  -- clé de service, cron, éditeur SQL, ou fonction admin_* déjà vérifiée
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;

  -- même règle que partout ailleurs : administrateur en double vérification
  caller_is_admin := public.current_user_is_admin();

  -- Jamais modifiables depuis l'application en dehors des fonctions admin_*.
  -- (Nommer un admin se fait en SQL ; une formule change par le paiement ou
  -- par admin_set_plan ; une suspension par admin_suspend_user.)
  NEW.is_admin               := OLD.is_admin;
  NEW.plan_type              := OLD.plan_type;
  NEW.stripe_customer_id     := OLD.stripe_customer_id;
  NEW.stripe_subscription_id := OLD.stripe_subscription_id;
  NEW.suspended_at           := OLD.suspended_at;
  NEW.suspended_reason       := OLD.suspended_reason;

  -- Niveau de qualification du repreneur : décidé par un admin
  IF NEW.buyer_level IS DISTINCT FROM OLD.buyer_level AND NOT caller_is_admin THEN
    NEW.buyer_level := OLD.buyer_level;
  END IF;

  -- Vérification d'identité : le membre peut seulement la DEMANDER
  -- (aucune / refusée → en attente). C'est l'administration qui décide.
  IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status THEN
    IF caller_is_admin THEN
      NULL;
    ELSIF caller = OLD.id
      AND COALESCE(OLD.kyc_status, 'none') IN ('none', 'rejected')
      AND NEW.kyc_status = 'pending' THEN
      NULL;
    ELSE
      NEW.kyc_status := OLD.kyc_status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.protect_profile_privileges() IS
  'Version de référence (supabase/migrations_revue/10_admin_reference.sql).';

DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileges
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileges();

-- ---------------------------------------------------------------------
-- 3) Adresse du projet dans le coffre, plus dans le code
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'project_url') THEN
    -- valeur actuelle du projet : à changer dans le coffre si le projet change
    PERFORM vault.create_secret('https://uspqseorjkaqxcmliamg.supabase.co', 'project_url',
      'Adresse du projet Supabase, lue par public.call_edge_function()');
  END IF;
END $$;

-- Variante avec délai d'attente choisi (tâches longues : résumé, relances).
CREATE OR REPLACE FUNCTION public.call_edge_function(fn text, body jsonb, timeout_ms integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  base text := rtrim(COALESCE(public.secret('project_url'), ''), '/');
BEGIN
  IF base = '' THEN
    RAISE WARNING '[call_edge_function] secret « project_url » absent du coffre : % non appelée', fn;
    RETURN;
  END IF;
  -- nom de fonction : lettres, chiffres et tirets seulement
  IF fn !~ '^[a-z0-9-]+$' THEN
    RAISE WARNING '[call_edge_function] nom de fonction refusé : %', fn;
    RETURN;
  END IF;
  PERFORM net.http_post(
    url := base || '/functions/v1/' || fn,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || public.secret('service_role_key')),
    body := body,
    timeout_milliseconds := GREATEST(1000, LEAST(COALESCE(timeout_ms, 15000), 120000))
  );
EXCEPTION WHEN others THEN
  RAISE WARNING '[call_edge_function] % : %', fn, sqlerrm;
END;
$$;

-- Forme courte utilisée par les déclencheurs (15 secondes).
CREATE OR REPLACE FUNCTION public.call_edge_function(fn text, body jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT public.call_edge_function(fn, body, 15000)
$$;

REVOKE ALL ON FUNCTION public.call_edge_function(text, jsonb, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.call_edge_function(text, jsonb) FROM PUBLIC, anon, authenticated;

-- Les tâches planifiées passent elles aussi par call_edge_function (plus
-- d'adresse en dur). La tâche reconcile-stripe garde sa clé dédiée : elle
-- n'est reprogrammée ici que si elle existe déjà sous l'ancienne forme.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'renewal-reminder') THEN
    PERFORM cron.unschedule('renewal-reminder');
    PERFORM cron.schedule('renewal-reminder', '0 8 * * *',
      $cron$SELECT public.call_edge_function('renewal-reminder', '{}'::jsonb, 30000)$cron$);
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'match-digest') THEN
    PERFORM cron.unschedule('match-digest');
    PERFORM cron.schedule('match-digest', '0 9 * * *',
      $cron$SELECT public.call_edge_function('match-digest', '{}'::jsonb, 60000)$cron$);
  END IF;
END $$;

COMMIT;

-- Contrôles (lecture seule) :
--   SELECT public.secret('project_url');                 -- l'adresse du projet
--   SELECT prosrc FROM pg_proc WHERE proname = 'current_user_is_admin';  -- contient « aal2 »
--   SELECT jobname, command FROM cron.job;               -- plus d'adresse en dur (sauf reconcile-stripe)
