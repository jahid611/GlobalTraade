import { GOLD, INDIGO, INDIGO_LIGHT, MINT } from '../../features';

// Le vocabulaire de mouvement de la visite (voir docs/visite-motion.md) :
// trois ressorts, trois courbes, et les poses de Globi. Toutes les pièces du
// dossier design/ s'en servent, pour que la lumière, la bulle et le personnage
// bougent comme une seule chose.

export { GOLD, INDIGO, INDIGO_LIGHT, MINT };

/** La lumière : découpe, halo, faisceau. Glisse longue et souple. */
export const SPRING_LIGHT = { stiffness: 120, damping: 22, mass: 1, restDelta: 0.01 };
/** La bulle : position et taille. */
export const SPRING_BUBBLE = { stiffness: 260, damping: 30, restDelta: 0.01 };
/** Le personnage : écrasement à l'atterrissage, pop des poses. */
export const SPRING_ACTOR = { type: 'spring' as const, stiffness: 420, damping: 14 };

type Bezier = [number, number, number, number];

/** Ce qui arrive (expo out). */
export const EASE_IN_VIEW: Bezier = [0.16, 1, 0.3, 1];
/** Ce qui part (expo in), toujours plus court. */
export const EASE_OUT_VIEW: Bezier = [0.7, 0, 0.84, 0];
/** Le vol de Globi : départ lent, arrivée posée. */
export const EASE_FLIGHT: Bezier = [0.45, 0, 0.2, 1];

/** Fond de la bulle et des cartes : AA garanti pour le blanc à 70 %. */
export const SURFACE = '#14131f';
/** Le voile : la salle éteinte. */
export const NIGHT = '4,4,12';

/** Couleur lisible d'un accent pour du petit texte sur fond sombre (AA). */
export const readableAccent = (accent: string) => (accent === INDIGO ? INDIGO_LIGHT : accent);

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number; r: number };

/* ------------------------------------------------------------------ poses */

export type Pose =
  | 'bonjour'
  | 'vol'
  | 'pointe'
  | 'loupe'
  | 'signe'
  | 'applaudit'
  | 'assis'
  | 'etoile'
  | 'calcul'
  | 'connexion'
  | 'guide';

export const POSES: Record<Pose, string> = {
  bonjour: '/mascot/globi-bonjour.png',
  vol: '/tour/globi-vol.webp',
  pointe: '/tour/globi-pointe.webp',
  loupe: '/tour/globi-loupe.webp',
  signe: '/tour/globi-signe.webp',
  applaudit: '/tour/globi-applaudit.webp',
  assis: '/tour/globi-assis.webp',
  etoile: '/tour/globi-etoile.webp',
  calcul: '/parcours/globi-calcul.webp',
  connexion: '/mascot/globi-connexion.png',
  guide: '/mascot/globi-guide.png',
};

/** La pose dédiée à chaque fonctionnalité de features.ts. */
export const FEATURE_POSE: Record<string, Pose> = {
  annonce: 'pointe',
  marketplace: 'pointe',
  carte: 'pointe',
  suggestions: 'assis',
  confidentialite: 'pointe',
  financement: 'loupe',
  messagerie: 'connexion',
  radar: 'loupe',
  projets: 'etoile',
  parcours: 'bonjour',
};

export const poseFor = (featureId: string | null | undefined): Pose =>
  (featureId && FEATURE_POSE[featureId]) || 'guide';

/** Les poses de la visite, à précharger dès l'ouverture (pas de trou au premier vol). */
export function preloadPoses() {
  if (typeof window === 'undefined') return;
  for (const src of Object.values(POSES)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  }
}

/* ------------------------------------------------------------------ le vol */

/** Le temps que Globi se tasse avant de décoller (s). */
export const ANTICIPATION = 0.14;

/** Durée d'un vol selon la distance (s). */
export const flightDuration = (dist: number) => Math.min(1.15, Math.max(0.65, dist / 850));

/** Le point de contrôle de l'arc de vol : toujours au-dessus du segment. */
export function flightControl(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  let px = -dy / dist;
  let py = dx / dist;
  if (py > 0) { px = -px; py = -py; }
  const bend = Math.min(220, dist * 0.38);
  return { x: (from.x + to.x) / 2 + px * bend, y: (from.y + to.y) / 2 + py * bend };
}
