import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/** Le rose des favoris : le même partout (carte 3D, fiches, cartes d'annonce). */
export const FAVORITE_COLOR = '#f472b6';

// Un cœur dessiné (et non l'icône 3D de la bibliothèque) : on peut le remplir de rose.
export const HEART_PATH =
  'M12 20.6 10.6 19.3C5.6 14.8 2.4 11.9 2.4 8.4 2.4 5.6 4.6 3.4 7.4 3.4c1.6 0 3.1.7 4.6 2.2 1.5-1.5 3-2.2 4.6-2.2 2.8 0 5 2.2 5 5 0 3.5-3.2 6.4-8.2 10.9L12 20.6Z';

/** Les éclats qui jaillissent autour du cœur quand on l'ajoute aux favoris. */
const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(angle), y: Math.sin(angle), big: i % 2 === 0 };
});

/**
 * Le cœur d'un bouton « favori ». Contour blanc quand l'annonce n'est pas en favori,
 * plein de rose quand elle l'est. Au clic d'ajout : le cœur s'écrase puis rebondit,
 * le rose le remplit depuis le centre, un anneau s'élargit et des éclats jaillissent.
 * Au retrait, il se dégonfle doucement. Rien ne s'anime quand l'état arrive
 * simplement du chargement de la page.
 */
export function FavoriteHeart({ active, size = 18, className = '', pop = false }: {
  active: boolean;
  size?: number;
  className?: string;
  /** rebondit aussi quand l'état change sans clic (la visite de bienvenue allume le cœur) */
  pop?: boolean;
}) {
  const still = useReducedMotion();
  const root = useRef<HTMLSpanElement>(null);
  const clicked = useRef(false);
  const [burst, setBurst] = useState(0);
  const [bounce, setBounce] = useState(0);

  // on ne réagit qu'à un vrai clic sur le bouton qui porte le cœur
  useEffect(() => {
    const button = root.current?.closest('button');
    if (!button) return;
    const mark = () => { clicked.current = true; };
    button.addEventListener('click', mark, true);
    return () => button.removeEventListener('click', mark, true);
  }, []);

  useEffect(() => {
    if (!clicked.current && !(pop && active)) return;
    clicked.current = false;
    setBounce((n) => n + 1);
    if (active) setBurst((n) => n + 1);
  }, [active, pop]);

  const animated = !still && bounce > 0;
  const spark = size * 0.95;

  return (
    <span ref={root} className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      {!still && burst > 0 && (
        <span key={`eclat-${burst}`} aria-hidden="true" className="absolute inset-0 pointer-events-none">
          <motion.span
            initial={{ scale: 0.3, opacity: 0.9 }}
            animate={{ scale: 2.4, opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full"
            style={{ border: `2px solid ${FAVORITE_COLOR}` }}
          />
          {SPARKS.map((p, i) => (
            <motion.span
              key={i}
              initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
              animate={{ x: p.x * spark, y: p.y * spark, scale: [0, 1.2, 0], opacity: [1, 1, 0] }}
              transition={{ duration: 0.6, delay: 0.08, ease: 'easeOut' }}
              className="absolute left-1/2 top-1/2 rounded-full"
              style={{
                width: p.big ? 4 : 3, height: p.big ? 4 : 3,
                marginLeft: p.big ? -2 : -1.5, marginTop: p.big ? -2 : -1.5,
                background: p.big ? FAVORITE_COLOR : '#fbcfe8',
              }}
            />
          ))}
        </span>
      )}
      <motion.span
        key={`coeur-${bounce}`}
        initial={false}
        animate={animated
          ? active
            ? { scale: [1, 0.6, 1.35, 0.92, 1.06, 1], rotate: [0, -12, 8, -4, 0, 0] }
            : { scale: [1, 0.75, 1.08, 1], rotate: 0 }
          : { scale: 1, rotate: 0 }}
        transition={{ duration: active ? 0.7 : 0.4, ease: 'easeOut' }}
        className="inline-flex"
      >
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="overflow-visible">
          {/* le contour, toujours là */}
          <path d={HEART_PATH} fill="none" stroke={active ? FAVORITE_COLOR : 'currentColor'} strokeWidth={1.8} strokeLinejoin="round" style={{ transition: 'stroke 0.2s' }} />
          {/* le rose qui remplit le cœur depuis son centre */}
          <motion.path
            d={HEART_PATH}
            fill={FAVORITE_COLOR}
            initial={false}
            animate={{ scale: active ? 1 : 0, opacity: active ? 1 : 0 }}
            transition={animated
              ? active
                ? { scale: { type: 'spring', stiffness: 420, damping: 14, delay: 0.12 }, opacity: { duration: 0.1, delay: 0.12 } }
                : { duration: 0.2 }
              : { duration: 0 }}
            style={{ transformOrigin: '12px 12px', transformBox: 'view-box' }}
          />
        </svg>
      </motion.span>
    </span>
  );
}

/** Un petit cœur rose plein, sans animation (pastilles et listes). */
export function SolidHeart({ size = 12, color = FAVORITE_COLOR, className = '' }: { size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d={HEART_PATH} fill={color} />
    </svg>
  );
}
