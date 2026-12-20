-- =====================================================================
-- 20 — Profils publics : ne plus exposer ce qui ne regarde que le membre
-- Chantier « revue complète », point B8 — décembre 2026
-- =====================================================================
-- Avant : la vue public.safe_profiles (lisible par tout visiteur, même non
-- connecté) donnait pour chaque membre :
--   - is_admin           → la liste des administrateurs (cible idéale pour
--                          l'hameçonnage ou le vol de compte) ;
--   - plan / plan_type   → qui paie quelle formule ;
--   - apport, target_budget → la situation financière personnelle d'un
--                          repreneur, visible sur Internet sans compte.
--
-- Après (même liste et même ordre de colonnes, pour que CREATE OR REPLACE
-- VIEW passe et qu'aucun écran ne casse — les valeurs masquées valent NULL) :
--   - is_admin, plan, plan_type : seulement le membre lui-même et les admins ;
--   - apport, target_budget     : seulement les membres CONNECTÉS (le vendeur
--     qui consulte le projet de reprise d'un acheteur en a besoin), plus
--     jamais les visiteurs anonymes.
--   - contact_email / phone : règle inchangée (formule payante + case cochée).
--
-- Usages vérifiés côté site (décembre 2026) :
--   - is_admin d'autrui : seulement l'administration (l'admin le voit toujours) ;
--   - plan_type d'autrui : seulement Profile.tsx (affichage des coordonnées),
--     corrigé dans le même commit pour se fier au masquage de la vue ;
--   - apport / target_budget d'autrui : carte « Projet de reprise » du profil,
--     affichée aux membres connectés.
--
-- Base : définition de _claude_sec_durcissement_2.sql (octobre 2026), la plus
-- récente. Idempotent, une seule transaction.
-- =====================================================================

BEGIN;

CREATE OR REPLACE VIEW public.safe_profiles
WITH (security_invoker = false) AS
SELECT
  id, full_name, avatar_url, bio, show_email, show_phone, updated_at,
  CASE WHEN auth.uid() = p.id OR public.current_user_is_admin() THEN is_admin END AS is_admin,
  kyc_status,
  CASE WHEN auth.uid() = p.id OR public.current_user_is_admin() THEN plan_type END AS plan,
  CASE WHEN (show_email = true AND plan_type IN ('pro', 'business'))
            OR auth.uid() = id OR public.current_user_is_admin()
       THEN contact_email ELSE NULL::text END AS contact_email,
  CASE WHEN (show_phone = true AND plan_type IN ('pro', 'business'))
            OR auth.uid() = id OR public.current_user_is_admin()
       THEN phone ELSE NULL::text END AS phone,
  CASE WHEN auth.uid() = p.id OR public.current_user_is_admin() THEN plan_type END AS plan_type,
  buyer_type, buyer_level, target_sectors, target_geo,
  CASE WHEN auth.uid() IS NOT NULL THEN target_budget END AS target_budget,
  target_revenue,
  CASE WHEN auth.uid() IS NOT NULL THEN apport END AS apport,
  experience, ambitions,
  (SELECT count(*) FROM profile_views v WHERE v.profile_id = p.id) AS profile_views_count,
  account_type, company_name, legal_form, role_function, country
FROM profiles p;

-- Lecture seule (rappel de _claude_sec_durcissement_3.sql).
REVOKE ALL ON public.safe_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.safe_profiles TO anon, authenticated;

COMMIT;

-- Vérification (à lancer en tant que visiteur anonyme dans l'éditeur SQL) :
--   set local role anon;
--   select count(*) filter (where is_admin is not null or plan_type is not null or apport is not null)
--     from public.safe_profiles;   -- attendu : 0
