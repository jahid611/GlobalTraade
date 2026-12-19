import { useEffect, useMemo } from 'react';
import { useSpring, type MotionValue } from 'framer-motion';
import { SPRING_LIGHT, type Point, type Rect } from './tokens';

// La mécanique de la lumière, partagée par Stage et LightBridge : les
// ressorts de la découpe et la géométrie du faisceau et
// du pont lumineux (fonctions pures, testables).

export interface LightRig {
  x: MotionValue<number>;
  y: MotionValue<number>;
  w: MotionValue<number>;
  h: MotionValue<number>;
  r: MotionValue<number>;
}

/**
 * Les ressorts de la découpe. `target` change : la lumière glisse ;
 * `instant` (premier placement, mouvement réduit) : elle saute.
 */
export function useLightRig(target: Rect, instant: boolean): LightRig {
  const x = useSpring(target.x, SPRING_LIGHT);
  const y = useSpring(target.y, SPRING_LIGHT);
  const w = useSpring(target.w, SPRING_LIGHT);
  const h = useSpring(target.h, SPRING_LIGHT);
  const r = useSpring(target.r, SPRING_LIGHT);
  useEffect(() => {
    const set = (mv: MotionValue<number>, v: number) => (instant ? mv.jump(v) : mv.set(v));
    set(x, target.x); set(y, target.y); set(w, target.w); set(h, target.h); set(r, target.r);
  }, [target.x, target.y, target.w, target.h, target.r, instant, x, y, w, h, r]);
  return useMemo(() => ({ x, y, w, h, r }), [x, y, w, h, r]);
}

/* ------------------------------------------------------------------ faisceau */

/**
 * Le cône de lumière : de la lampe aux deux coins de la cible qui en
 * dessinent la silhouette. Vide si la lampe est dans la cible.
 */
export function beamPath(s: Point, r: Rect): string {
  if (s.x < 0 || (s.x >= r.x && s.x <= r.x + r.w && s.y >= r.y && s.y <= r.y + r.h)) return 'M0 0Z';
  const corners: Point[] = [
    { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h },
  ];
  const base = Math.atan2(r.y + r.h / 2 - s.y, r.x + r.w / 2 - s.x);
  let lo = corners[0];
  let hi = corners[0];
  let min = Infinity;
  let max = -Infinity;
  for (const c of corners) {
    let a = Math.atan2(c.y - s.y, c.x - s.x) - base;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    if (a < min) { min = a; lo = c; }
    if (a > max) { max = a; hi = c; }
  }
  // la source n'est pas un point : un petit diamètre, comme une lampe
  const nx = -Math.sin(base) * 5;
  const ny = Math.cos(base) * 5;
  return `M${s.x - nx} ${s.y - ny}L${lo.x} ${lo.y}L${hi.x} ${hi.y}L${s.x + nx} ${s.y + ny}Z`;
}

/* ------------------------------------------------------------------ géométrie */

export type Geo = { d: string; a: Point; b: Point; len: number };

type Box = { x: number; y: number; w: number; h: number };

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Le point de `box` le plus proche de `p`. */
function nearest(box: Box, p: Point): Point {
  return { x: clamp(p.x, box.x, box.x + box.w), y: clamp(p.y, box.y, box.y + box.h) };
}

/**
 * La langue de lumière entre la découpe `a` et la bulle `b`. Ses deux bouts
 * s'évasent sur le bord de chaque forme, son milieu se pince d'autant plus
 * qu'elle est longue (une goutte qui s'étire).
 */
export function bridge(a: Box, b: Box): Geo {
  const ca = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const cb = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const pa = nearest(a, cb);
  const pb = nearest(b, ca);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { d: 'M0 0Z', a: pa, b: pb, len: 0 };
  const nx = -dy / len;
  const ny = dx / len;
  const wa = Math.min(46, Math.max(14, Math.min(a.w, a.h) * 0.5));
  const wb = Math.min(64, b.w * 0.25);
  const neck = Math.max(3, Math.min(wa, wb) * (0.55 - Math.min(0.4, len / 600)));
  const m = { x: pa.x + dx / 2, y: pa.y + dy / 2 };
  const p = (o: Point, k: number) => `${o.x + nx * k} ${o.y + ny * k}`;
  // côté +n : A → milieu pincé → B ; retour côté -n
  const d =
    `M${p(pa, wa / 2)}` +
    `Q${p(m, neck / 2)} ${p(pb, wb / 2)}` +
    `L${p(pb, -wb / 2)}` +
    `Q${p(m, -neck / 2)} ${p(pa, -wa / 2)}Z`;
  return { d, a: pa, b: pb, len };
}
