import { forwardRef, useLayoutEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from '@/components/icons/ph';
import { AccentStroke, KineticTitle } from './KineticTitle';
import { EASE_IN_VIEW, EASE_OUT_VIEW, GOLD, INDIGO, INDIGO_LIGHT } from './tokens';

// L'ouverture, comme un générique.
//
// La salle s'éteint (Stage), Globi arrive en vol depuis sa place et salue
// (GlobiActor, placé par le parent au-dessus du titre grâce à `globiSpace`),
// puis : « Bienvenue sur Globly » s'espace, « Bonjour, » monte au masque et
// le prénom s'écrit lettre par lettre, souligné d'un trait d'or qui se
// dessine. Le bouton arrive en dernier, quand tout est lisible.
//
// À monter dans un <AnimatePresence> : à la sortie, tout remonte et s'efface
// pendant que la lumière part vers la première étape.

export interface IntroProps {
  firstName: string;
  onStart: () => void;
  titleId: string;
  descId: string;
  /** Place réservée au-dessus du titre pour Globi, en px. */
  globiSpace: number;
  /** La place de Globi mesurée : centre horizontal et bas de l'espace réservé (px, écran). */
  onGlobiSpot?: (spot: { cx: number; bottom: number }) => void;
  /** Quand Globi a fini d'arriver : la typo démarre (secondes). */
  delay?: number;
  reduce: boolean;
}

const Intro = forwardRef<HTMLButtonElement, IntroProps>(function Intro(
  { firstName, onStart, titleId, descId, globiSpace, onGlobiSpot, delay = 1.1, reduce },
  primaryRef,
) {
  const spotRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = spotRef.current;
    if (!el || !onGlobiSpot) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      onGlobiSpot({ cx: r.left + r.width / 2, bottom: r.bottom });
    };
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [onGlobiSpot]);

  const d = reduce ? 0 : delay;
  const nameDelay = d + 0.35;
  const nameEnd = nameDelay + firstName.length * 0.045 + 0.4;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="pointer-events-none absolute inset-0 z-[5] isolate flex flex-col items-center justify-center px-6 text-center"
      exit={reduce ? { opacity: 0, transition: { duration: 0.15 } } : { opacity: 0, y: -40, transition: { duration: 0.4, ease: EASE_OUT_VIEW } }}
    >
      {/* une pénombre sous le texte : lisible quel que soit le site derrière (dégradé statique) */}
      <motion.div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 -z-10 h-[620px] w-[760px] max-w-[160vw] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: 'radial-gradient(closest-side, rgba(4,4,12,0.85), rgba(4,4,12,0.55) 55%, transparent)' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduce ? 0.15 : 0.9 }}
      />
      <div ref={spotRef} aria-hidden="true" className="w-px" style={{ height: globiSpace }} />

      <motion.p
        className="text-[11px] font-semibold uppercase text-[#a5a2ff] sm:text-xs"
        initial={reduce ? { opacity: 0 } : { opacity: 0, letterSpacing: '0.6em' }}
        animate={{ opacity: 1, letterSpacing: '0.3em' }}
        transition={{ duration: reduce ? 0.15 : 1.1, ease: EASE_IN_VIEW, delay: d }}
      >
        Bienvenue sur Globly
      </motion.p>

      <h2 id={titleId} className="mt-4 font-['Unbounded'] text-[34px] font-semibold leading-[1.05] tracking-tight sm:text-6xl" aria-label={`Bonjour ${firstName} !`}>
        <span aria-hidden="true" className="block">
          <KineticTitle as="span" text="Bonjour," delay={d + 0.12} reduce={reduce} className="block text-white/90" />
          <span className="relative inline-block">
            {/* le prénom en blanc lumineux, le point d'exclamation en or (pas de
                background-clip : les lettres animées ont chacune leur calque) */}
            <KineticTitle
              as="span"
              text={`${firstName} !`}
              split="letters"
              delay={nameDelay}
              reduce={reduce}
              highlight={1}
              highlightColor={GOLD}
              className="block text-white"
              style={{ textShadow: `0 0 32px ${INDIGO_LIGHT}66` }}
            />
            <AccentStroke color={GOLD} width={180} delay={reduce ? 0 : nameEnd} reduce={reduce} className="absolute -bottom-3 left-1/2 h-3 w-[70%] -translate-x-1/2" />
          </span>
        </span>
      </h2>

      <motion.p
        id={descId}
        className="mt-7 max-w-sm text-[15px] leading-relaxed text-white/75 sm:text-base"
        initial={{ opacity: 0, y: reduce ? 0 : 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0.15 : 0.6, ease: EASE_IN_VIEW, delay: reduce ? 0 : nameEnd + 0.15 }}
      >
        Je vous fais faire le tour en 1 minute.
      </motion.p>

      <motion.button
        ref={primaryRef}
        type="button"
        onClick={onStart}
        className="pointer-events-auto group relative mt-8 inline-flex h-12 items-center gap-2 overflow-hidden rounded-full px-7 text-[15px] font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        style={{ background: INDIGO, boxShadow: `0 14px 40px ${INDIGO}73, inset 0 1px 0 rgba(255,255,255,0.25)` }}
        initial={{ opacity: 0, scale: reduce ? 1 : 0.8, y: reduce ? 0 : 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 320, damping: 18, delay: nameEnd + 0.3 }}
        whileHover={reduce ? undefined : { scale: 1.04 }}
        whileTap={reduce ? undefined : { scale: 0.97 }}
      >
        {/* un éclat traverse le bouton quand il arrive */}
        {!reduce && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 block w-1/2"
            style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent)' }}
            initial={{ x: '-120%' }}
            animate={{ x: '320%' }}
            transition={{ duration: 0.9, ease: EASE_IN_VIEW, delay: nameEnd + 0.55 }}
          />
        )}
        <span className="relative">C'est parti</span>
        <ArrowRight className="relative h-4 w-4 transition-transform group-hover:translate-x-0.5" weight="bold" />
      </motion.button>
    </motion.div>
  );
});

export default Intro;
