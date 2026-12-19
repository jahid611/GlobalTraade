import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useFavorite } from '@/hooks/use-favorites';
import { showError } from '@/utils/toast';

/** Le cœur d'une fiche : son état et le geste qui le change. */
export interface ListingFavorite {
  isFavorite: boolean;
  onToggle: () => void;
}

/**
 * Le favori d'une fiche d'annonce (fenêtre de la carte ou page). En
 * démonstration (visite de bienvenue) le cœur s'allume pour de faux, sans
 * aucune requête.
 */
export function useListingFavorite(listingId: string | undefined, demo: boolean): ListingFavorite {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const real = useFavorite(demo ? undefined : listingId);
  const [demoOn, setDemoOn] = useState(false);
  const onToggle = useCallback(async () => {
    if (demo) { setDemoOn((v) => !v); return; }
    const result = await real.toggle();
    if (result === 'login') navigate('/login');
    else if (result === 'error') showError(t('card.favorite_error', "Le favori n'a pas pu être enregistré. Réessayez."));
  }, [demo, real, navigate, t]);
  return { isFavorite: demo ? demoOn : real.isFavorite, onToggle };
}
