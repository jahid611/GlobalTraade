import { useEffect, useId } from 'react';
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion';
import { bridge, type Geo, type LightRig } from './light';

// Le pont lumineux : la découpe et la bulle sont une seule forme.
//
// Une langue de lumière relie le bord de la découpe au bord de la bulle,
// large aux deux bouts et pincée au milieu, comme une goutte qui s'étire.
// Comme la découpe et la bulle glissent chacune avec son ressort, le pont
// s'étire et se rétracte tout seul pendant les transitions : l'effet « goo »
// vient de la géométrie, pas d'un filtre (aucun flou, aucun feMorphology).
// Une perle de lumière parcourt le pont, de la cible vers la bulle.

export interface LightBridgeProps {
  vp: { w: number; h: number };
  rig: LightRig;
  bubble: { x: MotionValue<number>; y: MotionValue<number>; w: number; h: number };
  accent: string;
  visible: boolean;
  reduce: boolean;
}

/** Au-delà, la bulle est trop loin de la cible : le pont s'efface. */
const MAX_REACH = 280;

export default function LightBridge({ vp, rig, bubble, accent, visible, reduce }: LightBridgeProps) {
  const gid = `bridge-${useId().replace(/:/g, '')}`;
  const bw = bubble.w;
  const bh = bubble.h;

  const geo = useTransform(
    [rig.x, rig.y, rig.w, rig.h, bubble.x, bubble.y],
    ([x, y, w, h, bx, by]: number[]): Geo => bridge({ x, y, w, h }, { x: bx, y: by, w: bw, h: bh }),
  );
  const d = useTransform(geo, (g) => g.d);
  const opacity = useTransform(geo, (g) => (g.len < 6 ? 0 : Math.max(0, Math.min(1, (MAX_REACH - g.len) / 80))));
  const ax = useTransform(geo, (g) => g.a.x);
  const ay = useTransform(geo, (g) => g.a.y);
  const bx = useTransform(geo, (g) => g.b.x);
  const by = useTransform(geo, (g) => g.b.y);

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[2]"
      initial={false}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={{ duration: reduce ? 0.1 : visible ? 0.5 : 0.18, delay: visible && !reduce ? 0.45 : 0 }}
    >
      <motion.div className="absolute inset-0" style={{ opacity }}>
        <svg width={vp.w} height={vp.h} className="absolute inset-0 block">
          <defs>
            <motion.linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={ax} y1={ay} x2={bx} y2={by}>
              <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
              <stop offset="50%" stopColor={accent} stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.22" />
            </motion.linearGradient>
          </defs>
          <motion.path d={d} fill={`url(#${gid})`} />
        </svg>
        {!reduce && visible && <Pearl ax={ax} ay={ay} bx={bx} by={by} accent={accent} />}
      </motion.div>
    </motion.div>
  );
}

/**
 * Une perle de lumière qui voyage de la cible à la bulle, en boucle : un
 * élément HTML déplacé en transform (rien n'est repeint pendant la boucle).
 */
function Pearl({ ax, ay, bx, by, accent }: { ax: MotionValue<number>; ay: MotionValue<number>; bx: MotionValue<number>; by: MotionValue<number>; accent: string }) {
  const t = useMotionValue(0);
  useEffect(() => {
    const controls = animate(t, [0, 1], { duration: 1.6, ease: 'easeInOut', repeat: Infinity, repeatDelay: 0.5 });
    return () => controls.stop();
  }, [t]);
  const x = useTransform([ax, bx, t], ([a, b, k]: number[]) => a + (b - a) * k);
  const y = useTransform([ay, by, t], ([a, b, k]: number[]) => a + (b - a) * k);
  // elle s'allume en partant et s'éteint en arrivant dans la bulle
  const o = useTransform(t, [0, 0.15, 0.8, 1], [0, 1, 1, 0]);
  return (
    <motion.span
      className="absolute left-0 top-0 -ml-[3px] -mt-[3px] block h-1.5 w-1.5 rounded-full bg-white will-change-transform"
      style={{ x, y, opacity: o, boxShadow: `0 0 0 3px ${accent}8c, 0 0 10px ${accent}` }}
    />
  );
}
