import type { Box, Viewport } from './measure';

// Où poser la bulle et Globi autour de la découpe.
//
// Ordinateur : la bulle va là où il y a la place (dessous, dessus, à droite,
// à gauche, sinon au centre), puis on la garde dans l'écran. Globi s'assoit
// sur le bord haut de la bulle, du côté de la cible.
// Téléphone : la bulle devient une feuille collée en bas de l'écran ; si la
// cible est cachée dessous, la feuille passe en haut. Globi se pose sur le bord
// de la feuille tourné vers la cible.

export type Side = 'bottom' | 'top' | 'right' | 'left' | 'center' | 'sheet-bottom' | 'sheet-top';

export interface Placement {
  side: Side;
  /** coin haut gauche de la bulle */
  x: number;
  y: number;
  /** largeur imposée à la bulle */
  width: number;
  /** où se pose Globi (coin haut gauche de son image) */
  globi: { x: number; y: number };
}

export const MOBILE_MAX = 640;
const GAP = 18;
const MARGIN = 14;
/** Téléphone : marge entre la carte flottante et les bords de l'écran. */
export const SHEET_GAP = 10;
/** Téléphone : hauteur max de la carte, en part de l'écran (le contenu défile au-delà). */
export const SHEET_MAX = 0.52;
/** Ordinateur : largeur minimale d'une bulle posée à côté d'une grande cible (le globe de la carte). */
const SIDE_MIN = 290;
/** Téléphone : part de Globi qui dépasse au-dessus de la carte (le reste est derrière elle). */
const PEEK = 0.64;

// Sur téléphone, Globi est une mascotte, pas une icône : environ un tiers de
// la largeur de l'écran.
export const globiSize = (vp: Viewport) => (vp.w < MOBILE_MAX ? Math.round(Math.min(140, vp.w * 0.32)) : 112);

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));

export function placeBubble(target: Box, bubbleH: number, vp: Viewport): Placement {
  const g = globiSize(vp);
  const cx = target.x + target.w / 2;

  if (vp.w < MOBILE_MAX) {
    // une carte flottante, détachée des bords ; Globi toujours au même endroit
    // (à droite) pour que l'œil ne le cherche pas d'une étape à l'autre
    const width = vp.w - SHEET_GAP * 2;
    const sheetH = Math.min(bubbleH, vp.h * SHEET_MAX);
    const gx = vp.w - SHEET_GAP - g - 4;
    // la place que la carte du bas laisse au-dessus d'elle (Globi compris)
    const freeAbove = vp.h - SHEET_GAP - sheetH - g * PEEK;
    const bottomSheet = !target.found || target.y + target.h <= freeAbove;
    if (bottomSheet) {
      // Globi passe la tête au-dessus de la carte : le bas de son corps est derrière elle
      const y = vp.h - SHEET_GAP - sheetH;
      return { side: 'sheet-bottom', x: SHEET_GAP, y, width, globi: { x: gx, y: y - g * PEEK } };
    }
    // carte en haut : Globi se tient juste dessous, entier, face à ce qu'il montre
    const y = SHEET_GAP;
    return { side: 'sheet-top', x: SHEET_GAP, y, width, globi: { x: gx, y: y + sheetH + 2 } };
  }

  let width = Math.min(380, vp.w - MARGIN * 2);
  // place réservée au-dessus de la bulle pour que Globi s'y asseye
  const perch = g * 0.7;

  if (!target.found) {
    const x = (vp.w - width) / 2;
    const y = clamp((vp.h - bubbleH) / 2 + perch / 2, MARGIN + perch, vp.h - bubbleH - MARGIN);
    return { side: 'center', x, y, width, globi: { x: x - g * 0.2, y: y - g * 0.8 } };
  }

  const below = vp.h - (target.y + target.h) - GAP - MARGIN;
  const above = target.y - GAP - MARGIN;
  const right = vp.w - (target.x + target.w) - GAP - MARGIN;
  const left = target.x - GAP - MARGIN;
  const need = bubbleH + perch;

  let side: Side;
  let x: number;
  let y: number;
  if (below >= need) {
    side = 'bottom';
    x = cx - width / 2;
    y = target.y + target.h + GAP + perch;
  } else if (above >= need) {
    side = 'top';
    x = cx - width / 2;
    y = target.y - GAP - bubbleH;
  } else if (right >= width) {
    side = 'right';
    x = target.x + target.w + GAP;
    y = target.y + target.h / 2 - bubbleH / 2;
  } else if (left >= width) {
    side = 'left';
    x = target.x - GAP - width;
    y = target.y + target.h / 2 - bubbleH / 2;
  } else if (Math.max(right, left) >= SIDE_MIN) {
    // une grande cible (le globe) laisse une bande de chaque côté : la bulle
    // s'y fait plus étroite plutôt que de se poser dessus
    side = right >= left ? 'right' : 'left';
    width = Math.min(width, Math.max(right, left));
    x = side === 'right' ? target.x + target.w + GAP : target.x - GAP - width;
    y = target.y + target.h / 2 - bubbleH / 2;
  } else {
    side = 'center';
    x = (vp.w - width) / 2;
    y = (vp.h - bubbleH) / 2;
  }
  x = clamp(x, MARGIN, vp.w - width - MARGIN);
  y = clamp(y, MARGIN + perch, vp.h - bubbleH - MARGIN);

  // Globi : sur le bord haut de la bulle, à l'extrémité la plus proche de la cible
  const towardLeft = cx < x + width / 2;
  const gx = towardLeft ? x - g * 0.12 : x + width - g * 0.88;
  return { side, x, y, width, globi: { x: clamp(gx, 4, vp.w - g - 4), y: y - g * 0.8 } };
}
