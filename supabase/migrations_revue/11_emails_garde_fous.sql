-- =====================================================================
-- 11 — E-mails : garde-fous contre l'envoi en boucle et le spam
-- =====================================================================
--
-- Ce que fait ce fichier (chantier « revue complète », points F1 à F5, F8, B14) :
--
--  1. rate_limits + rate_limit_hit() : un compteur par clé et par fenêtre de
--     temps, utilisé par les fonctions serveur et les déclencheurs ci-dessous
--     (réservé à la clé de service et aux fonctions SECURITY DEFINER).
--  2. messages.email_notified_at (F1) : un message ne déclenche qu'UN mail,
--     même si quelqu'un rappelle la fonction notify-message.
--  3. Demandes de mise en relation (F3) : au plus 40 nouvelles demandes par
--     jour et par membre ; et 3 demandes au plus vers le même membre en
--     7 jours (supprimer puis recréer la demande ne relance plus le mail en
--     boucle : la fonction notify-event ne prévient qu'une fois par semaine).
--  4. Formulaire de contact (F4) : 5 messages par heure et par adresse IP,
--     10 par jour et par adresse e-mail, 200 par heure au total.
--  5. email_optouts (F2) : liste d'opposition GLOBALE de la prospection.
--     Une adresse qui s'est désinscrite ne reçoit plus aucun e-mail de
--     prospection envoyé par Globly, quel que soit le membre expéditeur.
--     Seule l'empreinte SHA-256 de l'adresse (en minuscules) est gardée.
--  6. kyc_alerts.doc_stamp (B14) : le lien « Valider / Refuser » du mail de
--     l'équipe est lié au document déposé ; un nouveau dépôt annule l'ancien lien.
--  7. member_notices.email_attempts / email_alerted_at (F8) : les avis
--     (décisions de l'administration) sont réessayés jusqu'à 5 fois sur 7 jours,
--     puis l'administration est prévenue de l'échec.
--
-- Ordre : après 10_admin_reference.sql. À appliquer AVANT de déployer les
-- fonctions notify-message, notify-event, send-prospect-email,
-- email-unsubscribe, kyc-alert, kyc-decide et notify-decision.
--
-- Idempotent : peut être rejoué sans effet de bord.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Compteurs de limitation
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key          text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  hits         integer NOT NULL DEFAULT 0,
  last_at      timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.rate_limits IS
  'Compteurs anti-abus (clé, début de fenêtre, nombre de passages). Aucune donnée personnelle en clair : les clés contiennent des identifiants internes ou des empreintes.';
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- aucune règle : seule la clé de service et les fonctions ci-dessous y accèdent
REVOKE ALL ON public.rate_limits FROM anon, authenticated;

-- Compte un passage pour p_key ; renvoie vrai tant que la limite n'est pas dépassée.
CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_key text, p_window interval, p_max integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hits integer;
BEGIN
  INSERT INTO public.rate_limits AS r (key, window_start, hits, last_at)
  VALUES (p_key, now(), 1, now())
  ON CONFLICT (key) DO UPDATE SET
    hits         = CASE WHEN r.window_start < now() - p_window THEN 1 ELSE r.hits + 1 END,
    window_start = CASE WHEN r.window_start < now() - p_window THEN now() ELSE r.window_start END,
    last_at      = now()
  RETURNING hits INTO v_hits;
  RETURN v_hits <= p_max;
END;
$$;
REVOKE ALL ON FUNCTION public.rate_limit_hit(text, interval, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, interval, integer) TO service_role;

-- Adresse IP de l'appelant telle que la transmet la passerelle de Supabase
-- (Cloudflare en premier : c'est lui qui la fixe, le visiteur ne peut pas la choisir).
CREATE OR REPLACE FUNCTION public.request_ip()
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  h jsonb := NULLIF(current_setting('request.headers', true), '')::jsonb;
BEGIN
  IF h IS NULL THEN RETURN NULL; END IF;
  RETURN COALESCE(
    NULLIF(h ->> 'cf-connecting-ip', ''),
    NULLIF(h ->> 'x-real-ip', ''),
    NULLIF(btrim(split_part(COALESCE(h ->> 'x-forwarded-for', ''), ',', 1)), '')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.request_ip() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) Un message = un mail au plus (F1)
-- ---------------------------------------------------------------------
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS email_notified_at timestamptz;
COMMENT ON COLUMN public.messages.email_notified_at IS
  'Date du mail « nouveau message » (ou de la décision de ne pas en envoyer) : posée une seule fois par notify-message.';

-- Le membre ne peut pas écrire cette colonne (elle ne sert qu'au serveur).
CREATE OR REPLACE FUNCTION public.protect_message_email_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.email_notified_at := NULL;
  ELSE
    NEW.email_notified_at := OLD.email_notified_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_message_email_flag() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_message_email_flag ON public.messages;
CREATE TRIGGER trg_protect_message_email_flag
  BEFORE INSERT OR UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_message_email_flag();

-- ---------------------------------------------------------------------
-- 3) Demandes de mise en relation (F3)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_connection_requests()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;
  IF NOT public.rate_limit_hit('connreq:day:' || NEW.requester_id::text, interval '1 day', 40) THEN
    RAISE EXCEPTION 'Trop de demandes de mise en relation aujourd''hui. Réessayez demain.'
      USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  IF NOT public.rate_limit_hit('connreq:pair:' || NEW.requester_id::text || ':' || NEW.recipient_id::text, interval '7 days', 3) THEN
    RAISE EXCEPTION 'Vous avez déjà envoyé plusieurs demandes à ce membre cette semaine.'
      USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.limit_connection_requests() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_limit_connection_requests ON public.connections;
CREATE TRIGGER trg_limit_connection_requests
  BEFORE INSERT ON public.connections
  FOR EACH ROW EXECUTE FUNCTION public.limit_connection_requests();

-- ---------------------------------------------------------------------
-- 4) Formulaire de contact (F4)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.limit_contact_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_ip text := public.request_ip();
BEGIN
  IF public.is_trusted_writer() THEN RETURN NEW; END IF;
  -- empreintes seulement : ni l'adresse IP ni l'e-mail ne sont stockés en clair
  IF NOT public.rate_limit_hit('contact:ip:' || md5(COALESCE(v_ip, 'inconnue')), interval '1 hour', 5)
     OR NOT public.rate_limit_hit('contact:email:' || md5(lower(btrim(NEW.email))), interval '1 day', 10)
     OR NOT public.rate_limit_hit('contact:all', interval '1 hour', 200) THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001', HINT = 'rate_limited';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.limit_contact_messages() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_limit_contact_messages ON public.contact_messages;
CREATE TRIGGER trg_limit_contact_messages
  BEFORE INSERT ON public.contact_messages
  FOR EACH ROW EXECUTE FUNCTION public.limit_contact_messages();

-- ---------------------------------------------------------------------
-- 5) Liste d'opposition globale de la prospection (F2)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_optouts (
  email_sha256 text PRIMARY KEY CHECK (email_sha256 ~ '^[0-9a-f]{64}$'),
  scope        text NOT NULL DEFAULT 'prospection' CHECK (scope IN ('prospection')),
  source       text NOT NULL DEFAULT 'link' CHECK (source IN ('link', 'one_click', 'reply', 'admin')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.email_optouts IS
  'Adresses qui refusent toute prospection envoyée par Globly (empreinte SHA-256 de l''adresse en minuscules). Conservée tant que nécessaire pour respecter l''opposition.';
ALTER TABLE public.email_optouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_optouts FROM anon, authenticated;
-- lecture par l'administration (nombre d'oppositions), écriture par le serveur seulement
DROP POLICY IF EXISTS "Oppositions : lecture admin" ON public.email_optouts;
CREATE POLICY "Oppositions : lecture admin" ON public.email_optouts
  FOR SELECT TO authenticated USING (public.current_user_is_admin());
GRANT SELECT ON public.email_optouts TO authenticated;

-- ---------------------------------------------------------------------
-- 6) Lien de décision d'identité lié au document déposé (B14)
-- ---------------------------------------------------------------------
-- La table est créée par supabase/kyc_email_decision.sql ; on la (re)crée
-- au besoin pour que ce fichier se suffise à lui-même.
CREATE TABLE IF NOT EXISTS public.kyc_alerts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kyc_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_alerts ADD COLUMN IF NOT EXISTS doc_stamp text;
COMMENT ON COLUMN public.kyc_alerts.doc_stamp IS
  'Empreinte (date de dépôt) du document annoncé par le dernier mail : un nouveau dépôt invalide l''ancien lien.';

-- ---------------------------------------------------------------------
-- 7) Avis de décision : nouvelles tentatives et alerte (F8)
-- ---------------------------------------------------------------------
ALTER TABLE public.member_notices ADD COLUMN IF NOT EXISTS email_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.member_notices ADD COLUMN IF NOT EXISTS email_alerted_at timestamptz;
COMMENT ON COLUMN public.member_notices.email_attempts IS 'Nombre d''essais d''envoi du mail (5 au plus).';
COMMENT ON COLUMN public.member_notices.email_alerted_at IS 'Date à laquelle l''administration a été prévenue de l''échec définitif.';

CREATE INDEX IF NOT EXISTS member_notices_failed_idx ON public.member_notices (created_at)
  WHERE email_status = 'failed' AND email_alerted_at IS NULL;

-- Ménage quotidien des compteurs expirés (03:40).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'rate-limits-cleanup') THEN
    PERFORM cron.unschedule('rate-limits-cleanup');
  END IF;
  PERFORM cron.schedule('rate-limits-cleanup', '40 3 * * *',
    $cron$DELETE FROM public.rate_limits WHERE last_at < now() - interval '30 days'$cron$);
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
