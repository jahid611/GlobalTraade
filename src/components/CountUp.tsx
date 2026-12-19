import { useEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

const EASE_IN_VIEW: [number, number, number, number] = [0.16, 1, 0.3, 1];
const whole = (n: number) => String(Math.round(n));

/**
 * Un nombre qui défile jusqu'à sa valeur, depuis `from` la première fois puis
 * depuis la valeur affichée. Le texte est écrit directement dans le nœud : pas
 * de rendu React à chaque image.
 */
export function CountUp({ value, from = 0, duration = 1.1, delay = 0, format = whole, className }: {
  value: number;
  from?: number;
  duration?: number;
  delay?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(from);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) { shown.current = value; el.textContent = format(value); return; }
    const controls = animate(shown.current, value, {
      duration, delay, ease: EASE_IN_VIEW,
      onUpdate: (v) => { shown.current = v; el.textContent = format(v); },
    });
    return () => controls.stop();
    // format est une fonction d'affichage : la changer ne relance pas le défilement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, delay, reduce]);
  return <span ref={ref} className={className}>{format(from)}</span>;
}
