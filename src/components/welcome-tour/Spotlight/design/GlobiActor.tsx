import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, type AnimationPlaybackControls, type MotionValue } from 'framer-motion';
import { ANTICIPATION, EASE_FLIGHT, GOLD, POSES, SPRING_ACTOR, flightControl, flightDuration, type Point, type Pose } from './tokens';

// Globi, le personnage.
//
// Il ne glisse pas : il vole. Avant de partir, il se tasse (anticipation) ;
// en vol il prend la pose « vol », se penche dans le sens du mouvement, et
// laisse une traînée d'étoiles ; à l'arrivée, il s'écrase un peu puis
// rebondit, et prend la pose de l'étape, tourné vers l'élément montré.
//
// Tout se fait en transform/opacity. La traînée réutilise 14 étincelles,
// animées par l'API Web Animations (aucun rendu React pendant le vol).

/** Le côté vers lequel chaque image regarde d'origine (null : de face). */
const FACING: Record<Pose, 'left' | 'right' | null> = {
  bonjour: 'left',
  vol: 'right',
  pointe: 'right',
  loupe: 'left',
  signe: 'right',
  applaudit: null,
  assis: null,
  etoile: 'left',
  calcul: null,
  connexion: null,
  guide: 'right',
};

export interface GlobiActorProps {
  /** Coin haut gauche de l'image, à l'arrivée. */
  to: Point;
  /** Taille de l'image (carrée). */
  size: number;
  /** Change à chaque nouvelle destination : Globi s'envole. Sinon il suit `to` sans voler. */
  flightKey: string | number;
  /** Point de départ du tout premier vol (par défaut : `to`, il apparaît sur place). */
  from?: Point;
  /** Pose au repos. */
  pose: Pose;
  /** Ce qu'il regarde (centre de la cible) : il se tourne vers ce point. */
  lookAt?: Point | null;
  /** Retard du tout premier vol, en secondes. */
  delay?: number;
  /** Pirouette pendant le vol (le final). */
  pirouette?: boolean;
  reduce: boolean;
  /** Position animée exposée au parent (faisceau, pont, traînée de signature). */
  position?: { x: MotionValue<number>; y: MotionValue<number> };
  onTakeOff?: () => void;
  onLand?: (at: Point) => void;
  className?: string;
}

export default function GlobiActor({
  to, size, flightKey, from, pose, lookAt, delay = 0, pirouette = false, reduce, position, onTakeOff, onLand, className,
}: GlobiActorProps) {
  const ownX = useMotionValue(from?.x ?? to.x);
  const ownY = useMotionValue(from?.y ?? to.y);
  const x = position?.x ?? ownX;
  const y = position?.y ?? ownY;

  const tilt = useSpring(0, { stiffness: 200, damping: 18 });
  const spin = useMotionValue(0);
  const rotate = useTransform([tilt, spin], ([a, b]: number[]) => a + b);
  const sx = useMotionValue(1);
  const sy = useMotionValue(1);

  const [flying, setFlying] = useState(false);
  const [dir, setDir] = useState<1 | -1>(1);
  const flight = useRef<AnimationPlaybackControls | null>(null);
  const squash = useRef<AnimationPlaybackControls[]>([]);
  const dest = useRef(to);
  const lastKey = useRef<string | number | null>(null);
  const cb = useRef({ onTakeOff, onLand });
  useEffect(() => { cb.current = { onTakeOff, onLand }; }, [onTakeOff, onLand]);

  useEffect(() => {
    dest.current = to;
    const first = lastKey.current === null;
    const changed = lastKey.current !== flightKey;
    lastKey.current = flightKey;

    if (!changed) {
      // redimensionnement, bulle qui grandit : en vol il corrige, posé il suit
      if (!flight.current) { x.jump(to.x); y.jump(to.y); }
      return;
    }
    flight.current?.stop();
    squash.current.forEach((c) => c.stop());

    const start = first ? (from ?? to) : { x: x.get(), y: y.get() };
    x.jump(start.x); y.jump(start.y);
    const dx = to.x - start.x;
    const dy = to.y - start.y;
    const dist = Math.hypot(dx, dy);

    if (reduce || dist < 2) {
      x.jump(to.x); y.jump(to.y); tilt.jump(0); spin.jump(0);
      flight.current = null;
      setFlying(false);
      cb.current.onLand?.(to);
      return;
    }

    // arc au-dessus du segment
    const c = flightControl(start, to);
    const duration = flightDuration(dist);
    const anticipation = ANTICIPATION;
    const lead = (first ? delay : 0) + anticipation;
    setDir(dx >= 0 ? 1 : -1);

    // anticipation : il se tasse, puis s'étire en décollant
    squash.current = [
      animate(sx, [1, 1.1, 0.92, 1], { duration: anticipation + 0.32, delay: first ? delay : 0, times: [0, 0.3, 0.6, 1] }),
      animate(sy, [1, 0.86, 1.1, 1], { duration: anticipation + 0.32, delay: first ? delay : 0, times: [0, 0.3, 0.6, 1] }),
    ];

    const takeOff = window.setTimeout(() => { setFlying(true); cb.current.onTakeOff?.(); }, lead * 1000);

    flight.current = animate(0, 1, {
      duration,
      delay: lead,
      ease: EASE_FLIGHT,
      onUpdate: (t) => {
        const u = 1 - t;
        const end = dest.current;
        x.set(u * u * start.x + 2 * u * t * c.x + t * t * end.x);
        y.set(u * u * start.y + 2 * u * t * c.y + t * t * end.y);
        tilt.set(Math.sign(dx || 1) * 16 * Math.sin(Math.PI * t));
        if (pirouette) spin.set(360 * t * t);
      },
      onComplete: () => {
        flight.current = null;
        tilt.set(0);
        spin.jump(0);
        setFlying(false);
        // atterrissage : écrasé, puis rebond
        squash.current = [
          animate(sx, [1.14, 0.96, 1], { duration: 0.42, ease: 'easeOut' }),
          animate(sy, [0.84, 1.06, 1], { duration: 0.42, ease: 'easeOut' }),
        ];
        cb.current.onLand?.(dest.current);
      },
    });
    return () => window.clearTimeout(takeOff);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightKey, to.x, to.y, reduce]);

  useEffect(() => () => { flight.current?.stop(); squash.current.forEach((c) => c.stop()); }, []);

  // il regarde la cible : on retourne l'image si elle regarde de l'autre côté
  const shown: Pose = flying ? 'vol' : pose;
  const native = FACING[shown];
  let flip = 1;
  if (flying) flip = native === 'right' ? dir : -dir;
  else if (native && lookAt) {
    const cx = to.x + size / 2;
    const wantRight = lookAt.x > cx;
    flip = (native === 'right') === wantRight ? 1 : -1;
  }

  return (
    <>
      {!reduce && <StarTrail x={x} y={y} size={size} active={flying} />}
      <motion.div
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 z-[4] ${className ?? ''}`}
        // chaque couche qui bouge a son calque : le compositeur la déplace sans la repeindre
        style={{ x, y, rotate, width: size, height: size, transformOrigin: '50% 60%', willChange: 'transform' }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.3 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduce ? { duration: 0.2 } : { scale: { ...SPRING_ACTOR, delay }, opacity: { duration: 0.2, delay } }}
      >
        {/* écrasement / étirement, ancré aux pieds */}
        <motion.div className="relative h-full w-full" style={{ scaleX: sx, scaleY: sy, transformOrigin: '50% 92%' }}>
          {/* flottement au repos */}
          <motion.div
            className="relative h-full w-full will-change-transform"
            animate={reduce || flying ? { y: 0 } : { y: [0, -6, 0] }}
            transition={reduce || flying ? { duration: 0.2 } : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            {/* ombre portée douce (un dégradé, pas de filtre) */}
            <div
              className="absolute bottom-[2%] left-1/2 h-[8%] w-[46%] -translate-x-1/2 rounded-[50%]"
              style={{ background: 'radial-gradient(closest-side, rgba(0,0,0,0.45), transparent)', opacity: flying ? 0 : 1, transition: 'opacity 0.2s' }}
            />
            <AnimatePresence initial={false}>
              <motion.img
                key={shown}
                src={POSES[shown]}
                alt=""
                draggable={false}
                decoding="async"
                className="absolute inset-0 h-full w-full select-none object-contain"
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.82, rotate: -10 * flip }}
                animate={{ opacity: 1, scale: 1, rotate: 0, scaleX: flip }}
                exit={{ opacity: 0, scale: reduce ? 1 : 0.9, transition: { duration: 0.12 } }}
                transition={reduce ? { duration: 0.15 } : { ...SPRING_ACTOR, opacity: { duration: 0.14 } }}
              />
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </motion.div>
    </>
  );
}

/* ------------------------------------------------------------------ traînée d'étoiles */

const SPARKS = 14;
const SPARK_COLORS = ['#ffffff', GOLD, '#a5a2ff', '#ffffff', '#34d399'];

/**
 * Des étincelles semées derrière Globi pendant le vol. Un pool fixe de
 * spans, recyclés ; chaque étincelle est lancée avec element.animate().
 */
function StarTrail({ x, y, size, active }: { x: MotionValue<number>; y: MotionValue<number>; size: number; active: boolean }) {
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const next = useRef(0);
  const last = useRef({ t: 0, x: 0, y: 0 });

  useMotionValueEvent(x, 'change', () => {
    if (!active) return;
    const now = performance.now();
    const px = x.get();
    const py = y.get();
    const moved = Math.hypot(px - last.current.x, py - last.current.y);
    if (now - last.current.t < 34 || moved < 6) return;
    last.current = { t: now, x: px, y: py };
    const el = refs.current[next.current % SPARKS];
    next.current += 1;
    if (!el || typeof el.animate !== 'function') return;
    // depuis le réacteur (dos de Globi), un peu au hasard
    const sx = px + size * (0.38 + Math.random() * 0.24);
    const sy = py + size * (0.5 + Math.random() * 0.2);
    const drift = (Math.random() - 0.5) * 26;
    el.animate(
      [
        { transform: `translate(${sx}px, ${sy}px) scale(1) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${sx + drift}px, ${sy + 18 + Math.random() * 16}px) scale(0.15) rotate(90deg)`, opacity: 0 },
      ],
      { duration: 620 + Math.random() * 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );
  });

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3] overflow-hidden">
      {Array.from({ length: SPARKS }, (_, i) => {
        const color = SPARK_COLORS[i % SPARK_COLORS.length];
        const s = 5 + (i % 3) * 2;
        return (
          <span
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            className="absolute left-0 top-0 block"
            style={{
              width: s,
              height: s,
              marginLeft: -s / 2,
              marginTop: -s / 2,
              opacity: 0,
              background: color,
              // une étoile à quatre branches
              clipPath: 'polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)',
              boxShadow: `0 0 8px ${color}`,
            }}
          />
        );
      })}
    </div>
  );
}
