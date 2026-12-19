import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion';
import { beamPath, type LightRig } from './light';
import { EASE_IN_VIEW, NIGHT, type Rect } from './tokens';

// La scène : on éteint la salle et on allume l'élément montré.
//
// Un voile nuit couvre le site, troué par une découpe qui suit la cible avec
// le ressort « lumière ». Autour : une flaque de lumière à la couleur de
// l'étape, un halo, un faisceau qui part de Globi (sa lampe), une onde à
// chaque arrivée, quelques étoiles. Au final, la découpe s'ouvre en iris
// jusqu'à rendre tout le site.
//
// Performance : le voile et ses lumières sont peints dans un <canvas> à demi-
// résolution (la lumière est douce, le compositeur l'agrandit), et seulement
// quand une valeur bouge : au repos, rien n'est repeint. Un masque SVG plein
// écran, lui, était repeint en entier à chaque image. Le trait net du halo
// est un petit SVG sans masque ; la respiration du halo, les étoiles et
// l'onde d'arrivée sont des éléments HTML animés en opacity/transform.

export type StagePhase = 'intro' | 'step' | 'outro';

export interface StageProps {
  vp: { w: number; h: number };
  rig: LightRig;
  /** La cible au repos (pour l'onde d'arrivée et la respiration du halo). */
  target: Rect;
  /** La lampe de Globi : d'où part le faisceau. Sans elle, pas de faisceau. */
  lamp?: { x: MotionValue<number>; y: MotionValue<number> };
  accent: string;
  phase: StagePhase;
  /** Change à chaque arrivée sur une cible : déclenche l'onde. */
  arrivalKey?: string | number | null;
  reduce: boolean;
  /** L'iris est grand ouvert, le voile s'est levé. */
  onLifted?: () => void;
}

const STAR_COUNT = 14;

export default function Stage({ vp, rig, target, lamp, accent, phase, arrivalKey, reduce, onLifted }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  /* --------------------------------------------------------- l'iris du final */

  const irisR = useMotionValue(0);
  const irisX = useMotionValue(0);
  const irisY = useMotionValue(0);
  const [lifted, setLifted] = useState(false);
  const lifting = phase === 'outro';

  useEffect(() => {
    if (!lifting) { setLifted(false); return; }
    // l'iris part de la découpe actuelle et s'ouvre jusqu'aux coins de l'écran
    const cx = rig.x.get() + rig.w.get() / 2;
    const cy = rig.y.get() + rig.h.get() / 2;
    irisX.jump(cx); irisY.jump(cy);
    irisR.jump(Math.hypot(rig.w.get(), rig.h.get()) / 2);
    const far = Math.max(
      Math.hypot(cx, cy), Math.hypot(vp.w - cx, cy), Math.hypot(cx, vp.h - cy), Math.hypot(vp.w - cx, vp.h - cy),
    );
    const controls = animate(irisR, far + 40, {
      duration: reduce ? 0 : 1.1,
      ease: [0.65, 0, 0.35, 1],
      onComplete: () => { setLifted(true); onLifted?.(); },
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifting]);

  /* --------------------------------------------------------- fondus des lumières */

  const showBeam = !!lamp && phase === 'step';
  const poolO = useMotionValue(phase === 'intro' ? 0 : 1);
  const beamO = useMotionValue(0);
  const glowO = useMotionValue(0);
  useEffect(() => {
    const c = animate(poolO, phase === 'intro' ? 0 : 1, { duration: reduce ? 0.1 : 0.6 });
    return () => c.stop();
  }, [phase, reduce, poolO]);
  useEffect(() => {
    const c = animate(beamO, showBeam ? 1 : 0, { duration: reduce ? 0.1 : 0.5, delay: showBeam && !reduce ? 0.35 : 0 });
    return () => c.stop();
  }, [showBeam, reduce, beamO]);
  useEffect(() => {
    const c = animate(glowO, phase === 'step' ? 1 : 0, { duration: 0.3 });
    return () => c.stop();
  }, [phase, glowO]);

  /* --------------------------------------------------------- la peinture */

  const fallback = useMotionValue(-1);
  const lampX = lamp?.x ?? fallback;
  const lampY = lamp?.y ?? fallback;

  // tout ce que la peinture lit, à jour à chaque rendu
  const cfg = useRef({ vp, accent, lifting });
  cfg.current = { vp, accent, lifting };

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = 0;
      const cv = canvasRef.current;
      const ctx = cv?.getContext('2d');
      if (!cv || !ctx) return;
      const { vp: { w, h }, accent: a, lifting: iris } = cfg.current;
      // demi-résolution sur écran simple, résolution CSS sur écran dense
      const s = Math.min(1, 0.5 * (window.devicePixelRatio || 1));
      const cw = Math.max(1, Math.round(w * s));
      const ch = Math.max(1, Math.round(h * s));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);

      // la salle éteinte, plus sombre sur les bords
      ctx.fillStyle = `rgba(${NIGHT},0.8)`;
      ctx.fillRect(0, 0, w, h);
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.hypot(w, h) * 0.6);
      vg.addColorStop(0.55, `rgba(${NIGHT},0)`);
      vg.addColorStop(1, `rgba(${NIGHT},0.55)`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      const x = rig.x.get();
      const y = rig.y.get();
      const rw = rig.w.get();
      const rh = rig.h.get();
      const rr = rig.r.get();
      const cx = x + rw / 2;
      const cy = y + rh / 2;

      // la lumière qui déborde autour de la cible
      const po = poolO.get();
      if (po > 0.01 && rw > 1) {
        const rx = rw / 2 + 120;
        const ry = rh / 2 + 90;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        pg.addColorStop(0, rgba(a, 0.34 * po));
        pg.addColorStop(0.55, rgba(a, 0.1 * po));
        pg.addColorStop(1, rgba(a, 0));
        ctx.fillStyle = pg;
        ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        ctx.restore();
      }

      // le faisceau de la lampe de Globi
      const bo = beamO.get();
      const sx = lampX.get();
      const sy = lampY.get();
      if (bo > 0.01 && sx >= 0 && rw > 1) {
        const bg = ctx.createLinearGradient(sx, sy, cx, cy);
        bg.addColorStop(0, `rgba(255,255,255,${0.28 * bo})`);
        bg.addColorStop(0.35, rgba(a, 0.22 * bo));
        bg.addColorStop(1, rgba(a, 0.05 * bo));
        ctx.fillStyle = bg;
        ctx.fill(new Path2D(beamPath({ x: sx, y: sy }, { x, y, w: rw, h: rh, r: 0 })));
      }

      // la lueur large du halo
      const go = glowO.get();
      if (go > 0.01 && rw > 1) {
        ctx.lineWidth = 16;
        ctx.strokeStyle = rgba(a, 0.22 * go);
        roundRect(ctx, x - 3, y - 3, rw + 6, rh + 6, rr + 3);
        ctx.stroke();
      }

      // la découpe (ou l'iris) : on efface tout ce qui est dedans
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      if (iris) {
        ctx.beginPath();
        ctx.arc(irisX.get(), irisY.get(), Math.max(0, irisR.get()), 0, Math.PI * 2);
        ctx.fill();
      } else if (rw > 0.5 && rh > 0.5) {
        roundRect(ctx, x, y, rw, rh, rr);
        ctx.fill();
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const values = [rig.x, rig.y, rig.w, rig.h, rig.r, lampX, lampY, poolO, beamO, glowO, irisR, irisX, irisY];
    const offs = values.map((v) => v.on('change', schedule));
    schedule();
    return () => { offs.forEach((off) => off()); cancelAnimationFrame(frame); };
  }, [rig, lampX, lampY, poolO, beamO, glowO, irisR, irisX, irisY, vp, accent, lifting]);

  /* --------------------------------------------------------- le trait net du halo */

  const haloX = useTransform(rig.x, (v) => v - 3);
  const haloY = useTransform(rig.y, (v) => v - 3);
  const haloW = useTransform(rig.w, (v) => Math.max(0, v + 6));
  const haloH = useTransform(rig.h, (v) => Math.max(0, v + 6));
  const haloR = useTransform(rig.r, (v) => v + 3);

  /* --------------------------------------------------------- les étoiles */

  const stars = useMemo(() => {
    // tirage stable (pas de saut au redimensionnement) : positions en %
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: STAR_COUNT }, (_, i) => ({
      i,
      left: rnd() * 100,
      top: rnd() * 100,
      size: 1 + rnd() * 1.8,
      delay: rnd() * 3,
      duration: 2.4 + rnd() * 2.6,
    }));
  }, []);

  const veilOn = !lifted;
  const arrived = phase === 'step' && arrivalKey != null && target.w > 1;

  return (
    <motion.div
      aria-hidden="true"
      className="absolute inset-0 z-[1]"
      style={{ pointerEvents: veilOn ? 'auto' : 'none' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: veilOn ? 1 : 0 }}
      transition={{ duration: reduce ? 0.15 : lifted ? 0.5 : 0.9, ease: EASE_IN_VIEW }}
    >
      <style>{TWINKLE_CSS}</style>
      <canvas ref={canvasRef} className="absolute left-0 top-0 block" style={{ width: vp.w, height: vp.h }} />

      <svg width={vp.w} height={vp.h} className="pointer-events-none absolute inset-0 block">
        <motion.rect
          x={haloX} y={haloY} width={haloW} height={haloH} rx={haloR}
          fill="none" stroke={accent} strokeWidth={1.5}
          style={{ opacity: glowO, transition: 'stroke 0.6s ease' }}
        />
      </svg>

      {/* la respiration du halo : une lueur posée sur la cible, seule son opacité bouge */}
      {!reduce && arrived && (
        <span
          key={`pulse-${String(arrivalKey)}`}
          className="tour-halo-pulse pointer-events-none absolute left-0 top-0 block"
          style={{
            transform: `translate(${target.x - 3}px, ${target.y - 3}px)`,
            width: target.w + 6,
            height: target.h + 6,
            borderRadius: target.r + 3,
            boxShadow: `0 0 26px 6px ${accent}55`,
          }}
        />
      )}

      {/* quelques étoiles dans la nuit */}
      {!reduce && stars.map((s) => (
        <span
          key={s.i}
          className="tour-twinkle absolute block rounded-full bg-white"
          style={{
            left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size,
            boxShadow: '0 0 6px rgba(255,255,255,0.8)',
            animationDuration: `${s.duration}s`, animationDelay: `${s.delay}s`,
          }}
        />
      ))}

      {/* l'onde d'arrivée */}
      {!reduce && arrived && <ArrivalRipple key={String(arrivalKey)} rect={target} accent={accent} />}
    </motion.div>
  );
}

// opacity seulement : le compositeur s'en charge, sans repeindre
const TWINKLE_CSS = `
@keyframes tour-twinkle { 0%, 100% { opacity: 0 } 25% { opacity: .75 } 50% { opacity: .15 } 75% { opacity: .6 } }
.tour-twinkle { opacity: 0; will-change: opacity; animation: tour-twinkle 3s ease-in-out infinite; }
@keyframes tour-halo-pulse { 0%, 100% { opacity: .35 } 50% { opacity: 1 } }
.tour-halo-pulse { opacity: 0; will-change: opacity; animation: tour-halo-pulse 2.6s ease-in-out .9s infinite; }
`;

/** Deux anneaux qui s'élargissent depuis la cible et s'éteignent. */
function ArrivalRipple({ rect, accent }: { rect: Rect; accent: string }) {
  return (
    <div
      className="pointer-events-none absolute left-0 top-0"
      style={{ transform: `translate(${rect.x}px, ${rect.y}px)`, width: rect.w, height: rect.h }}
    >
      {[0, 1].map((k) => (
        <motion.span
          key={k}
          className="absolute inset-0 block"
          style={{ borderRadius: rect.r, border: `${k ? 1 : 2}px solid ${accent}`, boxShadow: k ? 'none' : `0 0 24px ${accent}66` }}
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: [0, 0.9, 0], scale: [1, 1.06 + k * 0.1, 1.18 + k * 0.16] }}
          transition={{ duration: 1.1, delay: 0.55 + k * 0.14, ease: EASE_IN_VIEW, times: [0, 0.15, 1] }}
        />
      ))}
    </div>
  );
}

/** « #5955e8 » + alpha → « rgba(89,85,232,a) ». */
function rgba(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, alpha))})`;
}

/** Rectangle arrondi (sans dépendre de ctx.roundRect, absent des vieux Safari). */
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}
