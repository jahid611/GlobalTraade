-- ℹ️ OBSOLÈTE — ajoute une colonne « plan » (free/premium) renommée depuis en plan_type (_claude_monetisation_v3.sql). Ne pas rejouer.
--    (inventaire : supabase/migrations_revue/README.md)
-- Colonnes manquantes sur profiles requises par KYC / plans / admin / safe_profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin    boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kyc_status  text    DEFAULT 'none'
  CHECK (kyc_status IN ('none','pending','verified','rejected'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS plan        text    DEFAULT 'free'
  CHECK (plan IN ('free','premium'));
