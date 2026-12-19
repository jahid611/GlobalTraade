-- Data room : le vendeur ne pouvait déposer aucun fichier (erreur 400).
-- Cause : dans la règle, `storage.foldername(name)` visait la colonne `name`
-- de la table listings (le nom de l'annonce, ex. « Boulangerie Salengro ») au
-- lieu du chemin du fichier (objects.name). La vérification échouait toujours.
-- Correctif : nommer explicitement objects.name. Même règle sinon : le vendeur
-- ne lit, dépose et supprime que dans le dossier de sa propre annonce.

DROP POLICY IF EXISTS "VDR : vendeur, dossier de son annonce" ON storage.objects;
CREATE POLICY "VDR : vendeur, dossier de son annonce" ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'vdr' AND EXISTS (SELECT 1 FROM public.listings l
        WHERE l.id::text = (storage.foldername(objects.name))[1] AND l.owner_id = auth.uid()))
WITH CHECK (bucket_id = 'vdr' AND EXISTS (SELECT 1 FROM public.listings l
        WHERE l.id::text = (storage.foldername(objects.name))[1] AND l.owner_id = auth.uid()));
