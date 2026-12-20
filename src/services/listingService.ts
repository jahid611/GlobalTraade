import { supabase } from '@/integrations/supabase/client';
import type { Listing } from '@/types/domain';

/**
 * Erreur métier de ce service : `code` est traduit par l'écran qui l'affiche
 * (clé i18n `listing.err_<code>`), jamais montré tel quel.
 */
export class ListingServiceError extends Error {
  constructor(public code: 'upload' | 'unauthorized', message?: string) {
    super(message || code);
  }
}

const BUCKET = 'listings';

export const uploadListingImage = async (base64Str: string, userId: string): Promise<string> => {
  if (!base64Str.startsWith('data:image')) return base64Str;

  const res = await fetch(base64Str);
  const blob = await res.blob();
  const fileName = `${userId}/${Date.now()}_${Math.random().toString(36).substring(2)}.jpg`;

  const { error } = await supabase.storage.from(BUCKET).upload(fileName, blob, { contentType: 'image/jpeg' });
  if (error) throw new ListingServiceError('upload', error.message);

  const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(fileName);
  return publicUrl;
};

/**
 * Chemin d'un fichier du stockage des annonces à partir de son adresse publique
 * (…/storage/v1/object/public/listings/<chemin>). null pour une image hébergée
 * ailleurs : on ne touche qu'à nos propres fichiers.
 */
export function listingStoragePath(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const at = url.indexOf(marker);
  if (at < 0) return null;
  const path = decodeURIComponent(url.slice(at + marker.length).split('?')[0]);
  return path || null;
}

/** Toutes les images d'une annonce (logo et galerie). */
export const listingImageUrls = (l: Partial<Pick<Listing, 'logo_url' | 'image_urls'>> | null | undefined): string[] =>
  l ? [l.logo_url, ...(l.image_urls || [])].filter((u): u is string => !!u) : [];

/**
 * Supprime des images du stockage (annonce supprimée, photo retirée, annonce
 * qui n'a pas pu être enregistrée). Au mieux : un échec ne bloque jamais
 * l'action du membre, le fichier resterait simplement orphelin.
 */
export async function removeListingFiles(urls: (string | null | undefined)[]): Promise<void> {
  const paths = [...new Set(urls.map(listingStoragePath).filter((p): p is string => !!p))];
  if (paths.length === 0) return;
  try {
    const { error } = await supabase.storage.from(BUCKET).remove(paths);
    if (error) console.warn('Images non supprimées du stockage :', error.message);
  } catch (e) {
    console.warn('Images non supprimées du stockage :', e);
  }
}

export const saveListing = async (payload: Record<string, unknown>, listingId?: string, userId?: string) => {
  if (listingId) {
    if (!userId) throw new ListingServiceError('unauthorized');
    // Vérification stricte : l'update ne s'exécute QUE si owner_id correspond au token
    const { error } = await supabase
      .from('listings')
      .update(payload)
      .eq('id', listingId)
      .eq('owner_id', userId);

    if (error) throw new Error(error.message);
  } else {
    // La colonne share_financials existe désormais partout (vue listings_secure) :
    // plus de nouvel essai sans elle, qui publiait l'annonce chiffres visibles.
    const { error } = await supabase
      .from('listings')
      .insert([payload]);

    if (error) throw new Error(error.message);
  }
};

/** Supprime une annonce du membre, puis ses images du stockage. */
export async function deleteListing(listing: Pick<Listing, 'id' | 'logo_url' | 'image_urls'>): Promise<{ error: Error | null }> {
  const { data, error } = await supabase.from('listings').delete().eq('id', listing.id).select('id');
  if (error) return { error: new Error(error.message) };
  // Rien de supprimé (droits) : on garde les images, l'annonce existe toujours.
  if (!data || data.length === 0) return { error: new ListingServiceError('unauthorized') };
  await removeListingFiles(listingImageUrls(listing));
  return { error: null };
}

/** États de vente que le vendeur choisit lui-même (voir supabase/migrations_revue/50_…). */
export type SaleStatus = 'active' | 'under_offer' | 'sold';

/**
 * Le vendeur indique où en est la vente : en vente, sous offre, vendue. Une
 * vente conclue est définitive (la base refuse de la défaire).
 */
export async function setListingSaleStatus(listingId: string, status: SaleStatus): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc('set_listing_sale_status', { p_listing_id: listingId, p_status: status });
  return { error: error ? new Error(error.message) : null };
}
