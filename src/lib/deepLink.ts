// Liens directs (boutons des e-mails) : amener la personne pile au bon endroit
// de la page, puis le lui montrer d'un halo bref. Rien ne dépend d'une classe
// CSS : l'animation passe par l'API Web Animations.

/** Fait défiler jusqu'à l'élément et l'entoure brièvement d'un halo bleu. */
export function flashElement(el: Element | null | undefined, block: ScrollLogicalPosition = 'center') {
  if (!el) return;
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block });
  if (reduce || typeof (el as HTMLElement).animate !== 'function') return;
  const ring = (a: number, s: number) => `0 0 0 ${s}px hsl(var(--primary) / ${a})`;
  (el as HTMLElement).animate(
    [
      { boxShadow: ring(0, 0) },
      { boxShadow: ring(0.75, 4), offset: 0.15 },
      { boxShadow: ring(0.75, 4), offset: 0.7 },
      { boxShadow: ring(0, 10) },
    ],
    { duration: 2600, easing: 'ease-out', delay: 350 },
  );
}

/**
 * Attend qu'un élément apparaisse dans la page (contenu chargé après coup,
 * fenêtre qui s'ouvre…), puis le montre. Abandonne au bout de `timeout` ms.
 * Renvoie une fonction d'annulation.
 */
export function flashWhenReady(
  find: () => Element | null | undefined,
  { timeout = 8000, block = 'center' as ScrollLogicalPosition } = {},
): () => void {
  let stopped = false;
  const started = Date.now();
  const tick = () => {
    if (stopped) return;
    const el = find();
    if (el) { flashElement(el, block); return; }
    if (Date.now() - started < timeout) window.setTimeout(tick, 150);
  };
  // laisse le temps au rendu (et aux animations d'entrée) de se poser
  const first = window.setTimeout(tick, 250);
  return () => { stopped = true; window.clearTimeout(first); };
}
