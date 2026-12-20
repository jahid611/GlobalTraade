// Aperçus de partage et plan du site, côté serveur (fonctions Cloudflare Pages :
// functions/annonce/[id].js et functions/sitemap.xml.js).
//
// Les robots des réseaux sociaux et des messageries (Facebook, LinkedIn,
// WhatsApp, X…) ne lancent pas le JavaScript du site : ils ne lisent que le
// HTML reçu. Pour qu'un lien d'annonce partagé affiche son nom, son secteur,
// son prix et sa photo, la fonction réécrit les balises <head> de index.html
// avec ce module.
//
// Uniquement des fonctions pures, sans dépendance : ce fichier est inclus
// tel quel dans les fonctions Cloudflare. Il ne lit que les colonnes que la
// vue `listings_secure` montre à un visiteur anonyme (jamais la description,
// réservée aux membres qui y ont droit).

import { industriesFr } from './server/industriesFr';

export const SITE = 'https://globly.fr';

/** Colonnes publiques lues pour l'aperçu d'une annonce. */
export const LISTING_COLUMNS = 'id,name,industry,address,country,price,image_urls,status,updated_at';

export interface PublicListing {
  id: string;
  name?: string | null;
  industry?: string | null;
  address?: string | null;
  country?: string | null;
  price?: number | string | null;
  image_urls?: string[] | string | null;
  status?: string | null;
  updated_at?: string | null;
}

export interface ShareMeta {
  title: string;
  description: string;
  url: string;
  image: string;
  imageIsDefault: boolean;
  jsonLd: Record<string, unknown>;
}

const COUNTRIES: Record<string, string> = {
  FR: 'France', ES: 'Espagne', PT: 'Portugal', DE: 'Allemagne', IT: 'Italie', GB: 'Royaume-Uni',
  BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg', MC: 'Monaco', NL: 'Pays-Bas', AT: 'Autriche',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifiant d'annonce valide (UUID) : rien d'autre n'est envoyé à la base. */
export const isListingId = (id: string | null | undefined): id is string => !!id && UUID.test(id);

/** Échappement pour un attribut ou un texte HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Échappement pour du XML (plan du site). */
export const escapeXml = escapeHtml;

/** Coupe un texte trop long sur un mot, avec « … ». */
export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

/** Secteur en français (les annonces le stockent en anglais ou en français). */
export function industryLabel(industry: string | null | undefined): string {
  if (!industry) return '';
  return industriesFr[industry] || industry;
}

/** Ville ou lieu affiché : la dernière partie de l'adresse (« 12 rue X, 69001 Lyon » → « 69001 Lyon »). */
export function placeLabel(address: string | null | undefined): string {
  if (!address) return '';
  const parts = address.split(',').map((part) => part.trim()).filter(Boolean);
  const last = parts[parts.length - 1] || '';
  // « France » en fin d'adresse : on prend la partie d'avant.
  if (parts.length > 1 && /^(france|espa[ñn]a|spain|portugal|deutschland|germany|italia|italy|united kingdom|royaume-uni)$/i.test(last)) {
    return parts[parts.length - 2];
  }
  return last;
}

export function formatPrice(price: number | string | null | undefined): string {
  const value = Number(price);
  if (!Number.isFinite(value) || value <= 0) return '';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value).replace(/\u202f|\u00a0/g, ' ')} €`;
}

function firstImage(images: PublicListing['image_urls']): string | null {
  const list = Array.isArray(images) ? images : typeof images === 'string' && images ? [images] : [];
  const url = list.find((u) => typeof u === 'string' && /^https:\/\//.test(u));
  return url || null;
}

/** Titre, description, image et données structurées de l'aperçu d'une annonce. */
export function listingShareMeta(listing: PublicListing): ShareMeta {
  const url = `${SITE}/annonce/${listing.id}`;
  const name = truncate(listing.name?.trim() || 'Entreprise à reprendre', 70);
  const sector = industryLabel(listing.industry);
  const place = [placeLabel(listing.address), COUNTRIES[(listing.country || '').toUpperCase()] || ''].filter(Boolean);
  const where = [...new Set(place)].join(', ');
  const price = formatPrice(listing.price);

  const title = `${name} · À reprendre sur Globly`;
  const facts = [sector, where, price ? `prix demandé ${price}` : ''].filter(Boolean).join(' · ');
  const description = truncate(
    `${facts ? `${facts}. ` : ''}Entreprise à reprendre sur Globly : contactez le cédant directement, sans commission sur la vente.`,
    200,
  );
  const image = firstImage(listing.image_urls);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    url,
    category: sector || undefined,
    image: image || `${SITE}/og-image.png`,
    brand: { '@type': 'Brand', name: 'Globly' },
  };
  const amount = Number(listing.price);
  if (Number.isFinite(amount) && amount > 0) {
    jsonLd.offers = {
      '@type': 'Offer',
      url,
      price: Math.round(amount),
      priceCurrency: 'EUR',
      availability: listing.status === 'sold' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
    };
  }

  return { title, description, url, image: image || `${SITE}/og-image.png`, imageIsDefault: !image, jsonLd };
}

/** JSON-LD sûr à placer dans une balise <script> (pas de « </script> » possible). */
export function jsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export interface SitemapEntry { path: string; lastmod?: string | null; priority?: number }

/** Plan du site (sitemap.xml) : pages publiques puis annonces. */
export function renderSitemap(entries: SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const lastmod = entry.lastmod && !Number.isNaN(Date.parse(entry.lastmod))
      ? `<lastmod>${new Date(entry.lastmod).toISOString().slice(0, 10)}</lastmod>` : '';
    const priority = entry.priority !== undefined ? `<priority>${entry.priority.toFixed(1)}</priority>` : '';
    return `  <url><loc>${escapeXml(`${SITE}${entry.path}`)}</loc>${lastmod}${priority}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Les pages publiques fixes du plan du site (mêmes adresses que src/lib/seo.ts). */
export const STATIC_SITEMAP: SitemapEntry[] = [
  { path: '/', priority: 1 },
  { path: '/marketplace', priority: 0.9 },
  { path: '/app', priority: 0.7 },
  { path: '/payment', priority: 0.6 },
  { path: '/projects', priority: 0.6 },
  { path: '/partenaire', priority: 0.5 },
  { path: '/faq', priority: 0.5 },
  { path: '/contact', priority: 0.4 },
  { path: '/terms', priority: 0.2 },
  { path: '/privacy', priority: 0.2 },
  { path: '/legal', priority: 0.2 },
];
