import { motion } from 'framer-motion';
import { ANTICIPATION, EASE_FLIGHT, EASE_IN_VIEW, GOLD, INDIGO_LIGHT, MINT, flightControl, flightDuration, type Point } from './tokens';

// Le final, comme une signature.
//
// L'iris (Stage) rend le site ; Globi rentre chez lui en bas à gauche. Son vol
// laisse un trait d'or qui suit exactement son arc (même courbe, même durée,
// même départ différé), puis le trait se replie vers lui et finit en éclat
// doré à l'endroit où il se pose : sa signature.

export interface SignatureTrailProps {
  vp: { w: number; h: number };
  /** Centre de Globi au départ et à l'arrivée. */
  from: Point;
  to: Point;
  /** Même retard que le vol (s). */
  delay?: number;
  color?: string;
  reduce: boolean;
}

export function SignatureTrail({ vp, from, to, delay = 0, color = GOLD, reduce }: SignatureTrailProps) {
  if (reduce) return null;
  const c = flightControl(from, to);
  const flight = flightDuration(Math.hypot(to.x - from.x, to.y - from.y));
  const start = delay + ANTICIPATION;
  const total = flight + 0.55;
  const d = `M${from.x} ${from.y}Q${c.x} ${c.y} ${to.x} ${to.y}`;
  const t = flight / total;

  return (
    <>
      <svg aria-hidden="true" width={vp.w} height={vp.h} className="pointer-events-none absolute inset-0 z-[3] block">
        {/* la lueur, large et douce */}
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeOpacity={0.25}
          strokeWidth={14}
          strokeLinecap="round"
          initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
          animate={{ pathLength: [0, 1, 0], pathOffset: [0, 0, 1], opacity: [1, 1, 0] }}
          transition={{ duration: total, delay: start, times: [0, t, 1], ease: [EASE_FLIGHT, EASE_IN_VIEW] }}
        />
        {/* le trait net */}
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
          animate={{ pathLength: [0, 1, 0], pathOffset: [0, 0, 1], opacity: [1, 1, 0.6] }}
          transition={{ duration: total, delay: start, times: [0, t, 1], ease: [EASE_FLIGHT, EASE_IN_VIEW] }}
        />
      </svg>
      <GoldBurst at={to} delay={start + flight + 0.05} />
    </>
  );
}

/* ------------------------------------------------------------------ l'éclat */

const RAYS = 12;
const RAY_COLORS = [GOLD, '#ffffff', GOLD, INDIGO_LIGHT, GOLD, MINT];

/** Un éclat : un anneau qui s'ouvre, des rayons qui fusent, un flash au centre. */
export function GoldBurst({ at, delay = 0, size = 120 }: { at: Point; delay?: number; size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-[6]"
      style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
    >
      {/* flash */}
      <motion.span
        className="absolute block rounded-full"
        style={{ width: 28, height: 28, left: -14, top: -14, background: `radial-gradient(circle, #fff 0%, ${GOLD} 40%, transparent 70%)` }}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 1.8, 0.6], opacity: [0, 1, 0] }}
        transition={{ duration: 0.7, delay, ease: EASE_IN_VIEW }}
      />
      {/* anneau */}
      <motion.span
        className="absolute block rounded-full"
        style={{ width: size, height: size, left: -size / 2, top: -size / 2, border: `2px solid ${GOLD}` }}
        initial={{ scale: 0.1, opacity: 0 }}
        animate={{ scale: [0.1, 1], opacity: [0.9, 0] }}
        transition={{ duration: 0.8, delay, ease: EASE_IN_VIEW }}
      />
      {/* rayons */}
      {Array.from({ length: RAYS }, (_, i) => {
        const angle = (360 / RAYS) * i + (i % 2 ? 8 : 0);
        const len = i % 2 ? size * 0.32 : size * 0.48;
        return (
          <span key={i} className="absolute left-0 top-0 block" style={{ transform: `rotate(${angle}deg)` }}>
            <motion.span
              className="absolute block rounded-full"
              style={{ width: len, height: i % 2 ? 2 : 3, top: -1, left: 0, background: `linear-gradient(90deg, transparent, ${RAY_COLORS[i % RAY_COLORS.length]})`, transformOrigin: '0 50%' }}
              initial={{ x: 0, scaleX: 0, opacity: 0 }}
              animate={{ x: [6, size * 0.22, size * 0.42], scaleX: [0, 1, 0.2], opacity: [0, 1, 0] }}
              transition={{ duration: 0.75, delay: delay + (i % 3) * 0.03, ease: EASE_IN_VIEW }}
            />
          </span>
        );
      })}
    </div>
  );
}
