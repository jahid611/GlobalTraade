// Le vendeur affiché sur une carte d'annonce (nom, photo). Les cartes affichées
// en même temps sont regroupées en UNE requête (`in (...)`) au lieu d'une
// requête par carte, puis chaque profil reste en cache.

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SellerProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
}

type Pending = { resolve: (p: SellerProfile | null) => void; reject: (e: unknown) => void };
let queue = new Map<string, Pending[]>();
let scheduled = false;

async function flush() {
  scheduled = false;
  const batch = queue;
  queue = new Map();
  const ids = [...batch.keys()];
  try {
    // `profiles` est restreinte à soi-même par la RLS : on passe par la vue publique.
    const { data, error } = await supabase.from('safe_profiles').select('id, full_name, avatar_url').in('id', ids);
    if (error) throw error;
    const byId = new Map((data || []).map((p: SellerProfile) => [p.id, p]));
    batch.forEach((waiters, id) => waiters.forEach((w) => w.resolve(byId.get(id) ?? null)));
  } catch (e) {
    batch.forEach((waiters) => waiters.forEach((w) => w.reject(e)));
  }
}

/** Demande un profil : regroupé avec les autres demandes du même instant. */
export function loadSellerProfile(id: string): Promise<SellerProfile | null> {
  return new Promise((resolve, reject) => {
    const waiters = queue.get(id) ?? [];
    waiters.push({ resolve, reject });
    queue.set(id, waiters);
    if (!scheduled) {
      scheduled = true;
      // un court délai : toutes les cartes d'une page se montent dans ce laps
      setTimeout(flush, 10);
    }
  });
}

export function useSellerProfile(ownerId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['seller-profile', ownerId],
    enabled: !!ownerId && enabled,
    staleTime: 1000 * 60 * 10,
    queryFn: () => loadSellerProfile(ownerId!),
  });
}
