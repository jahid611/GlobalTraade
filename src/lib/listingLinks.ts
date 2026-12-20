// Adresses d'une annonce. La page de l'annonce (/annonce/:id) est l'adresse à
// partager : légère, sans la carte 3D. La carte garde ses liens (/app?listing=).

/** Chemin de la page d'une annonce. */
export const listingPath = (id: string) => `/annonce/${encodeURIComponent(id)}`;

/** Adresse complète, à copier ou partager. */
export const listingUrl = (id: string, origin = typeof window !== 'undefined' ? window.location.origin : 'https://globly.fr') =>
  `${origin}${listingPath(id)}`;

/** L'annonce sur la carte 3D : le globe vole jusqu'à elle et ouvre sa fiche. */
export const listingOnMapPath = (id: string) => `/app?listing=${encodeURIComponent(id)}`;
