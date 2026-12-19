import { useEffect, useState } from 'react';
import type { AccountType } from './features';

// Les messages que s'échangent la visite de bienvenue et le reste du site,
// sans les lier entre eux : la fin de l'inscription demande la visite, la
// Navbar ouvre son menu replié quand la visite montre une de ses entrées,
// l'assistant range sa bulle d'accroche le temps de la visite, et le globe de
// la carte pivote vers l'Europe quand la visite le présente.
// Ce module est minuscule : la visite elle-même est chargée à part.

const REQUEST = 'globly:welcome-tour';
const ACTIVE = 'globly:welcome-tour-active';
const MENU = 'globly:welcome-tour-menu';
const GLOBE = 'globly:welcome-tour-globe';

export interface TourRequest {
  accountType: AccountType;
  firstName: string;
  userId?: string;
}

const ACCOUNT_TYPES: AccountType[] = ['repreneur', 'cedant', 'investisseur', 'conseil'];
export const isAccountType = (v: unknown): v is AccountType => ACCOUNT_TYPES.includes(v as AccountType);

/* ------------------------------------------------------------- vue une fois */

const seenKey = (userId?: string) => `globly.welcomeTour.seen.${userId || 'anon'}`;

export function wasTourSeen(userId?: string): boolean {
  try { return localStorage.getItem(seenKey(userId)) === '1'; } catch { return false; }
}

export function markTourSeen(userId?: string) {
  try { localStorage.setItem(seenKey(userId), '1'); } catch { /* stockage indisponible : tant pis */ }
}

/* ------------------------------------------------------------- demande */

export function requestWelcomeTour(req: TourRequest) {
  window.dispatchEvent(new CustomEvent<TourRequest>(REQUEST, { detail: req }));
}

export function onWelcomeTourRequest(handler: (req: TourRequest) => void) {
  const listener = (e: Event) => handler((e as CustomEvent<TourRequest>).detail);
  window.addEventListener(REQUEST, listener);
  return () => window.removeEventListener(REQUEST, listener);
}

/* ------------------------------------------------------------- visite en cours */

let active = false;

export function setTourActive(value: boolean) {
  active = value;
  window.dispatchEvent(new CustomEvent<boolean>(ACTIVE, { detail: value }));
}

/** true tant que la visite est à l'écran. */
export function useWelcomeTourActive() {
  const [value, setValue] = useState(active);
  useEffect(() => {
    const listener = (e: Event) => setValue((e as CustomEvent<boolean>).detail);
    window.addEventListener(ACTIVE, listener);
    setValue(active);
    return () => window.removeEventListener(ACTIVE, listener);
  }, []);
  return value;
}

/* ------------------------------------------------------------- pages en démonstration */

// Pendant la visite, le tableau de bord et la prospection s'affichent pour de
// vrai avec un contenu fictif, en mémoire (voir demoPages.ts) : la visite dit
// quelle page joue quelle scène, et où en est la scène. Tant que c'est posé,
// ces pages ne lisent ni n'écrivent rien en base pour leur contenu, et la
// protection des routes réservées laisse passer (sans session, il n'y a rien
// de réel à montrer). Effacé à chaque changement d'étape et à la fin.

const PAGE_DEMO = 'globly:welcome-tour-page-demo';

/** Mes annonces : la carte de l'annonce, ses statistiques, le bouton de publication. */
export type ListingsBeat = 'carte' | 'stats' | 'publier';
/** Suggestions : les critères, la note qui se remplit, le cœur, le compteur de favoris. */
export type SuggestionsBeat = 'criteres' | 'score' | 'coeur' | 'favoris';
/** Prospection : la recherche se tape, elle part, les résultats arrivent, une entreprise rejoint le suivi (ajout en cours, ajoutée), le compteur du suivi. */
export type RadarBeat = 'saisie' | 'recherche' | 'resultats' | 'ajout' | 'ajoute' | 'suivi';

export type TourPageDemo =
  | { page: 'dashboard'; tab: 'listings'; beat: ListingsBeat; firstName: string }
  | { page: 'dashboard'; tab: 'suggestions'; beat: SuggestionsBeat; firstName: string }
  | { page: 'radar'; beat: RadarBeat; activity: string; dept: string };

let pageDemo: TourPageDemo | null = null;

export function setTourPageDemo(demo: TourPageDemo | null) {
  pageDemo = demo;
  window.dispatchEvent(new CustomEvent<TourPageDemo | null>(PAGE_DEMO, { detail: demo }));
}

/** La scène posée en ce moment (lue hors rendu). */
export const currentTourPageDemo = () => pageDemo;

/** La scène que la visite joue sur une page (null hors visite). */
export function useTourPageDemo(): TourPageDemo | null {
  const [value, setValue] = useState(pageDemo);
  useEffect(() => {
    const listener = (e: Event) => setValue((e as CustomEvent<TourPageDemo | null>).detail);
    window.addEventListener(PAGE_DEMO, listener);
    setValue(pageDemo);
    return () => window.removeEventListener(PAGE_DEMO, listener);
  }, []);
  return value;
}

/* ------------------------------------------------------------- menu replié */

// Gardé : une Navbar montée après la demande (page qui se charge) ouvre son menu d'emblée.
let menuOpen = false;

/** Téléphone et tablette : la visite ouvre (ou referme) le menu replié de la Navbar. */
export function setTourMenu(open: boolean) {
  menuOpen = open;
  window.dispatchEvent(new CustomEvent<boolean>(MENU, { detail: open }));
}

export function onTourMenu(handler: (open: boolean) => void) {
  if (menuOpen) handler(true);
  const listener = (e: Event) => handler((e as CustomEvent<boolean>).detail);
  window.addEventListener(MENU, listener);
  return () => window.removeEventListener(MENU, listener);
}

/* ------------------------------------------------------------- globe */

// La demande peut partir avant que la carte (chargée à part, avec three.js)
// soit là : elle est gardée et servie au globe dès qu'il écoute.
let globeTurn = false;

/** La carte 3D : le globe pivote doucement vers l'Europe. */
export function requestGlobeTurn() {
  globeTurn = true;
  window.dispatchEvent(new CustomEvent(GLOBE));
}

/** Abandonne une demande pas encore servie (on a quitté l'étape de la carte). */
export function cancelGlobeTurn() {
  globeTurn = false;
}

export function onGlobeTurn(handler: () => void) {
  const serve = () => {
    if (!globeTurn) return;
    globeTurn = false;
    handler();
  };
  serve();
  window.addEventListener(GLOBE, serve);
  return () => window.removeEventListener(GLOBE, serve);
}
