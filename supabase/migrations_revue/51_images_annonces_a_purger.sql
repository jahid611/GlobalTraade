-- ============================================================================
-- 51 — Images des annonces supprimées : file d'attente de purge
-- Chantier revue, section E9. À exécuter dans Supabase Studio > SQL Editor,
-- APRÈS accord de l'utilisateur. Idempotent.
--
-- Le site retire désormais lui-même les images du stockage quand le vendeur
-- supprime son annonce, retire une photo ou change de logo
-- (src/services/listingService.ts). Restent les suppressions faites par la
-- base elle-même : cycle de vie (annonce en pause depuis 30 jours, vendue
-- depuis 90 jours) et suppressions par l'administration. Pour elles, on note
-- ici les fichiers à effacer.
--
-- Pourquoi une file et pas une suppression directe : Supabase interdit
-- d'effacer les fichiers depuis SQL (supprimer la ligne de storage.objects
-- laisserait le fichier lui-même en place). L'effacement réel doit passer par
-- l'API de stockage, avec la clé de service.
--
-- RESTE À FAIRE (non fait dans ce chantier) : une petite fonction planifiée
-- (Edge Function + pg_cron) qui lit listing_files_purge, appelle
-- storage.from('listings').remove(paths) puis efface les lignes traitées.
-- Un fichier déjà retiré par le site est simplement ignoré par le stockage.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.listing_files_purge (
  id bigserial PRIMARY KEY,
  bucket text NOT NULL DEFAULT 'listings',
  path text NOT NULL,
  listing_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Réservée au serveur : aucune politique, donc aucun accès pour les membres.
ALTER TABLE public.listing_files_purge ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_files_purge FROM anon, authenticated;

-- Chemin d'un fichier du stockage « listings » à partir de son adresse publique.
CREATE OR REPLACE FUNCTION public.listing_storage_path(url text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(split_part(substring(url FROM '/storage/v1/object/public/listings/(.*)$'), '?', 1), '')
$$;

CREATE OR REPLACE FUNCTION public.queue_listing_files_purge()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.listing_files_purge (path, listing_id)
  SELECT p, OLD.id
  FROM (
    SELECT public.listing_storage_path(OLD.logo_url) AS p
    UNION
    SELECT public.listing_storage_path(u) FROM unnest(COALESCE(OLD.image_urls, ARRAY[]::text[])) AS u
  ) files
  WHERE p IS NOT NULL;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_listing_files_purge() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_queue_listing_files_purge ON public.listings;
CREATE TRIGGER trg_queue_listing_files_purge
  AFTER DELETE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.queue_listing_files_purge();
