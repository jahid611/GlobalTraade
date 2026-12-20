-- =====================================================================
-- 12 — Signalements : membres, messages et projets ; archivage au lieu
--      de la suppression
-- =====================================================================
--
-- Ce que fait ce fichier (chantier « revue complète », point F7) :
--
--  1. Un signalement vise désormais une annonce, un membre, un message ou un
--     projet (colonne target_type). Le serveur complète lui-même la personne
--     visée, le nom de la cible et, pour un message, une copie de son texte :
--     le signalement reste lisible même si la cible est supprimée ensuite.
--  2. Un membre ne peut signaler qu'un message qu'il a reçu, et au plus
--     10 signalements par jour.
--  3. Plus aucune suppression : l'administration classe (résolu / sans suite)
--     ou ARCHIVE. Les signalements survivent à la suppression de l'annonce,
--     du projet, du message ou du compte du signalant (liens remis à vide).
--  4. Les règles d'accès passent par current_user_is_admin() (double
--     vérification, voir 10_admin_reference.sql) au lieu de lire is_admin.
--
-- Ordre : après 10_admin_reference.sql et 11_emails_garde_fous.sql.
-- Le site (src/components/ReportDialog.tsx, administration « Signalements »)
-- fonctionne avant comme après : les anciens signalements deviennent
-- target_type = 'listing'.
--
-- Idempotent : peut être rejoué sans effet de bord.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Nouvelles colonnes
-- ---------------------------------------------------------------------
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS target_type text NOT NULL DEFAULT 'listing';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS reported_user_id uuid;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS message_id uuid;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS project_id uuid;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS target_label text;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS target_excerpt text;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS handled_at timestamptz;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_target_type_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('listing', 'profile', 'message', 'project'));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_status_check
  CHECK (status IN ('pending', 'resolved', 'dismissed', 'archived'));

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_content_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_content_check
  CHECK (char_length(content) BETWEEN 1 AND 4000) NOT VALID;

-- Les liens ne suppriment plus le signalement : ils sont remis à vide.
ALTER TABLE public.reports ALTER COLUMN listing_id DROP NOT NULL;
ALTER TABLE public.reports ALTER COLUMN reporter_id DROP NOT NULL;

ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_listing_id_fkey;
ALTER TABLE public.reports ADD CONSTRAINT reports_listing_id_fkey
  FOREIGN KEY (listing_id) REFERENCES public.listings(id) ON DELETE SET NULL;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_reporter_id_fkey;
ALTER TABLE public.reports ADD CONSTRAINT reports_reporter_id_fkey
  FOREIGN KEY (reporter_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_reported_user_id_fkey;
ALTER TABLE public.reports ADD CONSTRAINT reports_reported_user_id_fkey
  FOREIGN KEY (reported_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_message_id_fkey;
ALTER TABLE public.reports ADD CONSTRAINT reports_message_id_fkey
  FOREIGN KEY (message_id) REFERENCES public.messages(id) ON DELETE SET NULL;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_project_id_fkey;
ALTER TABLE public.reports ADD CONSTRAINT reports_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reports_reported_user ON public.reports(reported_user_id);
CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports(created_at DESC);

-- Anciens signalements : la personne visée et le nom de l'annonce.
UPDATE public.reports r
SET reported_user_id = l.owner_id,
    target_label = COALESCE(r.target_label, l.name)
FROM public.listings l
WHERE r.listing_id = l.id AND r.target_type = 'listing'
  AND (r.reported_user_id IS NULL OR r.target_label IS NULL);

-- ---------------------------------------------------------------------
-- 2) Le serveur complète et vérifie chaque nouveau signalement
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prepare_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_label text;
  v_receiver uuid;
  v_text text;
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;

  -- le signalant est toujours l'appelant, le statut toujours « à traiter »
  NEW.reporter_id := auth.uid();
  NEW.status := 'pending';
  NEW.archived_at := NULL;
  NEW.handled_at := NULL;
  NEW.content := left(btrim(COALESCE(NEW.content, '')), 4000);
  IF NEW.reporter_id IS NULL THEN
    RAISE EXCEPTION 'Connectez-vous pour signaler un contenu' USING ERRCODE = '42501';
  END IF;
  IF NEW.content = '' THEN
    RAISE EXCEPTION 'Décrivez le problème' USING ERRCODE = '22023';
  END IF;

  IF NEW.target_type = 'listing' THEN
    SELECT owner_id, name INTO v_owner, v_label FROM public.listings WHERE id = NEW.listing_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Annonce introuvable' USING ERRCODE = '22023'; END IF;
    NEW.message_id := NULL; NEW.project_id := NULL;
    NEW.target_excerpt := NULL;
  ELSIF NEW.target_type = 'project' THEN
    SELECT owner_id, title INTO v_owner, v_label FROM public.projects WHERE id = NEW.project_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Projet introuvable' USING ERRCODE = '22023'; END IF;
    NEW.listing_id := NULL; NEW.message_id := NULL;
    NEW.target_excerpt := NULL;
  ELSIF NEW.target_type = 'message' THEN
    SELECT sender_id, receiver_id, content INTO v_owner, v_receiver, v_text FROM public.messages WHERE id = NEW.message_id;
    -- on ne signale qu'un message que l'on a reçu
    IF NOT FOUND OR v_receiver IS DISTINCT FROM NEW.reporter_id THEN
      RAISE EXCEPTION 'Message introuvable' USING ERRCODE = '22023';
    END IF;
    NEW.target_excerpt := left(COALESCE(v_text, ''), 2000);
    SELECT full_name INTO v_label FROM public.profiles WHERE id = v_owner;
    NEW.listing_id := NULL; NEW.project_id := NULL;
  ELSIF NEW.target_type = 'profile' THEN
    v_owner := NEW.reported_user_id;
    SELECT full_name INTO v_label FROM public.profiles WHERE id = v_owner;
    IF NOT FOUND THEN RAISE EXCEPTION 'Membre introuvable' USING ERRCODE = '22023'; END IF;
    NEW.listing_id := NULL; NEW.message_id := NULL; NEW.project_id := NULL;
    NEW.target_excerpt := NULL;
  ELSE
    RAISE EXCEPTION 'Type de signalement inconnu' USING ERRCODE = '22023';
  END IF;

  IF v_owner = NEW.reporter_id THEN
    RAISE EXCEPTION 'Vous ne pouvez pas signaler votre propre contenu' USING ERRCODE = '22023';
  END IF;
  NEW.reported_user_id := v_owner;
  NEW.target_label := left(COALESCE(v_label, ''), 200);

  IF NOT public.rate_limit_hit('report:' || NEW.reporter_id::text, interval '1 day', 10) THEN
    RAISE EXCEPTION 'Trop de signalements aujourd''hui. Réessayez demain ou écrivez-nous.'
      USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.prepare_report() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prepare_report ON public.reports;
CREATE TRIGGER trg_prepare_report
  BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.prepare_report();

-- Suivi par l'administration : seules les colonnes de traitement changent.
CREATE OR REPLACE FUNCTION public.protect_report_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;
  NEW.reporter_id := OLD.reporter_id;
  NEW.target_type := OLD.target_type;
  NEW.listing_id := OLD.listing_id;
  NEW.project_id := OLD.project_id;
  NEW.message_id := OLD.message_id;
  NEW.reported_user_id := OLD.reported_user_id;
  NEW.target_label := OLD.target_label;
  NEW.target_excerpt := OLD.target_excerpt;
  NEW.content := OLD.content;
  NEW.created_at := OLD.created_at;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.handled_at := CASE WHEN NEW.status = 'pending' THEN NULL ELSE now() END;
    NEW.archived_at := CASE WHEN NEW.status = 'archived' THEN now() ELSE NULL END;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_report_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_report_update ON public.reports;
CREATE TRIGGER trg_protect_report_update
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.protect_report_update();

-- ---------------------------------------------------------------------
-- 3) Règles d'accès : plus de suppression
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can create reports" ON public.reports;
DROP POLICY IF EXISTS "Reporters and admins can read reports" ON public.reports;
DROP POLICY IF EXISTS "Admins manage reports" ON public.reports;
DROP POLICY IF EXISTS "Signalements : envoi" ON public.reports;
DROP POLICY IF EXISTS "Signalements : lecture" ON public.reports;
DROP POLICY IF EXISTS "Signalements : suivi admin" ON public.reports;

CREATE POLICY "Signalements : envoi" ON public.reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "Signalements : lecture" ON public.reports
  FOR SELECT TO authenticated USING (auth.uid() = reporter_id OR public.current_user_is_admin());
CREATE POLICY "Signalements : suivi admin" ON public.reports
  FOR UPDATE TO authenticated USING (public.current_user_is_admin()) WITH CHECK (public.current_user_is_admin());

REVOKE DELETE ON public.reports FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
