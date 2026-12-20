-- =====================================================================
-- 14 — Données personnelles : export, suppression du compte, purge des
--      pièces d'identité
-- =====================================================================
--
-- Ce que fait ce fichier (chantier « revue complète », points A5, A6, A7) :
--
--  1. account_data_export(membre) : rassemble en JSON toutes les lignes qui
--     se rattachent au membre (toutes les tables du schéma public qui pointent
--     vers auth.users ou profiles), plus les informations de connexion.
--     Utilisée par la fonction export-my-data (Réglages > « Exporter mes données »).
--  2. account_prepare_deletion(membre) : prépare la suppression du compte en
--     défaisant les liens qui empêcheraient de supprimer l'utilisateur
--     (colonnes sans « ON DELETE CASCADE ») : remis à vide si possible, sinon
--     lignes supprimées. La fonction delete-account supprime ensuite les
--     fichiers puis l'utilisateur (le reste part en cascade).
--  3. kyc_documents : date de décision de chaque vérification d'identité.
--     RÈGLE DE CONSERVATION : la pièce d'identité est supprimée du stockage
--     30 jours après la décision (validée ou refusée). La fonction kyc-purge,
--     lancée chaque jour à 04:10, fait la suppression et note la date.
--     Un nouveau dépôt remet le compteur à zéro.
--
-- Les deux premières fonctions ne sont exécutables qu'avec la clé de service.
--
-- Ordre : après 10 à 13. Déployer les fonctions export-my-data,
-- delete-account et kyc-purge avant ou juste après ce fichier.
--
-- Idempotent : peut être rejoué sans effet de bord.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Export de toutes les données d'un membre
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_data_export(p_user uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fk record;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  account jsonb;
BEGIN
  SELECT jsonb_build_object(
           'id', u.id, 'email', u.email, 'phone', u.phone,
           'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
           'email_confirmed_at', u.email_confirmed_at)
    INTO account
  FROM auth.users u WHERE u.id = p_user;
  IF account IS NULL THEN
    RAISE EXCEPTION 'Membre introuvable' USING ERRCODE = '22023';
  END IF;

  -- chaque colonne du schéma public qui pointe vers le membre
  FOR fk IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col, cl.relname AS tname
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND array_length(c.conkey, 1) = 1
      AND n.nspname = 'public'
      AND c.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
    ORDER BY cl.relname, a.attname
  LOOP
    EXECUTE format(
      'SELECT COALESCE(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) FROM (SELECT * FROM %s WHERE %I = $1 LIMIT 5000) t',
      fk.tbl, fk.col)
      INTO rows USING p_user;
    IF jsonb_array_length(rows) > 0 THEN
      result := jsonb_set(result, ARRAY[fk.tname],
        COALESCE(result -> fk.tname, '{}'::jsonb) || jsonb_build_object(fk.col, rows));
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'format', 'globly-export-1',
    'generated_at', now(),
    'account', account,
    'tables', result);
END;
$$;
REVOKE ALL ON FUNCTION public.account_data_export(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_data_export(uuid) TO service_role;

-- ---------------------------------------------------------------------
-- 2) Préparation de la suppression d'un compte
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.account_prepare_deletion(p_user uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fk record;
  n bigint;
  done jsonb := '[]'::jsonb;
BEGIN
  -- marque l'opération comme serveur (déclencheurs de protection)
  PERFORM set_config('globly.admin_op', '1', true);

  -- liens sans suppression en cascade : on les défait avant de supprimer l'utilisateur
  FOR fk IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col, a.attnotnull AS notnull, c.confdeltype AS deltype
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND array_length(c.conkey, 1) = 1
      AND n.nspname = 'public'
      AND c.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
      AND c.confdeltype IN ('a', 'r')
  LOOP
    IF fk.notnull THEN
      EXECUTE format('DELETE FROM %s WHERE %I = $1', fk.tbl, fk.col) USING p_user;
    ELSE
      EXECUTE format('UPDATE %s SET %I = NULL WHERE %I = $1', fk.tbl, fk.col, fk.col) USING p_user;
    END IF;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN
      done := done || jsonb_build_object('table', fk.tbl::text, 'column', fk.col, 'rows', n,
                                         'action', CASE WHEN fk.notnull THEN 'deleted' ELSE 'nulled' END);
    END IF;
  END LOOP;

  RETURN jsonb_build_object('unlinked', done);
END;
$$;
REVOKE ALL ON FUNCTION public.account_prepare_deletion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_prepare_deletion(uuid) TO service_role;

-- ---------------------------------------------------------------------
-- 3) Pièces d'identité : date de décision et purge à 30 jours
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kyc_documents (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  decided_at timestamptz,
  purged_at  timestamptz
);
COMMENT ON TABLE public.kyc_documents IS
  'Cycle de vie des pièces d''identité : supprimées du stockage 30 jours après la décision (fonction kyc-purge).';
ALTER TABLE public.kyc_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kyc_documents FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_kyc_documents()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.kyc_status IS NOT DISTINCT FROM OLD.kyc_status THEN RETURN NULL; END IF;
  IF NEW.kyc_status IN ('verified', 'rejected') THEN
    INSERT INTO public.kyc_documents (user_id, decided_at, purged_at) VALUES (NEW.id, now(), NULL)
    ON CONFLICT (user_id) DO UPDATE SET decided_at = now(), purged_at = NULL;
  ELSIF NEW.kyc_status = 'pending' THEN
    INSERT INTO public.kyc_documents (user_id, decided_at, purged_at) VALUES (NEW.id, NULL, NULL)
    ON CONFLICT (user_id) DO UPDATE SET decided_at = NULL, purged_at = NULL;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_kyc_documents() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_kyc_documents ON public.profiles;
CREATE TRIGGER trg_kyc_documents
  AFTER UPDATE OF kyc_status ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_kyc_documents();

-- Décisions déjà prises : date du dernier avis d'identité, sinon aujourd'hui
-- (les documents anciens seront donc supprimés dans 30 jours au plus tard).
INSERT INTO public.kyc_documents (user_id, decided_at)
SELECT p.id,
       COALESCE((SELECT max(n.created_at) FROM public.member_notices n
                 WHERE n.user_id = p.id AND n.kind IN ('kyc_verified', 'kyc_rejected')), now())
FROM public.profiles p
WHERE p.kyc_status IN ('verified', 'rejected')
ON CONFLICT (user_id) DO NOTHING;

-- Membres dont la pièce doit être supprimée maintenant.
CREATE OR REPLACE FUNCTION public.kyc_documents_due(p_days integer DEFAULT 30)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.user_id
  FROM public.kyc_documents d
  JOIN public.profiles p ON p.id = d.user_id
  WHERE d.purged_at IS NULL
    AND d.decided_at IS NOT NULL
    AND d.decided_at < now() - make_interval(days => GREATEST(p_days, 1))
    AND COALESCE(p.kyc_status, 'none') IN ('verified', 'rejected')
  LIMIT 500
$$;
REVOKE ALL ON FUNCTION public.kyc_documents_due(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kyc_documents_due(integer) TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'kyc-purge') THEN
    PERFORM cron.unschedule('kyc-purge');
  END IF;
  PERFORM cron.schedule('kyc-purge', '10 4 * * *',
    $cron$SELECT public.call_edge_function('kyc-purge', '{}'::jsonb, 60000)$cron$);
END $$;

COMMIT;
