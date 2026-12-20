import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';

// Formules Globly :
//  free     : publication gratuite (1 annonce active toutes catégories
//             confondues), prix + photos seulement, pas de messagerie,
//             pas d'analyses, pas de CRM ni prospection.
//  pro      : 29 €/mois — accès complet annonces + analyses, 20 nouveaux
//             contacts/mois, CRM individuel, prospection limitée,
//             5 annonces actives.
//  business : 59 €/mois — tout illimité + prospection ciblée APE
//             (20 entreprises contactées/mois puis 2 €/contact).
// À l'acte : déblocage d'une annonce 5 €, mise en avant 10 € (30 jours).

export type PlanType = 'free' | 'pro' | 'business';

export const PLAN_PRICES: Record<Exclude<PlanType, 'free'>, number> = {
  pro: 29,
  business: 59,
};

export const UNLOCK_PRICE = 5;
export const BOOST_PRICE = 10;
export const BOOST_DAYS = 30;
export const EXTRA_PROSPECT_PRICE = 2;

// Questions par jour à Globi, l'assistant IA. COPIE de DAILY_LIMIT dans
// supabase/functions/globi-chat/core.ts (le serveur fait foi) : le test
// globiCore.test.ts échoue si les deux s'écartent.
export const GLOBI_DAILY_LIMIT = { anon: 8, free: 25, pro: 60, business: 120 } as const;

export type PlanRules = {
  activeListings: number;        // annonces actives (toutes catégories)
  monthlyContacts: number;       // nouvelles conversations / mois
  fullListingAccess: boolean;    // contenu complet + analyses sans déblocage
  crm: boolean;                  // CRM + page prospection atteignables
  prospectionContacts: number;   // entreprises contactées / mois (APE)
  canShowPublicContact: boolean; // afficher email / téléphone sur le profil
};

export const PLAN_RULES: Record<PlanType, PlanRules> = {
  free: {
    activeListings: 1,
    monthlyContacts: 0,
    fullListingAccess: false,
    crm: false,
    prospectionContacts: 0,
    canShowPublicContact: false,
  },
  pro: {
    activeListings: 5,
    monthlyContacts: 20,
    fullListingAccess: true,
    crm: true,
    prospectionContacts: 0,
    canShowPublicContact: true,
  },
  business: {
    activeListings: Infinity,
    monthlyContacts: Infinity,
    fullListingAccess: true,
    crm: true,
    prospectionContacts: 20,
    canShowPublicContact: true,
  },
};

// L'ancien plan 'premium' (49 €) est migré vers 'pro' par le patch SQL ;
// on le normalise aussi côté client tant que le patch n'est pas passé.
export function normalizePlan(planType: string | null | undefined): PlanType {
  if (planType === 'premium' || planType === 'pro') return 'pro';
  if (planType === 'business') return 'business';
  return 'free';
}

// OUTIL DE TRAVAIL (développement seulement, jamais sur le site en ligne) :
// voir le site comme un compte gratuit sans toucher à son vrai compte.
//   - ajouter ?gratuit=1 à l'adresse : le compte est traité comme gratuit ;
//   - ajouter ?gratuit=0 : retour à la vraie formule.
// Le choix est gardé dans le navigateur jusqu'au ?gratuit=0. Seul l'affichage
// change : la base, elle, connaît toujours la vraie formule.
const DEV_FREE_KEY = 'globly.devCompteGratuit';
export function devViewAsFree(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  try {
    const asked = new URLSearchParams(window.location.search).get('gratuit');
    if (asked === '1') localStorage.setItem(DEV_FREE_KEY, '1');
    if (asked === '0') localStorage.removeItem(DEV_FREE_KEY);
    return localStorage.getItem(DEV_FREE_KEY) === '1';
  } catch { return false; }
}

export async function getPlan(userId: string | null | undefined): Promise<PlanType> {
  if (!userId) return 'free';
  if (devViewAsFree()) return 'free';
  // maybeSingle : si la ligne n'est pas lisible à cet instant (session pas
  // encore rattachée, déconnexion en cours), on obtient « rien » et non une
  // erreur 406. Dans les deux cas le plan retombe sur « free », le plus prudent.
  const { data, error } = await supabase
    .from('profiles')
    .select('plan_type')
    .eq('id', userId)
    .maybeSingle();
  if (error) console.warn('[plan] lecture de la formule impossible :', error.message);
  return normalizePlan(data?.plan_type);
}

export function isPaidPlan(plan: PlanType): boolean {
  return plan !== 'free';
}

// Décision d'accès au contenu payant — SOURCE UNIQUE de vérité, utilisée par
// toutes les fiches (annonces, projets, recherches). Règle de sécurité : on
// n'accorde l'accès que si l'information est CONFIRMÉE (pas en cours de
// rafraîchissement). Ainsi un cache de plan/déblocage périmé (ex. juste après
// un downgrade ou en changeant de fiche) ne peut jamais laisser fuiter du
// contenu payant : au pire un bref état verrouillé, jamais l'inverse.
export function hasContentAccess(params: {
  isOwner?: boolean;
  plan: PlanType;
  planFetching?: boolean;
  unlocked?: boolean;
  unlockFetching?: boolean;
}): boolean {
  const { isOwner, plan, planFetching, unlocked, unlockFetching } = params;
  if (isOwner) return true;
  if (plan !== 'free' && !planFetching) return true;
  if (unlocked && !unlockFetching) return true;
  return false;
}

export function usePlan(userId: string | null | undefined) {
  // Le plan est SENSIBLE (déverrouille du contenu payant) : on le garde frais.
  // staleTime 0 + refetch au montage/focus → un changement de formule (upgrade
  // OU downgrade) est pris en compte immédiatement, sans fenêtre de cache périmé.
  const { data: plan = 'free', isFetching, isLoading, ...rest } = useQuery({
    queryKey: ['viewer-plan-v3', userId],
    queryFn: () => getPlan(userId),
    enabled: !!userId,
    staleTime: 0,
    gcTime: 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  return { plan: plan as PlanType, rules: PLAN_RULES[plan as PlanType], isFetching, isLoading, ...rest };
}

// Verrou du code APE en prospection : seul Business (ou admin) prospecte
// librement. Prudence pendant le rafraîchissement du plan (cache périmé).
export function isApeLocked(plan: PlanType, planFetching: boolean, isAdmin: boolean | null | undefined): boolean {
  return (plan !== 'business' || planFetching) && !isAdmin;
}

// Décision pure du quota de publication (testable sans base).
export function computePublicationQuota(plan: PlanType, used: number): { allowed: boolean; used: number; limit: number } {
  const limit = PLAN_RULES[plan].activeListings;
  return { allowed: used < limit, used, limit };
}

/** Résultat du quota, avec ce qui occupe les places : le message de limite peut dire « 1 projet publié ». */
export type PublicationQuota = {
  allowed: boolean; used: number; limit: number; plan: PlanType;
  parts: { listings: number; projects: number; searchAds: number };
};

// Quota d'annonces actives à la publication (annonces + projets +
// recherches confondus) : free 1, pro 5, business illimité.
export async function checkPublicationQuota(userId: string): Promise<PublicationQuota> {
  const plan = await getPlan(userId);

  const [listings, projects, searchAds] = await Promise.all([
    supabase.from('listings').select('id', { count: 'exact', head: true }).eq('owner_id', userId).neq('status', 'inactive'),
    supabase.from('projects').select('id', { count: 'exact', head: true }).eq('owner_id', userId),
    supabase.from('search_ads').select('id', { count: 'exact', head: true }).eq('owner_id', userId).eq('status', 'active'),
  ]);

  const parts = { listings: listings.count || 0, projects: projects.count || 0, searchAds: searchAds.count || 0 };
  const used = parts.listings + parts.projects + parts.searchAds;
  return { ...computePublicationQuota(plan, used), plan, parts };
}
