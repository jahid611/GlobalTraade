// Favoris du membre : UNE seule lecture (toutes ses annonces en favori), gardée
// en cache et partagée par toutes les cartes, fiches et la carte 3D. Avant,
// chaque carte d'annonce posait sa propre question à la base (une requête par
// carte) et le cœur était codé trois fois (carte, fiche, globe).

import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';

const EMPTY = new Set<string>();
export const favoriteIdsKey = (userId: string | undefined) => ['favorite-ids', userId] as const;

/** Les identifiants des annonces mises en favori par le membre connecté. */
export function useFavoriteIds() {
  const { user } = useAuth();
  const userId = user?.id;
  const query = useQuery({
    queryKey: favoriteIdsKey(userId),
    enabled: !!userId,
    staleTime: 1000 * 60 * 5,
    queryFn: async () => {
      const { data, error } = await supabase.from('favorites').select('listing_id').eq('user_id', userId!);
      if (error) throw error;
      return new Set((data || []).map((f: { listing_id: string }) => String(f.listing_id)));
    },
  });
  return { ids: userId ? query.data ?? EMPTY : EMPTY, isFetched: query.isFetched };
}

export type FavoriteToggleResult = 'login' | 'added' | 'removed' | 'error';

/**
 * Le cœur d'une annonce : son état et le geste qui le change. Mise à jour
 * immédiate à l'écran, annulée si la base refuse.
 */
export function useFavorite(listingId: string | undefined) {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const { ids } = useFavoriteIds();
  const isFavorite = !!listingId && ids.has(listingId);

  const setLocal = useCallback((on: boolean) => {
    if (!listingId) return;
    queryClient.setQueryData<Set<string>>(favoriteIdsKey(userId), (old) => {
      const next = new Set(old ?? []);
      if (on) next.add(listingId); else next.delete(listingId);
      return next;
    });
  }, [queryClient, userId, listingId]);

  const toggle = useCallback(async (): Promise<FavoriteToggleResult> => {
    if (!userId) return 'login';
    if (!listingId) return 'error';
    const next = !isFavorite;
    setLocal(next);
    const { error } = next
      ? await supabase.from('favorites').insert([{ user_id: userId, listing_id: listingId }])
      : await supabase.from('favorites').delete().eq('user_id', userId).eq('listing_id', listingId);
    // 23505 : déjà en favori (double clic, autre onglet) — l'état voulu est atteint.
    if (error && error.code !== '23505') {
      setLocal(!next);
      return 'error';
    }
    return next ? 'added' : 'removed';
  }, [userId, listingId, isFavorite, setLocal]);

  return useMemo(() => ({ isFavorite, toggle }), [isFavorite, toggle]);
}
