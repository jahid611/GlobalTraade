import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DEFAULT_DESCRIPTION, applyPageMeta, fullTitle, routeMeta } from '@/lib/seo';

/**
 * Titre de l'onglet, description, adresse canonique et indexation de la page
 * affichée (voir src/lib/seo.ts). Monté une fois dans le routeur ; suit les
 * changements de page et de langue. Une page peut ensuite préciser les siens
 * avec `applyPageMeta` (son effet passe après celui-ci).
 */
export function RouteMeta() {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const meta = routeMeta(pathname);
    const description = meta.description ?? DEFAULT_DESCRIPTION;
    applyPageMeta({
      title: fullTitle(t(meta.title.key, meta.title.fr), pathname),
      description: t(description.key, description.fr),
      path: pathname,
      index: meta.index,
    });
  }, [pathname, t, i18n.language]);

  return null;
}
