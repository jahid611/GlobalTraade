-- Décision d'identité depuis le mail envoyé à l'équipe Globly.
-- Le lien du mail est signé (HMAC) par la fonction kyc-decide, qui vérifie la
-- signature puis appelle cette fonction avec la clé de service. Même effet que
-- admin_decide_kyc (statut, avis au membre, journal d'administration), sans
-- session d'administrateur : seule la clé de service peut l'exécuter.
CREATE OR REPLACE FUNCTION public.kyc_decide_from_email(p_user uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_old text;
BEGIN
  IF p_status NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Statut d''identité inconnu' USING ERRCODE = '22023';
  END IF;
  IF p_status = 'rejected' AND (v_reason IS NULL OR char_length(v_reason) < 10) THEN
    RAISE EXCEPTION 'Indiquez le motif du refus (10 caractères au moins) : il est transmis au membre' USING ERRCODE = '22023';
  END IF;
  -- marque l'opération comme administrative (déclencheurs de protection et journal)
  PERFORM set_config('globly.admin_op', '1', true);
  SELECT COALESCE(kyc_status, 'none') INTO v_old FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Membre introuvable' USING ERRCODE = '22023'; END IF;
  -- seule une demande en attente se décide par mail : un lien ancien ne défait pas une décision prise
  IF v_old <> 'pending' THEN RETURN NULL; END IF;
  UPDATE public.profiles SET kyc_status = p_status WHERE id = p_user;
  RETURN public.member_notice_add(
    p_user,
    CASE p_status WHEN 'verified' THEN 'kyc_verified' ELSE 'kyc_rejected' END,
    v_reason, 'profile', p_user, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.kyc_decide_from_email(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kyc_decide_from_email(uuid, text, text) TO service_role;

-- Dernier mail « identité à vérifier » envoyé pour un membre (anti-répétition).
CREATE TABLE IF NOT EXISTS public.kyc_alerts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.kyc_alerts ENABLE ROW LEVEL SECURITY;
-- aucune règle : seule la clé de service (fonctions) y accède
