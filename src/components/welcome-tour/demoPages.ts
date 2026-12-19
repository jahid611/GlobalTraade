import type { Listing } from '@/types/domain';
import type { CompanyResult } from '@/services/sireneService';
import { DEMO_LISTING, DEMO_SELLER } from './demoListing';

// Le contenu fictif du tableau de bord et de la prospection pendant la visite
// de bienvenue (tourBus : setTourPageDemo). Tout est en mémoire : rien n'est lu
// ni écrit en base, aucun appel au registre des entreprises.

/** le membre qui visite, côté démonstration */
export const DEMO_MEMBER_ID = 'demo-visite-membre';

const NOW = '2026-09-01T09:00:00.000Z';

const listing = (over: Partial<Listing> & Pick<Listing, 'id' | 'name'>): Listing => ({
  ...DEMO_LISTING,
  logo_url: null,
  view_count: 0,
  favorites_count: 0,
  created_at: NOW,
  updated_at: NOW,
  ...over,
});

/* ------------------------------------------------------------- Mes annonces (cédant) */

/** L'annonce du cédant : Boulangerie Solène, publiée par lui. */
export const DEMO_MY_LISTING: Listing = { ...DEMO_LISTING, owner_id: DEMO_MEMBER_ID };

/** Ses statistiques, qui défilent jusqu'à ces valeurs. */
export const DEMO_LISTING_STATS = { views: DEMO_LISTING.view_count ?? 128, contacts: 9, ndas: 4 };

/* ------------------------------------------------------------- Suggestions (repreneur) */

/** Le projet du repreneur de démonstration, au format du profil (Réglages > critères). */
const DEMO_BUYER_PROFILE = {
  target_sectors: 'Bakery-Pastry,Bakery',
  target_geo: 'ara',
  target_budget: '250 – 500 k€',
  apport: 160000,
};

export const DEMO_SUGGESTIONS: Listing[] = [
  { ...DEMO_LISTING },
  listing({
    id: 'demo-visite-fournil-pentes',
    name: 'Fournil des Pentes',
    owner_id: 'demo-visite-vendeur-2',
    industry: 'Bakery',
    city: 'Lyon',
    postal_code: '69001',
    address: 'Lyon 1er, pentes de la Croix-Rousse',
    // un peu au-dessus du budget : la note le dit (≈ Prix)
    price: 520000,
    rent: 21600,
    employees: 4,
    surface: 95,
    image_urls: ['/tour/demo/fournil.webp'],
    established_year: 2011,
    revenue_n1: 410000,
    ebitda: 74000,
    view_count: 86,
  }),
  listing({
    id: 'demo-visite-vitrine-verte',
    name: 'La Vitrine Verte',
    owner_id: 'demo-visite-vendeur-3',
    industry: 'Bakery-Pastry',
    city: 'Villeurbanne',
    postal_code: '69100',
    address: 'Villeurbanne, Gratte-Ciel',
    price: 395000,
    rent: 26400,
    employees: 5,
    surface: 120,
    image_urls: ['/tour/demo/vitrine-verte.webp'],
    established_year: 2004,
    revenue_n1: 530000,
    ebitda: 96000,
    view_count: 152,
  }),
];

/** Les vendeurs affichés sur les cartes (« Publié par »). */
export const DEMO_SELLERS: Record<string, { id: string; full_name: string; avatar_url: string | null }> = {
  [DEMO_SELLER.id]: DEMO_SELLER,
  'demo-visite-vendeur-2': { id: 'demo-visite-vendeur-2', full_name: 'Karim B.', avatar_url: '/parcours/visage-entrepreneur.webp' },
  'demo-visite-vendeur-3': { id: 'demo-visite-vendeur-3', full_name: 'Hélène D.', avatar_url: '/parcours/visage-repreneuse.webp' },
};

/** L'annonce que le cœur met en favori pendant la scène. */
export const DEMO_LIKED_ID = DEMO_LISTING.id;

/* ------------------------------------------------------------- le tableau de bord */

/** Les données du tableau de bord, au format de sa requête. */
export function demoDashboardData(tab: 'listings' | 'suggestions', firstName: string, favorite: boolean) {
  const seller = tab === 'listings';
  const liked = DEMO_SUGGESTIONS.find((l) => l.id === DEMO_LIKED_ID);
  return {
    myListings: seller ? [DEMO_MY_LISTING] : [],
    myFavorites: !seller && favorite && liked ? [liked] : [],
    allSuggested: seller ? [] : DEMO_SUGGESTIONS,
    profileViews: seller ? 37 : 6,
    profile: {
      id: DEMO_MEMBER_ID,
      full_name: firstName,
      plan_type: 'free',
      kyc_status: null,
      ...(seller ? {} : DEMO_BUYER_PROFILE),
    },
    conversationsCount: seller ? DEMO_LISTING_STATS.contacts : 1,
    connectionsCount: seller ? 3 : 1,
  };
}

/* ------------------------------------------------------------- la prospection */

/** Ce que la recherche tape toute seule, et ce que la vraie liste choisit. */
export const DEMO_RADAR_QUERY = {
  activity: 'boulangerie',
  ape: '10.71C',
  dept: 'Lyon',
  deptCode: '69',
  deptLabel: 'Rhône',
};

const company = (c: Omit<CompanyResult, 'code_ape' | 'libelle_ape' | 'departement' | 'region' | 'raw' | 'tranche_effectif_code'>): CompanyResult => ({
  ...c,
  code_ape: '10.71C',
  libelle_ape: 'Boulangerie-pâtisserie (fabrication)',
  departement: '69',
  region: '84',
  tranche_effectif_code: '',
  raw: null,
});

/** Les entreprises « trouvées » (fictives, numéros SIREN inventés), du meilleur score au plus faible. */
export const DEMO_COMPANIES: CompanyResult[] = [
  company({
    siren: '000000001', nom: 'Boulangerie Martin et Fils', ville: 'Lyon', code_postal: '69007',
    date_creation: '1994-03-01', anciennete: 31, tranche_effectif: '6 à 9 salariés', nature_juridique: 'SARL',
    dirigeant_nom: 'Jean-Pierre Martin', dirigeant_age: 63, score: 6,
    scoreReasons: ['Entreprise mature (31 ans)', 'Dirigeant 63 ans, départ retraite probable', 'Forme juridique sérieuse'],
  }),
  company({
    siren: '000000002', nom: 'Au Pain Doré', ville: 'Villeurbanne', code_postal: '69100',
    date_creation: '2003-09-15', anciennete: 22, tranche_effectif: '3 à 5 salariés', nature_juridique: 'SARL',
    dirigeant_nom: 'Sylvie Caron', dirigeant_age: 58, score: 5,
    scoreReasons: ['Entreprise mature (22 ans)', 'Dirigeant 58 ans, horizon transmission', 'Forme juridique sérieuse'],
  }),
  company({
    siren: '000000003', nom: 'Boulangerie Saint-Jean', ville: 'Lyon', code_postal: '69005',
    date_creation: '2007-05-02', anciennete: 18, tranche_effectif: '1 ou 2 salariés', nature_juridique: 'Entrepreneur individuel',
    dirigeant_nom: 'Marc Vidal', dirigeant_age: 61, score: 5,
    scoreReasons: ['Entreprise mature (18 ans)', 'Dirigeant 61 ans, départ retraite probable'],
  }),
  company({
    siren: '000000004', nom: 'Le Fournil de Gerland', ville: 'Lyon', code_postal: '69007',
    date_creation: '2013-11-20', anciennete: 12, tranche_effectif: '3 à 5 salariés', nature_juridique: 'SAS',
    dirigeant_nom: 'Nadia Benali', dirigeant_age: 52, score: 3,
    scoreReasons: ['Ancienneté 12 ans', 'Dirigeant 52 ans', 'Forme juridique sérieuse'],
  }),
];

/** Le total annoncé par la recherche de démonstration. */
export const DEMO_RADAR_TOTAL = 148;

/** L'entreprise ajoutée au suivi pendant la scène, et son statut dans le CRM. */
export const DEMO_TRACKED_SIREN = DEMO_COMPANIES[0].siren;
export const DEMO_TRACKED_STATUS = 'À qualifier';
