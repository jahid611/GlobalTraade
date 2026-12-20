"use client";

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Listing } from '@/types/domain';
import { devViewAsFree } from '@/services/planService';
import { listUnlockedIds } from '@/services/unlockService';

// Outil de travail (développement seulement, voir planService) : en vue
// « compte gratuit », on cache ici ce que la base cacherait à un vrai compte
// gratuit (chiffres et textes réservés), sauf pour ses propres annonces et
// celles déjà débloquées.
async function maskAsFreeAccount(listings: Listing[]): Promise<Listing[]> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  const unlocked = userId ? await listUnlockedIds(userId, 'listing') : new Set<string>();
  return listings.map((l) => (l.owner_id === userId || unlocked.has(l.id)
    ? l
    : { ...l, revenue_n1: null, revenue_n2: null, revenue_n3: null, ebitda: null, description: null, reason_for_selling: null, lease_details: null } as unknown as Listing));
}

// Préchargement silencieux des images en arrière-plan
// Limité aux 50 premières pour ne pas saturer la RAM ou la connexion
function preloadImages(listings: Listing[]) {
  const topListings = listings.filter(l => l.logo_url).slice(0, 50);
  topListings.forEach(l => {
    const img = new Image();
    img.src = l.logo_url;
  });
}

/** Taille d'une page de lecture (le plafond par défaut de l'API est 1000 lignes). */
const PAGE = 1000;
/** Garde-fou : au-delà, la liste est tronquée (jamais une boucle sans fin). */
const MAX_ROWS = 20000;

/**
 * Toutes les annonces visibles, des plus récentes aux plus anciennes. Lues par
 * pages ordonnées : une simple lecture sans ordre s'arrêtait en silence à 1000
 * lignes, dans un ordre quelconque.
 */
async function fetchAllListings(): Promise<Listing[]> {
  const rows: Listing[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from('listings_secure')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...((data || []) as Listing[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

export function useListings() {
  return useQuery({
    queryKey: ['listings'],
    queryFn: async () => {
      // Lecture via la vue masquante : les colonnes sensibles (financiers,
      // descriptif confidentiel) ne sont renvoyées que si l'utilisateur y a droit.
      const data = await fetchAllListings();
      const rows = devViewAsFree() ? await maskAsFreeAccount(data) : data;

      const mapped = rows
        // Les annonces en pause ne sont plus visibles publiquement (la vue les
        // renvoie encore à leur propriétaire : elles restent dans son tableau de bord).
        .filter((l) => l.status !== 'inactive')
        .map((l) => ({
          ...l,
          view_count: l.view_count || 0
        }));

      // Déclenche le préchargement intelligemment sans bloquer l'interface
      if (typeof window !== 'undefined') {
        if ('requestIdleCallback' in window) {
          (window as any).requestIdleCallback(() => preloadImages(mapped));
        } else {
          setTimeout(() => preloadImages(mapped), 1000);
        }
      }

      return mapped;
    },
    // Les données restent en cache pendant 5 minutes avant d'être rafraîchies
    staleTime: 1000 * 60 * 5, 
  });
}

/**
 * Une annonce précise, lue directement (page de l'annonce, lien d'un e-mail,
 * annonce en pause ouverte par son propriétaire depuis le tableau de bord).
 * null : introuvable ou non visible pour ce membre.
 */
export async function fetchListing(id: string): Promise<Listing | null> {
  const { data, error } = await supabase.from('listings_secure').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  const [row] = devViewAsFree() ? await maskAsFreeAccount([data as Listing]) : [data as Listing];
  return { ...row, view_count: row.view_count || 0 };
}

/** Annonce encore proposée à la vente (ni en pause, ni vendue). */
export const isListingOnSale = (l: Pick<Listing, 'status'>) => l.status !== 'inactive' && l.status !== 'sold';
