-- =====================================================================
-- 13 — Alertes de l'équipe Globly et tâches planifiées des e-mails
-- =====================================================================
--
-- Ce que fait ce fichier (chantier « revue complète », points F6 et F8) :
--
--  1. Un mail part vers l'équipe (fonction admin-alert, destinataire
--     ADMIN_ALERT_TO) quand :
--       - un membre signale une annonce, un membre, un message ou un projet ;
--       - quelqu'un écrit via le formulaire de contact ;
--       - un projet attend une vérification.
--     (Les pièces d'identité ont déjà leur propre mail : fonction kyc-alert.)
--     La fonction limite elle-même le nombre de mails par heure.
--  2. Toutes les heures (minute 17) : notify-decision réessaie les avis de
--     décision non envoyés et prévient l'équipe des échecs définitifs.
--
-- Ordre : après 10, 11 et 12. Déployer la fonction admin-alert (et la
-- nouvelle version de notify-decision) AVANT d'appliquer ce fichier ; sinon
-- les appels échouent sans bloquer personne (simple avertissement en base).
--
-- Idempotent : peut être rejoué sans effet de bord.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Alertes : signalements, messages de contact, projets à vérifier
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_admin_alert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'reports' THEN
    PERFORM public.call_edge_function('admin-alert', jsonb_build_object('kind', 'report', 'id', NEW.id));
  ELSIF TG_TABLE_NAME = 'contact_messages' THEN
    PERFORM public.call_edge_function('admin-alert', jsonb_build_object('kind', 'contact', 'id', NEW.id));
  ELSIF TG_TABLE_NAME = 'projects' THEN
    IF NEW.verification_status = 'en_attente'
       AND (TG_OP = 'INSERT' OR OLD.verification_status IS DISTINCT FROM 'en_attente') THEN
      PERFORM public.call_edge_function('admin-alert', jsonb_build_object('kind', 'project', 'id', NEW.id));
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_admin_alert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_admin_alert ON public.reports;
CREATE TRIGGER trg_admin_alert AFTER INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.trg_admin_alert();

DROP TRIGGER IF EXISTS trg_admin_alert ON public.contact_messages;
CREATE TRIGGER trg_admin_alert AFTER INSERT ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.trg_admin_alert();

DROP TRIGGER IF EXISTS trg_admin_alert ON public.projects;
CREATE TRIGGER trg_admin_alert AFTER INSERT OR UPDATE OF verification_status ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.trg_admin_alert();

-- ---------------------------------------------------------------------
-- 2) Avis de décision : rattrapage toutes les heures
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-decision-retry') THEN
    PERFORM cron.unschedule('notify-decision-retry');
  END IF;
  PERFORM cron.schedule('notify-decision-retry', '17 * * * *',
    $cron$SELECT public.call_edge_function('notify-decision', '{}'::jsonb, 60000)$cron$);
END $$;

COMMIT;
