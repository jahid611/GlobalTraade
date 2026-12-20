// Référencement : titre, description, adresse canonique et indexation de
// chaque page.
//
// Le site est une application d'une seule page : sans ce module, toutes les
// pages s'appelaient « Globly » et partageaient la description d'index.html.
// `routeMeta` dit, pour une adresse, quel titre et quelle description montrer
// et si les moteurs de recherche peuvent l'indexer ; `applyPageMeta` écrit ces
// informations dans <head>. Une page qui connaît mieux son contenu (la fiche
// d'une annonce, par exemple) appelle elle-même `applyPageMeta` après coup.
//
// Les aperçus de partage (réseaux sociaux, messageries) ne lisent pas le
// JavaScript : pour les annonces, ils sont servis par la fonction Cloudflare
// functions/annonce/[id].js.

export const SITE_URL = 'https://globly.fr';
export const SITE_NAME = 'Globly';
export const DEFAULT_IMAGE = `${SITE_URL}/og-image.png`;

/** Texte à traduire : clé i18n et texte français écrit dans le code. */
export interface Text { key: string; fr: string }

export interface RouteMeta {
  title: Text;
  description?: Text;
  /** false : page privée ou sans intérêt pour un moteur de recherche (noindex) */
  index: boolean;
}

const page = (key: string, fr: string): Text => ({ key: `seo.${key}`, fr });

const HOME: RouteMeta = {
  title: page('home_title', 'Céder ou reprendre une entreprise, sans commission'),
  description: page('home_desc', "Globly met en relation cédants et repreneurs d'entreprises : annonces de commerces et PME à reprendre en France et en Europe, carte, messagerie, accords de confidentialité, sans commission sur la vente."),
  index: true,
};

/** Pages publiques, à indexer. */
const PUBLIC: Record<string, RouteMeta> = {
  '/': HOME,
  '/marketplace': {
    title: page('marketplace_title', 'Entreprises et commerces à reprendre'),
    description: page('marketplace_desc', 'Toutes les annonces de cession sur Globly : commerces, restaurants, PME, entreprises de services. Filtrez par secteur, lieu et prix, puis contactez le cédant directement.'),
    index: true,
  },
  '/app': {
    title: page('map_title', 'Carte des entreprises à reprendre'),
    description: page('map_desc', 'Explorez sur une carte les entreprises à reprendre près de chez vous ou dans le pays de votre choix.'),
    index: true,
  },
  '/payment': {
    title: page('pricing_title', 'Formules et prix'),
    description: page('pricing_desc', "Les formules Globly pour céder ou reprendre une entreprise : gratuit pour commencer, sans commission sur la vente."),
    index: true,
  },
  '/projects': {
    title: page('projects_title', 'Projets de reprise et de création'),
    description: page('projects_desc', "Les projets d'entrepreneurs qui cherchent une entreprise, des associés ou des moyens pour se lancer."),
    index: true,
  },
  '/partenaire': {
    title: page('partners_title', 'Espace partenaires'),
    description: page('partners_desc', "Experts-comptables, avocats, banques, réseaux d'accompagnement : travaillez avec Globly autour des cessions et reprises d'entreprises."),
    index: true,
  },
  '/faq': {
    title: page('faq_title', 'Questions fréquentes'),
    description: page('faq_desc', 'Tout savoir sur Globly : publier une annonce, contacter un cédant, confidentialité, formules et paiements.'),
    index: true,
  },
  '/contact': {
    title: page('contact_title', 'Nous contacter'),
    description: page('contact_desc', "Une question sur Globly, une annonce ou un paiement ? Écrivez-nous, nous répondons rapidement."),
    index: true,
  },
  '/terms': { title: page('terms_title', "Conditions générales d'utilisation"), index: true },
  '/privacy': { title: page('privacy_title', 'Politique de confidentialité'), index: true },
  '/legal': { title: page('legal_title', 'Mentions légales'), index: true },
};

/** Pages réservées aux membres, à l'administration, ou techniques : jamais indexées. */
const PRIVATE: Record<string, Text> = {
  '/login': page('login_title', 'Connexion'),
  '/dashboard': page('dashboard_title', 'Tableau de bord'),
  '/messages': page('messages_title', 'Messages'),
  '/settings': page('settings_title', 'Paramètres'),
  '/profile': page('profile_title', 'Mon profil'),
  '/secteur': page('sector_title', 'Mon secteur'),
  '/radar': page('radar_title', 'Prospection'),
  '/admin': page('admin_title', 'Administration'),
  '/acces-refuse': page('denied_title', 'Accès refusé'),
  '/session-expiree': page('expired_title', 'Session expirée'),
  '/maintenance': page('maintenance_title', 'Maintenance'),
  '/annonce-introuvable': page('listing_missing_title', 'Annonce introuvable'),
};

const LISTING: RouteMeta = { title: page('listing_title', "Entreprise à reprendre"), index: true };
const MEMBER: RouteMeta = { title: page('member_title', 'Profil de membre'), index: false };
const NOT_FOUND: RouteMeta = { title: page('not_found_title', 'Page introuvable'), index: false };

/** Adresse sans barre finale (sauf l'accueil). */
export function normalizePath(pathname: string): string {
  const clean = (pathname || '/').split(/[?#]/)[0];
  return clean.length > 1 ? clean.replace(/\/+$/, '') || '/' : '/';
}

/** Titre, description et indexation d'une adresse du site. */
export function routeMeta(pathname: string): RouteMeta {
  const path = normalizePath(pathname);
  if (PUBLIC[path]) return PUBLIC[path];
  if (PRIVATE[path]) return { title: PRIVATE[path], index: false };
  if (/^\/annonce\/[^/]+$/.test(path)) return LISTING;
  if (/^\/profile\/[^/]+$/.test(path)) return MEMBER;
  if (path.startsWith('/apercu-')) return { title: page('preview_title', 'Aperçu'), index: false };
  return NOT_FOUND;
}

/** « Page · Globly » ; l'accueil met le nom du site en premier. */
export function fullTitle(title: string, pathname: string): string {
  return normalizePath(pathname) === '/' ? `${SITE_NAME} · ${title}` : `${title} · ${SITE_NAME}`;
}

/** Description par défaut (celle de l'accueil), pour les pages qui n'en ont pas. */
export const DEFAULT_DESCRIPTION: Text = HOME.description as Text;

/** Tous les textes de référencement (pour vérifier qu'ils sont traduits). */
export function allSeoTexts(): Text[] {
  const metas = [...Object.values(PUBLIC), LISTING, MEMBER, NOT_FOUND];
  return [
    ...metas.flatMap((m) => [m.title, ...(m.description ? [m.description] : [])]),
    ...Object.values(PRIVATE),
    page('preview_title', 'Aperçu'),
  ];
}

/** Les adresses publiques fixes (plan du site). */
export const PUBLIC_PATHS = Object.keys(PUBLIC);

export interface PageMeta {
  /** titre complet, tel qu'affiché dans l'onglet */
  title: string;
  description?: string;
  /** chemin de l'adresse canonique (sans le domaine) */
  path: string;
  index: boolean;
  /** image de partage (adresse complète) */
  image?: string;
}

function setMeta(attribute: 'name' | 'property', key: string, content: string | null) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (content === null) { element?.remove(); return; }
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

function setCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
}

/** Écrit le titre, la description, l'adresse canonique et l'indexation dans <head>. */
export function applyPageMeta(meta: PageMeta): void {
  if (typeof document === 'undefined') return;
  const url = `${SITE_URL}${normalizePath(meta.path)}`;
  document.title = meta.title;
  if (meta.description) {
    setMeta('name', 'description', meta.description);
    setMeta('property', 'og:description', meta.description);
    setMeta('name', 'twitter:description', meta.description);
  }
  setMeta('property', 'og:title', meta.title);
  setMeta('name', 'twitter:title', meta.title);
  setMeta('property', 'og:url', url);
  setMeta('property', 'og:image', meta.image || DEFAULT_IMAGE);
  setMeta('name', 'twitter:image', meta.image || DEFAULT_IMAGE);
  setMeta('name', 'robots', meta.index ? null : 'noindex, nofollow');
  setCanonical(url);
}
