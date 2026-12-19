import type { Listing } from '@/types/domain';

// L'annonce de démonstration que la visite de bienvenue ouvre pour montrer
// la vraie fiche : accord de confidentialité, Data Room, simulateur, messagerie.
// Elle n'existe qu'en mémoire : jamais écrite en base, et la fiche ouverte en
// mode démo (BusinessModal `demo`) ne fait aucune requête pour elle.

export const DEMO_LISTING_ID = 'demo-visite-boulangerie-solene';

const NOW = '2026-09-01T09:00:00.000Z';

export const DEMO_LISTING: Listing = {
  id: DEMO_LISTING_ID,
  name: 'Boulangerie Solène, fournil',
  owner_id: 'demo-visite-vendeur',
  industry: 'Bakery-Pastry',
  country: 'FR',
  region: null,
  city: 'Lyon',
  postal_code: '69003',
  address: 'Lyon 3e, quartier Montchat',
  lat: null,
  lng: null,
  location: null,
  price: 480000,
  rent: 28800, // annuel (la fiche affiche « Loyer annuel »)
  employees: 6,
  surface: 140,
  siret: null,
  hide_siret: null,
  logo_url: '/parcours/logo-boulangerie.webp',
  website_url: null,
  image_urls: ['/parcours/accueil-boutique.webp', '/parcours/visage-boulangere.webp'],
  established_year: 2009,
  requires_nda: true,
  management_type: null,
  client_concentration: null,
  digital_maturity: null,
  market_trend: null,
  is_premium: false,
  status: 'active',
  share_financials: true,
  boosted_until: null,
  created_at: NOW,
  updated_at: NOW,
  last_confirmed_at: NOW,
  renewal_requested_at: null,
  inactive_since: null,
  renewal_reminder_sent_at: null,
  revenue_n1: 620000,
  revenue_n2: 585000,
  revenue_n3: 548000,
  ebitda: 112000,
  description:
    "Boulangerie-pâtisserie artisanale tenue depuis 2009, fournil sur place et levain maison. Clientèle fidèle de quartier, deux tournées de livraison pour des restaurants, une équipe de six personnes formée et autonome.",
  reason_for_selling: 'Départ à la retraite, accompagnement possible pendant trois mois.',
  lease_details: 'Bail commercial 3-6-9 renouvelé en 2022, loyer de 2 400 € par mois, charges comprises.',
  view_count: 128,
  favorites_count: 14,
};

/** Le vendeur affiché sur la fiche de démonstration. */
export const DEMO_SELLER = { id: 'demo-visite-vendeur', full_name: 'Solène M.', avatar_url: '/parcours/visage-boulangere.webp' };

/** Les documents de la Data Room de démonstration (aucun fichier réel derrière). */
export const DEMO_DOCUMENTS = [
  { id: 'demo-doc-1', listing_id: DEMO_LISTING_ID, name: 'Bilan comptable 2024.pdf', file_path: '', size_bytes: 1_840_000, created_at: '2026-03-12T10:00:00.000Z' },
  { id: 'demo-doc-2', listing_id: DEMO_LISTING_ID, name: 'Bilan comptable 2023.pdf', file_path: '', size_bytes: 1_720_000, created_at: '2025-03-10T10:00:00.000Z' },
  { id: 'demo-doc-3', listing_id: DEMO_LISTING_ID, name: 'Liasse fiscale 2024.pdf', file_path: '', size_bytes: 960_000, created_at: '2026-04-02T10:00:00.000Z' },
  { id: 'demo-doc-4', listing_id: DEMO_LISTING_ID, name: 'Bail commercial.pdf', file_path: '', size_bytes: 640_000, created_at: '2022-06-20T10:00:00.000Z' },
];

/**
 * La conversation de démonstration avec la vendeuse (étape « messagerie ») :
 * jouée dans le vrai panneau de discussion (ChatPanel `demo`), jamais envoyée.
 */
export const DEMO_CHAT = {
  /** le membre qui visite, côté démonstration */
  memberId: 'demo-visite-membre',
  first: "Bonjour Solène, votre boulangerie m'intéresse beaucoup. Pourrions-nous en parler ?",
  reply: 'Bonjour ! Avec plaisir. Je vous envoie le détail du chiffre d\'affaires, et on s\'appelle jeudi à 18 h ?',
};
