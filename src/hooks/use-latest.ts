import { useLayoutEffect, useRef } from 'react';

/**
 * Une référence toujours à jour vers une valeur (souvent une fonction du
 * composant). Pour un effet qui ne doit se relancer que lorsque certaines
 * données changent (un identifiant, l'ouverture d'un panneau) mais qui appelle
 * une fonction recréée à chaque rendu : l'effet lit `ref.current` au lieu de
 * dépendre de la fonction, sans fermeture périmée et sans boucle.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
