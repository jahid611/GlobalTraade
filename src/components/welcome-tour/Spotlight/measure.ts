import { useEffect, useState, type RefObject } from 'react';

// Où se trouve, à l'écran, l'élément que la visite met en lumière.
//
// Une cible est un sélecteur CSS ou une ref React. Dans l'ébauche, les cibles
// sont les éléments de la maquette ([data-tour="<id>"]) ; une fois branchée sur
// le vrai site, il suffira de poser le même attribut sur les vrais boutons (ou
// de passer leurs refs) : rien d'autre ne change. Une cible absente, cachée ou
// de taille nulle donne un rectangle centré, et la bulle se place au milieu.

export type TourTarget = string | RefObject<HTMLElement | null> | null | undefined;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** arrondi de la découpe, d'après celui de la cible */
  r: number;
  /** false : la cible n'a pas été trouvée, c'est le repli centré. */
  found: boolean;
  /**
   * true : la nouvelle cible n'est pas encore là (page qui se charge) et on
   * l'attend encore. Le rectangle est alors celui de la cible précédente.
   */
  pending?: boolean;
}

export interface Viewport {
  w: number;
  h: number;
}

/** Sélecteur par défaut d'une fonctionnalité : l'attribut data-tour. */
export const tourSelector = (id: string) => `[data-tour="${id}"]`;

export function resolveTarget(target: TourTarget): HTMLElement | null {
  if (!target || typeof document === 'undefined') return null;
  if (typeof target === 'string') {
    // le même attribut peut être posé deux fois (barre d'ordinateur, menu du
    // téléphone) : on prend le premier élément réellement affiché
    const all = document.querySelectorAll<HTMLElement>(target);
    for (const el of Array.from(all)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
    return all[0] ?? null;
  }
  return target.current ?? null;
}

/** Repli : une petite découpe au centre de l'écran. */
export function centeredBox(vp: Viewport): Box {
  const w = Math.min(160, vp.w * 0.4);
  const h = 96;
  return { x: (vp.w - w) / 2, y: (vp.h - h) / 2, w, h, r: 18, found: false };
}

/** Mesure la cible (getBoundingClientRect) et l'entoure d'une marge. */
export function measureTarget(target: TourTarget, vp: Viewport, pad = 10): Box {
  const el = resolveTarget(target);
  if (!el) return centeredBox(vp);
  return measureElement(el, vp, pad, ownRadius(el));
}

/** L'arrondi propre d'un élément (lu une fois : getComputedStyle coûte). */
export const ownRadius = (el: HTMLElement) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;

/** Mesure un élément déjà trouvé, d'arrondi déjà connu. */
export function measureElement(el: HTMLElement, vp: Viewport, pad: number, own: number): Box {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return centeredBox(vp);
  const x = Math.max(4, rect.left - pad);
  const y = Math.max(4, rect.top - pad);
  const right = Math.min(vp.w - 4, rect.right + pad);
  const bottom = Math.min(vp.h - 4, rect.bottom + pad);
  const w = Math.max(0, right - x);
  const h = Math.max(0, bottom - y);
  // la découpe reprend l'arrondi de l'élément : un bouton rond reste rond
  const r = Math.min(Math.min(w, h) / 2, own > 0 ? own + pad : 14);
  return { x, y, w, h, r, found: true };
}

/** Ordinateur : la hauteur de la barre de navigation, qu'une cible remontée ne doit pas passer. */
const NAV_CLEARANCE = 150;

/**
 * Sur le vrai site, la cible peut être hors de l'écran ou coupée en bas (une
 * page plus longue que l'écran) : on fait défiler pour la ramener. Seulement à
 * la verticale : un élément plus large que l'écran (le globe sur téléphone)
 * ne doit pas faire glisser un conteneur qui ne défile pas.
 *
 * topSpace : sur téléphone, la hauteur de la feuille posée en haut de l'écran ;
 * la cible vient juste dessous si elle tient, sinon au centre.
 * room : sur ordinateur, la place qu'il faut à la bulle au-dessus ou
 * au-dessous de la cible ; s'il n'y en a nulle part, la cible remonte en haut
 * de l'écran (la bulle se pose dessous au lieu de la couvrir).
 */
export function bringIntoView(target: TourTarget, smooth: boolean, topSpace = 0, room = 0) {
  const el = resolveTarget(target);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const outside = r.bottom < 0 || r.top > vh || r.right < 0 || r.left > window.innerWidth;
  const behavior = smooth ? 'smooth' : 'auto';
  // dans une fiche qui défile (l'annonce de démonstration) : elle gère sa
  // place elle-même, on ne la ramène que si elle est hors de l'écran
  if (inScroller(el)) {
    if (outside) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
    return;
  }
  const cut = r.height < vh * 0.8 && (r.top < 0 || r.bottom > vh);
  const cramped = room > 0 && vh - r.bottom < room && r.top < room && NAV_CLEARANCE + r.height + room <= vh;
  if (cramped) { window.scrollBy({ top: r.top - NAV_CLEARANCE, behavior }); return; }
  if (!outside && !cut) return;
  if (topSpace > 0 && r.height + topSpace + 8 <= vh) window.scrollBy({ top: r.top - topSpace, behavior });
  else el.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
}

/** l'élément est-il dans un conteneur qui défile lui-même (et pas dans la page) ? */
function inScroller(el: HTMLElement) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return true;
  }
  return false;
}

export function useViewport(): Viewport {
  const [vp, setVp] = useState<Viewport>(() => ({
    w: typeof window === 'undefined' ? 1280 : window.innerWidth,
    h: typeof window === 'undefined' ? 800 : window.innerHeight,
  }));
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setVp({ w: window.innerWidth, h: window.innerHeight }));
    };
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, []);
  return vp;
}

/** durée pendant laquelle une nouvelle cible est suivie image par image */
const FOLLOW_MS = 2200;
/** une cible trouvée et immobile pendant ce nombre d'images n'est plus suivie (défilement et taille restent écoutés) */
const STILL_FRAMES = 20;
/** tous les combien d'images on revérifie quel élément est la cible (menu qui s'ouvre, fiche qui remplace une autre) */
const RESOLVE_EVERY = 12;
/** combien de temps une cible absente laisse la découpe en place avant le repli centré */
const MISSING_GRACE_MS = 500;

/** même rectangle, à un demi-pixel près (et plus en attente) : on garde l'ancien objet, sans nouveau rendu */
const sameBox = (a: Box, b: Box) =>
  !a.pending && a.found === b.found && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 &&
  Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5 && a.r === b.r;

/**
 * Le rectangle de la cible, tenu à jour : au redimensionnement, au défilement
 * (n'importe quel conteneur) et quand la cible elle-même change de taille.
 *
 * wait : combien de temps attendre une cible absente avant le repli centré
 * (une page chargée à part, la carte 3D : plusieurs secondes). Pendant
 * l'attente, la découpe reste où elle était et `pending` vaut true.
 */
export function useTargetBox(target: TourTarget, vp: Viewport, pad = 10, wait = MISSING_GRACE_MS): Box {
  const [box, setBox] = useState<Box>(() => measureTarget(target, vp, pad));
  useEffect(() => {
    let frame = 0;
    const started = performance.now();
    const grace = Math.max(MISSING_GRACE_MS, wait);
    // Défilement, taille : une cible encore absente (un menu qui s'ouvre, une
    // page qui se charge) ne fait pas sauter la découpe au centre avant la fin de l'attente.
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = measureTarget(target, vp, pad);
        if (!next.found && performance.now() - started < grace) return;
        setBox((prev) => (sameBox(prev, next) ? prev : next));
      });
    };
    const onChange = update;
    // La maquette, la vraie page, le menu replié ou une fiche qui s'ouvre
    // peuvent arriver en glissant (transform : ni défilement ni changement de
    // taille à observer) : pendant un court moment, on suit la cible à chaque image.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onChange) : null;
    let observed: HTMLElement | null = null;
    // on suit la cible un moment après son apparition, même tardive
    let foundAt = 0;
    let follow = 0;
    // L'élément est retrouvé de temps en temps seulement, son arrondi lu une
    // fois : à chaque image, une seule lecture de getBoundingClientRect. Une
    // cible trouvée qui ne bouge plus n'est plus suivie image par image.
    let el: HTMLElement | null = null;
    let own = 0;
    let frames = 0;
    let still = 0;
    let last: Box | null = null;
    const tick = (now: number) => {
      if (!el || !el.isConnected || frames % RESOLVE_EVERY === 0) {
        const found = resolveTarget(target);
        if (found !== el) {
          el = found;
          own = el ? ownRadius(el) : 0;
          // la cible peut n'exister qu'un instant plus tard : on l'observe dès qu'elle est là
          if (ro) { if (observed) ro.unobserve(observed); if (el) ro.observe(el); observed = el; }
        }
      }
      frames += 1;
      const next = el ? measureElement(el, vp, pad, own) : centeredBox(vp);
      const same = !!last && last.found === next.found && Math.abs(last.x - next.x) < 0.5 && Math.abs(last.y - next.y) < 0.5 &&
        Math.abs(last.w - next.w) < 0.5 && Math.abs(last.h - next.h) < 0.5;
      still = next.found && same ? still + 1 : 0;
      last = next;
      if (next.found && !foundAt) foundAt = now;
      // cible encore absente : on garde la découpe un moment (un menu, une
      // fiche, une page qui arrive), puis repli centré, sans cesser de la chercher
      if (next.found || now - started > grace) {
        setBox((prev) => (sameBox(prev, next) ? prev : next));
      } else if (wait > MISSING_GRACE_MS) {
        setBox((prev) => (prev.pending ? prev : { ...prev, pending: true }));
      }
      const done = foundAt ? now - foundAt > FOLLOW_MS || still >= STILL_FRAMES : now - started > grace + FOLLOW_MS;
      if (!done) follow = requestAnimationFrame(tick);
    };
    follow = requestAnimationFrame(tick);
    window.addEventListener('scroll', onChange, true);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(follow);
      window.removeEventListener('scroll', onChange, true);
      ro?.disconnect();
    };
  }, [target, vp, pad, wait]);
  return box;
}
