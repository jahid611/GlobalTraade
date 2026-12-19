import { createElement, useEffect, useMemo, type CSSProperties } from 'react';
import { motion, useSpring, useTransform } from 'framer-motion';
import { EASE_IN_VIEW } from './tokens';

// La typographie cinétique : titres révélés au masque, chiffres qui roulent,
// trait d'accent qui se dessine. Le texte reste un vrai texte (lu par les
// lecteurs d'écran, sélectionnable) : seules des enveloppes bougent.

export interface KineticTitleProps {
  text: string;
  /** Balise du titre (h1, h2…). */
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  id?: string;
  className?: string;
  style?: CSSProperties;
  /** Révélation mot par mot (titres) ou lettre par lettre (le prénom qui s'écrit). */
  split?: 'words' | 'letters';
  /** Délai avant le premier mot, en secondes. */
  delay?: number;
  /** Écart entre deux morceaux, en secondes. */
  stagger?: number;
  /** Mot mis en couleur (index dans `text.split(' ')`). */
  highlight?: number;
  highlightColor?: string;
  reduce?: boolean;
}

export function KineticTitle({
  text,
  as = 'h2',
  id,
  className,
  style,
  split = 'words',
  delay = 0,
  stagger,
  highlight,
  highlightColor,
  reduce = false,
}: KineticTitleProps) {
  const words = useMemo(() => text.split(' '), [text]);
  const step = stagger ?? (split === 'words' ? 0.055 : 0.045);

  if (reduce) return createElement(as, { id, className, style }, text);

  let k = 0;
  const children = words.map((word, wi) => {
    const color = wi === highlight ? highlightColor : undefined;
    const pieces = split === 'letters' ? Array.from(word) : [word];
    const node = (
      <span key={wi} className="inline-block whitespace-nowrap" style={{ color }}>
        {pieces.map((piece, pi) => {
          const i = k++;
          return (
            // le masque : le morceau monte depuis sous la ligne de base
            <span key={pi} className="inline-block overflow-hidden pb-[0.12em] -mb-[0.12em] align-bottom">
              <motion.span
                className="inline-block"
                initial={{ y: '110%', rotate: split === 'letters' ? 8 : 3 }}
                animate={{ y: '0%', rotate: 0 }}
                transition={{ duration: split === 'letters' ? 0.5 : 0.7, ease: EASE_IN_VIEW, delay: delay + i * step }}
              >
                {piece}
              </motion.span>
            </span>
          );
        })}
      </span>
    );
    return wi < words.length - 1 ? [node, ' '] : [node];
  });

  return createElement(as, { id, className, style }, children);
}

/* ------------------------------------------------------------------ trait d'accent */

export interface AccentStrokeProps {
  color: string;
  width?: number;
  delay?: number;
  className?: string;
  reduce?: boolean;
}

/** Un trait de pinceau sous un titre, qui se dessine de gauche à droite. */
export function AccentStroke({ color, width = 72, delay = 0, className, reduce = false }: AccentStrokeProps) {
  return (
    <svg aria-hidden="true" width={width} height={10} viewBox="0 0 72 10" preserveAspectRatio="none" className={className}>
      <motion.path
        d="M2 7 C 16 2, 34 2, 46 5 S 64 8, 70 3"
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        initial={reduce ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: 0.7, ease: EASE_IN_VIEW, delay }, opacity: { duration: 0.1, delay } }}
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ chiffres qui roulent */

export interface RollingNumberProps {
  value: number;
  className?: string;
  style?: CSSProperties;
  reduce?: boolean;
}

/**
 * Un nombre affiché comme un compteur mécanique : chaque chiffre est une
 * colonne 0-9 qui glisse (un ressort, en transform) jusqu'au bon chiffre.
 */
export function RollingNumber({ value, className, style, reduce = false }: RollingNumberProps) {
  const digits = String(Math.max(0, Math.round(value))).split('').map(Number);
  return (
    <span className={`relative inline-flex tabular-nums ${className ?? ''}`} style={style}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="inline-flex">
        {digits.map((d, i) => (
          <Digit key={digits.length - i} digit={d} reduce={reduce} />
        ))}
      </span>
    </span>
  );
}

/**
 * Un texte déjà formaté (« 2 380 € », « 72 % ») dont chaque chiffre roule :
 * les espaces, symboles et séparateurs restent posés. Les chiffres sont
 * repérés depuis la droite, pour qu'un nombre qui gagne un chiffre ne fasse
 * pas rouler tous les autres.
 */
export function RollingText({ text, className, style, reduce = false }: { text: string; className?: string; style?: CSSProperties; reduce?: boolean }) {
  const chars = Array.from(text);
  return (
    <span className={`relative inline-flex items-baseline ${className ?? ''}`} style={style}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex items-baseline whitespace-pre">
        {chars.map((c, i) => {
          const key = chars.length - i;
          return /\d/.test(c)
            ? <Digit key={key} digit={Number(c)} reduce={reduce} />
            : <span key={key}>{c}</span>;
        })}
      </span>
    </span>
  );
}

function Digit({ digit, reduce }: { digit: number; reduce: boolean }) {
  const spring = useSpring(digit, { stiffness: 180, damping: 22 });
  useEffect(() => {
    if (reduce) spring.jump(digit);
    else spring.set(digit);
  }, [digit, reduce, spring]);
  const y = useTransform(spring, (v) => `${-v * 10}%`);
  return (
    <span className="relative inline-block h-[1em] overflow-hidden leading-none" style={{ width: '0.62em' }}>
      <motion.span className="absolute left-0 top-0 flex flex-col leading-none" style={{ y }}>
        {Array.from({ length: 10 }, (_, n) => (
          <span key={n} className="block h-[1em] text-center">{n}</span>
        ))}
      </motion.span>
    </span>
  );
}

/** « 2 / 6 », le 2 roule quand on avance. */
export function StepCounter({ index, total, color, reduce }: { index: number; total: number; color: string; reduce?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color }}>
      <motion.span
        aria-hidden="true"
        className="block h-1.5 w-1.5 rounded-full"
        style={{ background: color, boxShadow: `0 0 10px ${color}` }}
        animate={reduce ? undefined : { scale: [1, 1.5, 1] }}
        transition={{ duration: 0.5, ease: EASE_IN_VIEW }}
        key={index}
      />
      <span>
        <RollingNumber value={index} reduce={reduce} /> <span className="opacity-60">/ {total}</span>
      </span>
    </span>
  );
}
