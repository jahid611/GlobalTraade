import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { ArrowLeft, ArrowRight, X } from '@/components/icons/ph';
import { featuresFor, type WelcomeTourProps } from '../../features';
import { bringIntoView, resolveTarget, tourSelector, useTargetBox, useViewport, type Box, type TourTarget } from '../measure';
import { globiSize, MOBILE_MAX, placeBubble, SHEET_GAP, SHEET_MAX, type Placement } from '../placement';
import MockSite from '../MockSite';
import Stage, { type StagePhase } from './Stage';
import { useLightRig } from './light';
import LightBridge from './LightBridge';
import MorphBubble, { type BubbleShape } from './MorphBubble';
import GlobiActor from './GlobiActor';
import Intro from './Intro';
import { GoldBurst, SignatureTrail } from './Outro';
import { AccentStroke, KineticTitle, StepCounter } from './KineticTitle';
import { EASE_IN_VIEW, INDIGO, SPRING_BUBBLE, poseFor, preloadPoses, readableAccent, type Point, type Pose, type Rect } from './tokens';

// La visite de bienvenue, version « lampe de Globi » (voir docs/visite-motion.md).
//
// La salle s'éteint, Globi tient la lampe : une découpe lumineuse glisse d'un
// élément à l'autre, un pont de lumière la relie à une bulle qui se transforme
// d'étape en étape. Les cibles sont trouvées par data-tour="<id>", ou par les
// refs passées dans `targets`, et suivies image par image (measure.ts). Sur la
// page d'essai, l'interface est une maquette (MockSite).

export interface DesignedTourProps extends WelcomeTourProps {
  /** Cibles réelles par id de fonctionnalité (sélecteur ou ref). Par défaut : [data-tour="<id>"]. */
  targets?: Partial<Record<string, TourTarget>>;
  /** Affiche la maquette derrière la visite (page d'essai). false sur le vrai site. */
  withMock?: boolean;
  /** Chaque étape annoncée (id de la fonctionnalité, null pour l'accueil et la fin). */
  onStepChange?: (featureId: string | null) => void;
  /**
   * Étapes dont la bulle se fait compacte sur téléphone (sans illustration ni
   * encadré « comment ») : celles où une animation montre déjà le geste et où
   * la feuille ne doit pas cacher le bloc montré.
   */
  compactSteps?: string[];
  /** Pose imposée à Globi pour l'étape en cours (le site joue une scène : signature…). */
  stepPose?: Pose | null;
  /** Change (non nul) : un éclat doré jaillit de la main de Globi (accord signé…). */
  burstKey?: string | number | null;
  /**
   * Le site joue une scène en plusieurs temps (tableau de bord, prospection) :
   * ce que la bulle dit du temps en cours, à la place de l'explication de
   * l'étape. Il change en fondu, sans rejouer l'arrivée de la bulle.
   */
  stepNote?: string | null;
  /**
   * Étapes dont la cible arrive avec une page chargée à part (la carte 3D…) :
   * on l'attend plus longtemps, la lumière et Globi restent en place, et la
   * bulle annonce discrètement le chargement (le texte donné ici).
   */
  slowTargets?: Partial<Record<string, string>>;
}

/** combien de temps on attend la cible d'une page qui se charge avant le repli centré */
const PAGE_WAIT_MS = 6000;

export default function DesignedTour({
  accountType, firstName, onFinish, targets, withMock = true, onStepChange, compactSteps, stepPose, burstKey, stepNote, slowTargets,
}: DesignedTourProps) {
  const reduce = !!useReducedMotion();
  const features = useMemo(() => featuresFor(accountType), [accountType]);
  const n = features.length;
  const [stage, setStage] = useState(-1);
  const isIntro = stage < 0;
  const isOutro = stage >= n;
  const feature = !isIntro && !isOutro ? features[stage] : null;
  const phase: StagePhase = isIntro ? 'intro' : isOutro ? 'outro' : 'step';

  useEffect(() => { preloadPoses(); }, []);

  const vp = useViewport();
  const mobile = vp.w < MOBILE_MAX;
  const g = globiSize(vp);

  const targetOf = useCallback((id: string): TourTarget => targets?.[id] ?? tourSelector(id), [targets]);
  const homeTarget = targetOf('parcours');
  const stepTarget = feature ? targetOf(feature.id) : homeTarget;
  const loadingNote = feature ? slowTargets?.[feature.id] : undefined;
  const home = useTargetBox(homeTarget, vp, 0);
  const box = useTargetBox(stepTarget, vp, mobile ? 6 : 10, loadingNote ? PAGE_WAIT_MS : undefined);
  // la page de l'étape se charge encore : tout reste en place en attendant sa cible
  const waiting = !!box.pending;

  const featureId = feature?.id ?? null;
  useEffect(() => { onStepChange?.(featureId); }, [featureId, onStepChange]);
  // dès que la cible est là (la page peut se charger), si elle est plus bas
  // dans la page, on la fait venir (sur téléphone, juste sous la feuille de la bulle)
  const sheetSpace = useRef(0);
  const bubbleRoom = useRef(0);
  useEffect(() => {
    if (withMock || !featureId) return;
    let timer = 0;
    const started = performance.now();
    const attempt = () => {
      if (resolveTarget(stepTarget)) { bringIntoView(stepTarget, !reduce, sheetSpace.current, bubbleRoom.current); return; }
      if (performance.now() - started < PAGE_WAIT_MS) timer = window.setTimeout(attempt, 120);
    };
    attempt();
    return () => window.clearTimeout(timer);
  }, [withMock, featureId, stepTarget, reduce]);

  // Globi ne s'envole vers l'étape qu'une fois sa cible mesurée : pendant le
  // chargement d'une page (three.js pour la carte), il patiente là où il est.
  const [flightKey, setFlightKey] = useState(stage);
  if (!waiting && flightKey !== stage) setFlightKey(stage);

  /* ------------------------------------------------------------- la bulle */

  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleH, setBubbleH] = useState(260);
  useEffect(() => {
    // téléphone : la feuille en haut, et Globi debout juste dessous (la cible vient sous ses pieds, pas derrière lui)
    sheetSpace.current = mobile ? Math.min(bubbleH, vp.h * SHEET_MAX) + SHEET_GAP * 3 + 8 + g * 0.8 : 0;
    // ordinateur : la bulle, Globi assis dessus, et les marges (voir placement.ts)
    bubbleRoom.current = mobile ? 0 : bubbleH + g * 0.7 + 32;
  }, [mobile, bubbleH, vp.h, g]);
  useLayoutEffect(() => {
    const el = bubbleRef.current;
    if (!el) return;
    const read = () => setBubbleH(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isIntro]);

  const homeGlobi: Point = useMemo(() => {
    const h: Box = home.found ? home : { x: 16, y: vp.h - 72, w: 56, h: 56, r: 28, found: false };
    const p = { x: h.x + h.w / 2 - g / 2, y: h.y + h.h / 2 - g * 0.62 };
    // téléphone : la mascotte est grande, on la garde entière dans l'écran
    if (vp.w < MOBILE_MAX) return { x: Math.max(4, p.x), y: Math.min(p.y, vp.h - g - 4) };
    return p;
  }, [home, vp.w, vp.h, g]);

  const place: Placement = useMemo(() => {
    if (isOutro) {
      const width = mobile ? vp.w - SHEET_GAP * 2 : Math.min(340, vp.w - 28);
      const x = mobile ? SHEET_GAP : Math.max(14, homeGlobi.x + 8);
      const y = Math.max(14, homeGlobi.y - bubbleH - 12);
      return { side: 'top', x, y, width, globi: homeGlobi };
    }
    const p = placeBubble(box, bubbleH, vp);
    if (p.side === 'top' && box.found) {
      // bulle au-dessus de la cible : Globi descend au coin bas de la bulle,
      // tout près de ce qu'il éclaire, au lieu de rester perché en haut
      const towardLeft = box.x + box.w / 2 < p.x + p.width / 2;
      const gxNew = towardLeft ? p.x - g * 0.55 : p.x + p.width - g * 0.45;
      const gyNew = p.y + bubbleH - g * 0.7;
      return { ...p, globi: { x: Math.min(Math.max(gxNew, 4), vp.w - g - 4), y: Math.min(gyNew, vp.h - g) } };
    }
    return p;
  }, [isOutro, box, bubbleH, vp, mobile, homeGlobi, g]);
  const shape: BubbleShape = place.side === 'sheet-bottom' ? 'sheet-bottom' : place.side === 'sheet-top' ? 'sheet-top' : 'card';
  const sheet = shape !== 'card';
  const compact = mobile && !!feature && !!compactSteps?.includes(feature.id);

  const bx = useSpring(place.x, SPRING_BUBBLE);
  const by = useSpring(place.y, SPRING_BUBBLE);

  /* ------------------------------------------------------------- la lumière */

  const placedOnce = useRef(false);
  const lightTarget: Rect = useMemo(() => {
    // l'ouverture : tout est éteint, la lumière dort au creux de la maison de Globi
    // (et y reste tant que la page de la première étape se charge)
    if (isIntro || (waiting && flightKey < 0)) return { x: home.x + home.w / 2, y: home.y + home.h / 2, w: 0, h: 0, r: 0 };
    if (isOutro) return { x: home.x - 8, y: home.y - 8, w: home.w + 16, h: home.h + 16, r: (home.h + 16) / 2 };
    // cible introuvable (absente pour ce membre) : la lumière s'éteint au centre, sous la bulle
    if (!box.found) return { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0, r: 0 };
    return { x: box.x, y: box.y, w: box.w, h: box.h, r: box.r };
  }, [isIntro, isOutro, home, box, waiting, flightKey]);
  const instant = reduce || !placedOnce.current;
  useEffect(() => { if (home.found || box.found) placedOnce.current = true; }, [home.found, box.found]);
  const rig = useLightRig(lightTarget, instant);

  useEffect(() => {
    if (instant) { bx.jump(place.x); by.jump(place.y); } else { bx.set(place.x); by.set(place.y); }
  }, [place.x, place.y, instant, bx, by]);

  /* ------------------------------------------------------------- Globi */

  const gx = useMotionValue(homeGlobi.x);
  const gy = useMotionValue(homeGlobi.y);
  // la lampe : sa main, à peu près au milieu de l'image
  const lampX = useTransform(gx, (v) => v + g * 0.5);
  const lampY = useTransform(gy, (v) => v + g * 0.45);

  const introSize = mobile ? Math.round(g * 1.25) : Math.round(g * 1.3);
  const size = isIntro ? introSize : g;
  const [introSpot, setIntroSpot] = useState<{ cx: number; bottom: number } | null>(null);
  const globiTo: Point = isIntro
    ? introSpot
      ? { x: introSpot.cx - size / 2, y: introSpot.bottom - size }
      : { x: vp.w / 2 - size / 2, y: vp.h * 0.22 }
    : place.globi;

  const [arrived, setArrived] = useState<number | null>(null);
  const [final, setFinal] = useState(false);
  const onLand = useCallback(() => setArrived(flightKey), [flightKey]);

  // pendant le chargement d'une page, il s'assoit et patiente
  let pose: Pose = isIntro ? 'bonjour' : (feature && stepPose) || (waiting ? 'assis' : poseFor(feature?.id));
  if (isOutro) pose = final ? 'etoile' : 'applaudit';
  const lookAt = feature ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : null;

  // un éclat doré depuis la main de Globi quand le site le demande (accord signé)
  const [burst, setBurst] = useState<{ key: string | number; at: Point } | null>(null);
  useEffect(() => {
    if (burstKey == null || reduce) { setBurst(null); return; }
    setBurst({ key: burstKey, at: { x: gx.get() + g * 0.62, y: gy.get() + g * 0.42 } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burstKey, reduce]);

  // le final : d'où part la signature
  const [outroFrom, setOutroFrom] = useState<Point | null>(null);
  useEffect(() => {
    if (isOutro) setOutroFrom({ x: gx.get() + g / 2, y: gy.get() + g / 2 });
    else { setOutroFrom(null); setFinal(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOutro]);

  /* ------------------------------------------------------------- navigation */

  const finishRoute = features[0]?.route;
  const next = useCallback(() => setStage((s) => Math.min(s + 1, n)), [n]);
  const prev = useCallback(() => setStage((s) => Math.max(s - 1, 0)), []);
  const skip = useCallback(() => onFinish(), [onFinish]);
  const finishTimer = useRef(0);
  const done = useCallback(() => {
    if (final) return;
    // Globi lève son étoile, un éclat, puis on rend la main
    setFinal(true);
    finishTimer.current = window.setTimeout(() => onFinish(finishRoute), reduce ? 0 : 750);
  }, [final, onFinish, finishRoute, reduce]);
  useEffect(() => () => window.clearTimeout(finishTimer.current), []);

  const rootRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    // à l'ouverture, le bouton n'arrive qu'après le générique
    const wait = reduce ? 0 : isIntro ? 2200 : 320;
    const t = window.setTimeout(() => primaryRef.current?.focus({ preventScroll: true }), wait);
    return () => window.clearTimeout(t);
  }, [stage, reduce, isIntro]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (isOutro) done(); else skip(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); if (isOutro) done(); else next(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); if (!isOutro && !isIntro) prev(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        const control = (e.target as HTMLElement | null)?.closest<HTMLElement>('button, a');
        if (control && rootRef.current?.contains(control)) { if (!e.repeat) control.click(); return; }
        if (isOutro) done(); else next();
        return;
      }
      if (e.key === 'Tab' && rootRef.current) {
        const items = Array.from(rootRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'));
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && (active === firstEl || !rootRef.current.contains(active))) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && (active === lastEl || !rootRef.current.contains(active))) { e.preventDefault(); firstEl.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOutro, isIntro, next, prev, skip, done]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  const accent = feature?.accent ?? INDIGO;
  const link = readableAccent(accent);

  // Le contenu de la bulle ne dépend que de l'étape : mémorisé, il n'est pas
  // recalculé quand seule la cible bouge (menu du téléphone qui glisse, fiche
  // qui arrive) et que la visite se redessine à chaque image.
  const content = useMemo(() => (
    <div aria-live="polite">
      {feature && (
        <>
          <div className="flex items-start gap-3.5">
            {!compact && !mobile && <div
              className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-white/10 sm:h-16 sm:w-16"
              style={{ background: `radial-gradient(circle at 50% 60%, ${feature.accent}45, rgba(255,255,255,0.03) 70%)` }}
            >
              <motion.img
                src={feature.art}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-contain p-1"
                initial={reduce ? false : { scale: 0.5, rotate: -14, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 14, delay: reduce ? 0 : 0.2 }}
              />
            </div>}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <StepCounter index={stage + 1} total={n} color={link} reduce={reduce} />
                  {/* la page se charge : dit à mi-voix, sans pousser la bulle (un chargement rapide ne se voit pas) */}
                  {waiting && loadingNote && (
                    <motion.span
                      role="status"
                      className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11.5px] text-white/55"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3, delay: reduce ? 0 : 0.5 }}
                    >
                      <motion.span
                        aria-hidden="true"
                        className="block h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: link }}
                        animate={reduce ? undefined : { opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <span className="truncate">{loadingNote}</span>
                    </motion.span>
                  )}
                </div>
                {sheet && <SheetSkip onClick={skip} />}
              </div>
              <KineticTitle
                id={titleId}
                text={feature.title}
                delay={0.18}
                reduce={reduce}
                className="mt-1 font-['Unbounded'] text-[16px] font-semibold leading-snug sm:text-lg"
              />
              <AccentStroke color={feature.accent} width={64} delay={0.45} reduce={reduce} className="mt-1 h-2 w-16" />
            </div>
          </div>

          <motion.p
            id={descId}
            className="mt-2.5 text-[14px] leading-snug text-white/90 sm:mt-3 sm:text-[15px] sm:leading-relaxed"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_IN_VIEW, delay: 0.38 }}
          >
            {feature.pitch}
          </motion.p>

          {!compact && <div className="relative mt-2.5 rounded-xl bg-white/[0.045] px-3 py-2 text-[12.5px] leading-snug text-white/70 sm:mt-3 sm:px-3.5 sm:py-2.5 sm:text-[13.5px] sm:leading-relaxed">
            {/* le filet d'accent se dessine de haut en bas */}
            <motion.span
              aria-hidden="true"
              className="absolute bottom-2 left-0 top-2 block w-0.5 rounded-full"
              style={{ background: feature.accent, transformOrigin: '50% 0%' }}
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.6, ease: EASE_IN_VIEW, delay: 0.55 }}
            />
            {/* le texte du temps en cours d'une scène, sinon l'explication de l'étape */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={stepNote ?? 'how'}
                className="block"
                initial={reduce ? false : { opacity: 0, y: stepNote ? 4 : 0 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.35, delay: stepNote ? 0 : 0.62 } }}
                exit={{ opacity: 0, transition: { duration: 0.14 } }}
              >
                {stepNote ?? feature.how}
              </motion.span>
            </AnimatePresence>
          </div>}

          {/* progression : l'étape en cours brille, les précédentes restent allumées */}
          <div aria-hidden="true" className="mt-3 flex gap-1 sm:mt-4">
            {features.map((f, i) => (
              <span key={f.id} className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                <motion.span
                  className="absolute inset-0 block origin-left rounded-full"
                  style={{ background: feature.accent, boxShadow: i === stage ? `0 0 10px ${feature.accent}` : 'none' }}
                  initial={false}
                  animate={{ scaleX: i <= stage ? 1 : 0, opacity: i === stage ? 1 : 0.55 }}
                  transition={{ duration: reduce ? 0 : 0.6, ease: EASE_IN_VIEW, delay: reduce || i !== stage ? 0 : 0.3 }}
                />
              </span>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mt-4 sm:gap-y-3">
            <button
              type="button"
              onClick={() => onFinish(feature.route)}
              className="inline-flex items-center gap-1.5 rounded-full text-[13.5px] font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/70"
              style={{ color: link }}
            >
              Essayer maintenant <ArrowRight className="h-3.5 w-3.5" weight="bold" />
            </button>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={prev}
                disabled={stage === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-sm sm:h-10 sm:px-3.5 text-white/80 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-35 disabled:hover:bg-transparent"
              >
                <ArrowLeft className="h-4 w-4" /> <span className="max-[359px]:sr-only">Précédent</span>
              </button>
              <button ref={primaryRef} type="button" onClick={next} className={primaryBtn} style={{ background: INDIGO }}>
                {stage === n - 1 ? 'Terminer' : 'Suivant'} <ArrowRight className="h-4 w-4" weight="bold" />
              </button>
            </div>
          </div>
        </>
      )}

      {isOutro && (
        <>
          <KineticTitle
            id={titleId}
            text="Je reste ici si vous avez une question"
            delay={0.9}
            reduce={reduce}
            className="font-['Unbounded'] text-lg font-semibold leading-snug sm:text-xl"
          />
          <motion.p
            id={descId}
            className="mt-2 text-[14.5px] leading-relaxed text-white/75"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_IN_VIEW, delay: 1.25 }}
          >
            Touchez-moi en bas à gauche, à tout moment. Bonne découverte, {firstName} !
          </motion.p>
          <div className="mt-5 flex justify-end">
            <button ref={primaryRef} type="button" onClick={done} className={primaryBtn} style={{ background: INDIGO }}>
              Commencer <ArrowRight className="h-4 w-4" weight="bold" />
            </button>
          </div>
        </>
      )}
    </div>
  ), [feature, isOutro, stage, n, features, compact, mobile, link, reduce, titleId, descId, firstName, next, prev, skip, done, onFinish, sheet, waiting, loadingNote, stepNote]);


  /* ------------------------------------------------------------- rendu */

  return (
    <div ref={rootRef} className="fixed inset-0 z-[1000] overflow-hidden text-white">
      {withMock && <MockSite firstName={firstName} />}

      <Stage
        vp={vp}
        rig={rig}
        target={lightTarget}
        lamp={box.found ? { x: lampX, y: lampY } : undefined}
        accent={accent}
        phase={phase}
        // l'onde rejoue aussi quand la cible change dans l'étape (accord → documents)
        arrivalKey={feature && arrived === stage && !waiting ? `${stage}:${String(stepTarget)}` : null}
        reduce={reduce}
      />

      {!isIntro && (
        <LightBridge
          vp={vp}
          rig={rig}
          bubble={{ x: bx, y: by, w: place.width, h: Math.min(bubbleH, shape === 'card' ? bubbleH : vp.h * SHEET_MAX) }}
          accent={accent}
          visible={!!feature}
          reduce={reduce}
        />
      )}

      {/* passer la visite (sur téléphone, dans la feuille : posé à part, il couvrait ce que la visite montre) */}
      {!isOutro && !sheet && (
        <motion.button
          type="button"
          onClick={skip}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduce ? 0 : 0.8 }}
          className={`absolute right-3 top-3 sm:right-6 sm:top-6 z-[7] inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-3.5 py-2 text-[13px] text-white/80 hover:bg-black/70 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70`}
        >
          Passer la visite <X className="h-3.5 w-3.5" />
        </motion.button>
      )}

      {isOutro && outroFrom && (
        <SignatureTrail vp={vp} from={outroFrom} to={{ x: homeGlobi.x + g / 2, y: homeGlobi.y + g / 2 }} reduce={reduce} />
      )}
      {burst && <GoldBurst key={burst.key} at={burst.at} size={180} />}
      {final && !reduce && <GoldBurst at={{ x: homeGlobi.x + g * 0.3, y: homeGlobi.y + g * 0.15 }} size={150} />}

      <GlobiActor
        to={globiTo}
        size={size}
        flightKey={flightKey}
        from={homeGlobi}
        pose={pose}
        lookAt={lookAt}
        delay={0.5}
        pirouette={isOutro}
        reduce={reduce}
        position={{ x: gx, y: gy }}
        onLand={onLand}
      />

      <AnimatePresence>
        {isIntro && (
          <Intro
            key="intro"
            ref={primaryRef}
            firstName={firstName}
            onStart={next}
            titleId={titleId}
            descId={descId}
            globiSpace={introSize + 8}
            onGlobiSpot={setIntroSpot}
            reduce={reduce}
          />
        )}
      </AnimatePresence>

      {!isIntro && (
        <MorphBubble
          ref={bubbleRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
          x={bx}
          y={by}
          width={place.width}
          accent={accent}
          shape={shape}
          maxHeight={shape === 'card' ? undefined : vp.h * SHEET_MAX}
          stepKey={stage}
          enterDelay={0.55}
          reduce={reduce}
        >
          {content}
        </MorphBubble>
      )}
    </div>
  );
}

// « Passer la visite » dans la feuille du téléphone.
function SheetSkip({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-my-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[12px] text-white/75 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/70"
    >
      Passer la visite <X className="h-3 w-3" />
    </button>
  );
}

const primaryBtn =
  'inline-flex h-9 items-center gap-2 rounded-full px-4 sm:h-10 sm:px-5 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(89,85,232,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] outline-none transition-transform hover:brightness-110 active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-white/80';
