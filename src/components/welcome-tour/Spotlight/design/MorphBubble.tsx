import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion, type MotionValue } from 'framer-motion';
import { EASE_IN_VIEW, EASE_OUT_VIEW, SURFACE } from './tokens';

// La bulle qui se transforme.
//
// Elle n'apparaît et ne disparaît qu'une fois : d'une étape à l'autre elle
// glisse (ressort « bulle », piloté par le parent via x/y), change de taille
// (animation de layout de framer-motion : un transform, corrigé pour que le
// texte ne se déforme pas) et échange son contenu (l'ancien sort en 160 ms,
// le nouveau entre ; pas de popLayout : sous React 18, framer-motion 12 y
// lit `ref` comme une prop et le signale à chaque étape). Un reflet
// balaie le verre à chaque étape, à la couleur de l'accent.

export type BubbleShape = 'card' | 'sheet-bottom' | 'sheet-top';

export interface MorphBubbleProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style' | 'children' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'> {
  x: MotionValue<number>;
  y: MotionValue<number>;
  width: number;
  accent: string;
  shape?: BubbleShape;
  /** Hauteur max (feuille du téléphone : le contenu défile au-delà). */
  maxHeight?: number;
  /** Change à chaque étape : le contenu s'échange et le reflet passe. */
  stepKey: string | number;
  /** Retard de la toute première apparition (après l'arrivée de Globi). */
  enterDelay?: number;
  reduce: boolean;
  children: ReactNode;
}

const LAYOUT = { type: 'spring' as const, stiffness: 260, damping: 30 };

const MorphBubble = forwardRef<HTMLDivElement, MorphBubbleProps>(function MorphBubble(
  { x, y, width, accent, shape = 'card', maxHeight, stepKey, enterDelay = 0, reduce, children, className, ...rest },
  ref,
) {
  const sheet = shape !== 'card';
  // téléphone : une carte flottante, arrondie partout comme sur ordinateur
  const corners = `${sheet ? 24 : 26}px`;
  // Téléphone : pas d'animation de layout. La carte y change de hauteur et de
  // place à chaque étape ; le layout (un transform) s'y battait avec le ressort
  // de position (un autre transform) : c'était la saccade sur « Suivant ».
  const morph = !reduce && !sheet;

  return (
    <motion.div
      ref={ref}
      {...rest}
      layout={morph}
      transition={{ layout: LAYOUT, opacity: { duration: reduce ? 0.15 : 0.45, delay: reduce ? 0 : enterDelay }, scale: { ...LAYOUT, delay: reduce ? 0 : enterDelay } }}
      initial={{ opacity: 0, scale: reduce ? 1 : 0.86 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`absolute left-0 top-0 z-[5] text-left ${sheet ? (shape === 'sheet-top' ? 'mt-[env(safe-area-inset-top)]' : 'pb-[env(safe-area-inset-bottom)]') : ''} ${className ?? ''}`}
      style={{
        x,
        y,
        width,
        maxHeight,
        overflowY: sheet ? 'auto' : undefined,
        borderRadius: corners,
        // fond plein : rien du site ne doit transparaître sous le texte (et pas de backdrop-filter)
        backgroundColor: SURFACE,
        backgroundImage: 'linear-gradient(160deg, rgb(40,38,66) 0%, rgb(20,19,31) 55%, rgb(12,12,20) 100%)',
        border: '1px solid rgba(255,255,255,0.12)',
        boxShadow: `0 28px 70px rgba(0,0,0,0.6), 0 0 0 1px ${accent}26, 0 0 60px ${accent}2e`,
        transition: 'box-shadow 0.6s ease',
        transformOrigin: '50% 0%',
        // elle glisse à chaque étape : un calque à elle, déplacé sans repeindre
        willChange: 'transform',
      }}
    >
      {/* le liseré de lumière en haut du verre */}
      <motion.span
        layout={morph}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 block h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, rgba(255,255,255,0.8), transparent)`, transition: 'background 0.6s ease' }}
      />

      {/* le reflet qui balaie le verre à chaque étape */}
      {!reduce && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ borderRadius: corners }}>
          <motion.span
            key={stepKey}
            className="absolute -inset-y-4 left-0 block w-1/2"
            style={{ background: `linear-gradient(100deg, transparent 20%, ${accent}22 45%, rgba(255,255,255,0.10) 50%, transparent 75%)` }}
            initial={{ x: '-120%' }}
            animate={{ x: '260%' }}
            transition={{ duration: 1.1, ease: EASE_IN_VIEW, delay: 0.25 }}
          />
        </span>
      )}

      {/* Téléphone : l'ancien et le nouveau contenu se croisent dans la même case
          de grille. Avec mode="wait", la carte se vidait un instant, rétrécissait
          puis regrandissait (et sautait de haut en bas avec Globi). */}
      <motion.div layout={morph ? 'position' : false} className={sheet ? 'relative grid' : 'relative'}>
        <AnimatePresence mode={sheet ? 'sync' : 'wait'} initial={false}>
          <motion.div
            key={stepKey}
            className={sheet ? 'p-4 [grid-area:1/1]' : 'p-5 sm:p-6'}
            initial={{ opacity: 0, y: reduce ? 0 : 14 }}
            animate={{ opacity: 1, y: 0, transition: { duration: reduce ? 0.12 : 0.5, ease: EASE_IN_VIEW, delay: reduce ? 0 : 0.12 } }}
            exit={{ opacity: 0, y: reduce ? 0 : -10, transition: { duration: reduce ? 0.08 : 0.16, ease: EASE_OUT_VIEW } }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
});

export default MorphBubble;
