import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '@/components/AuthProvider';
import type { TourTarget } from './Spotlight/measure';
import type { Pose } from './Spotlight/design/tokens';
import { featuresFor } from './features';
import { DEMO_CHAT, DEMO_DOCUMENTS, DEMO_LISTING, DEMO_SELLER } from './demoListing';
import { DEMO_RADAR_QUERY } from './demoPages';
import type { ChatDemo } from '@/components/ChatPanel';
import {
  cancelGlobeTurn, currentTourPageDemo, isAccountType, markTourSeen, onWelcomeTourRequest, requestGlobeTurn, setTourActive, setTourMenu, setTourPageDemo, wasTourSeen,

  type TourPageDemo, type TourRequest,
} from './tourBus';

// La visite de bienvenue sur le vrai site. Monté une fois dans App (dans le
// routeur, hors des Routes : il reste monté d'une page à l'autre) : il attend
// la demande envoyée par la fin de l'inscription, charge la visite à part
// (elle ne pèse rien pour les autres membres), la joue une seule fois par
// compte, emmène le membre sur la vraie page de chaque fonctionnalité, puis
// là où il a choisi d'aller.

const Spotlight = React.lazy(() => import('./Spotlight'));
// La vraie fiche d'annonce, ouverte en mode démo pour l'accord et le simulateur.
const BusinessModal = React.lazy(() => import('@/components/BusinessModal').then((m) => ({ default: m.BusinessModal })));
// Le vrai panneau de discussion de la fiche, ouvert en mode démo pour la messagerie.
const ChatPanel = React.lazy(() => import('@/components/ChatPanel').then((m) => ({ default: m.ChatPanel })));

/** largeur à partir de laquelle la Navbar montre ses icônes (lg de Tailwind) */
const NAV_ICONS_MIN = 1024;
/** en dessous, la bulle devient une feuille (placement.ts, MOBILE_MAX) */
const PHONE_MAX = 640;
/** le temps que la modale d'inscription se ferme et que la page se pose */
const START_DELAY = 900;

/** les fonctionnalités montrées dans la barre (ou dans son menu replié), quand elles n'ont pas de page à ouvrir */
const NAV_IDS = ['marketplace', 'radar', 'projets', 'carte', 'dashboard'];

/**
 * Les étapes qui ont leur page : la visite y va vraiment (sans recharger) et
 * éclaire ce qui parle le plus sur cette page. `scene` : la lumière y suit une
 * scène en plusieurs temps (SCENES) ; le tableau de bord et la prospection la
 * jouent sur un contenu de démonstration, y compris sans session ou pour un
 * nouveau membre sans données.
 */
interface TourPage {
  route: string;
  /** rubrique du tableau de bord à ouvrir (Dashboard la lit dans l'état de navigation) */
  tab?: 'listings' | 'suggestions';
  target: string;
  scene?: boolean;
  /** dit dans la bulle si la page tarde */
  loading: string;
}
const PAGES: Record<string, TourPage> = {
  marketplace: { route: '/marketplace', target: '[data-tour="page-marketplace"]', scene: true, loading: 'Ouverture de la marketplace…' },
  carte: { route: '/app', target: '[data-tour="globe"]', loading: 'Chargement de la carte…' },
  radar: { route: '/radar', target: '[data-tour="radar-recherche"]', scene: true, loading: 'Ouverture de la prospection…' },
  projets: { route: '/projects', target: '[data-tour="page-projets"]', scene: true, loading: 'Ouverture des projets…' },
  annonce: { route: '/dashboard', tab: 'listings', target: '[data-tour="annonce-carte"]', scene: true, loading: 'Ouverture du tableau de bord…' },
  suggestions: { route: '/dashboard', tab: 'suggestions', target: '[data-tour="page-suggestions"]', scene: true, loading: 'Ouverture du tableau de bord…' },
};

/**
 * Les scènes jouées sur les vraies pages (tableau de bord, prospection), en
 * sous-étapes : à chaque temps, la page change (tourBus), la lumière passe à
 * l'élément concerné, Globi prend sa pose et la bulle dit ce qu'on voit.
 * `at` : en millisecondes, depuis l'arrivée de la page.
 */
interface SceneBeat {
  beat: string;
  at: number;
  target: string;
  pose: Pose;
  note: string;
  /** l'élément vient des vraies données (il peut manquer) : sans lui, la scène en reste au temps d'avant */
  optional?: boolean;
  /** téléphone : un élément plus petit (une carte entière ne tient pas sous la bulle) */
  phoneTarget?: string;
}
const SCENES: Record<string, SceneBeat[]> = {
  marketplace: [
    { beat: 'recherche', at: 0, target: '[data-tour="page-marketplace"]', pose: 'pointe', note: 'Choisissez secteurs, régions et budget : les annonces qui correspondent s\'affichent dessous.' },
    { beat: 'annonce', at: 2800, target: '[data-tour="marketplace-annonces"] > :first-child', phoneTarget: '[data-tour="marketplace-annonces"] > :first-child [data-card-visual]', pose: 'loupe', optional: true, note: 'Chaque carte donne le métier, la ville et le prix. Touchez-la pour ouvrir la fiche complète.' },
  ],
  projets: [
    { beat: 'choix', at: 0, target: '[data-tour="page-projets"]', pose: 'pointe', note: '« Je cherche un projet à soutenir » les liste ; « Je publie mon projet » présente le vôtre.' },
    { beat: 'projet', at: 2800, target: '[data-tour="projets-liste"] > :first-child', phoneTarget: '[data-tour="projets-liste"] > :first-child [data-card-visual]', pose: 'etoile', optional: true, note: 'Chaque projet dit ce qui lui manque : argent, associés, conseils. Écrivez au porteur par message.' },
  ],
  annonce: [
    { beat: 'carte', at: 0, target: '[data-tour="annonce-carte"]', pose: 'pointe', note: 'Votre annonce, telle que les repreneurs la voient : photo, prix, chiffres clés.' },
    { beat: 'stats', at: 2000, target: '[data-tour="annonce-stats"]', pose: 'loupe', note: 'Juste dessous, ses chiffres en direct : vues, contacts reçus, accords de confidentialité signés.' },
    { beat: 'publier', at: 4800, target: '[data-tour="publier"]', pose: 'signe', note: '« Ajouter une annonce » ouvre le formulaire guidé, champ par champ. Vous restez anonyme si vous voulez.' },
  ],
  suggestions: [
    { beat: 'criteres', at: 0, target: '[data-tour="page-suggestions"]', pose: 'loupe', note: 'Vos critères d\'inscription (métier, région, budget) choisissent les annonces pour vous.' },
    { beat: 'score', at: 2000, target: '[data-tour="suggestion-carte"]', pose: 'pointe', note: 'Chaque annonce reçoit une note : ✓ ce qui correspond, ≈ ce qui s\'en approche.' },
    { beat: 'coeur', at: 4400, target: '[data-tour="suggestion-carte"]', pose: 'applaudit', note: 'Un cœur, et l\'annonce est mise de côté…' },
    { beat: 'favoris', at: 5700, target: '[data-tour-dash="favorites"]', pose: 'etoile', note: '… elle vous attend dans « Mes favoris », qui passe à 1.' },
  ],
  radar: [
    { beat: 'saisie', at: 0, target: '[data-tour="radar-recherche"]', pose: 'signe', note: 'Tapez un métier et un lieu : ici « boulangerie », à Lyon.' },
    { beat: 'recherche', at: 2500, target: '[data-tour="radar-recherche"]', pose: 'loupe', note: 'La recherche interroge le registre public des entreprises françaises.' },
    { beat: 'resultats', at: 3500, target: '[data-tour="radar-resultat"]', phoneTarget: '[data-tour="radar-resultat-score"]', pose: 'loupe', note: 'Chaque entreprise a un score de cession sur 6 : dirigeant proche de la retraite, ancienneté…' },
    { beat: 'ajout', at: 5600, target: '[data-tour="radar-resultat-ajout"]', pose: 'pointe', note: '« Ajouter à mon CRM » la range dans votre suivi, au statut « À qualifier ».' },
    { beat: 'ajoute', at: 6200, target: '[data-tour="radar-resultat-ajout"]', pose: 'applaudit', note: '« Ajouter à mon CRM » la range dans votre suivi, au statut « À qualifier ».' },
    { beat: 'suivi', at: 7300, target: '[data-tour="radar-suivi"]', pose: 'etoile', note: '« Mon CRM » compte vos pistes : vous y suivez relances et réponses.' },
  ],
};
/** Prospection : quand et à quelle vitesse les deux champs se tapent (ms). */
const TYPE_ACTIVITY_AT = 500;
const TYPE_DEPT_AT = 1500;
const TYPE_CHAR_MS = 75;
/** combien de temps on attend la page d'une scène avant de la jouer quand même */
const SCENE_WAIT_MS = 6000;

/** L'état de la page pour un temps de la scène (ce que le tableau de bord ou la prospection affichent). */
function sceneDemo(id: string, beat: string, firstName: string, typed: { activity: string; dept: string }): TourPageDemo | null {
  if (id === 'annonce') return { page: 'dashboard', tab: 'listings', beat: beat as 'carte', firstName };
  if (id === 'suggestions') return { page: 'dashboard', tab: 'suggestions', beat: beat as 'criteres', firstName };
  if (id === 'radar') return { page: 'radar', beat: beat as 'saisie', ...typed };
  return null;
}
/** pages sans la barre de navigation (la carte a ses propres boutons) */
const NO_NAVBAR = ['/app'];
/** où montrer la barre quand on en a besoin depuis une page qui ne l'a pas */
const NAVBAR_PAGE = '/marketplace';
/** les étapes jouées dans la fiche de l'annonce de démonstration */
const DEMO_IDS = ['confidentialite', 'financement', 'messagerie'];

type Agreement = 'locked' | 'signing' | 'signed';
/** accord verrouillé, puis signature (animation), puis documents ouverts */
const SIGN_AT = 2600;
const SIGNED_AT = SIGN_AT + 1100;

/**
 * Messagerie : le panneau s'ouvre depuis la fiche, le premier message s'écrit
 * seul puis part, il est lu, la vendeuse écrit, sa réponse arrive (≈ 5 s).
 */
const CHAT_TYPE_AT = 700;
const CHAT_CHAR_MS = 22;
const CHAT_PRESS_DELAY = 200;
const CHAT_SEND_DELAY = 160;
const CHAT_READ_DELAY = 600;
const CHAT_REPLY_DELAY = 1500;
type ChatBeat = 'open' | 'typing' | 'sent' | 'read' | 'replied';
const CHAT_EMPTY: ChatDemo = { contact: DEMO_SELLER, messages: [], draft: '', ndaSigned: true };

const chatMessage = (id: string, mine: boolean, content: string, isRead: boolean) => ({
  id,
  listing_id: DEMO_LISTING.id,
  sender_id: mine ? DEMO_CHAT.memberId : DEMO_SELLER.id,
  receiver_id: mine ? DEMO_SELLER.id : DEMO_CHAT.memberId,
  content,
  is_read: isRead,
  created_at: new Date().toISOString(),
});

/**
 * Où trouver chaque fonctionnalité sur le vrai site.
 * - Une page à elle (PAGES) : l'élément choisi sur cette page, ou celui du
 *   temps en cours de sa scène (SCENES).
 * - Accord, simulateur, messagerie : dans la vraie fiche d'une annonce de
 *   démonstration (Data Room, simulateur de financement, discussion).
 * - Sinon : l'entrée de la barre de navigation, [data-tour] sur ordinateur,
 *   [data-tour-menu] dans le menu replié (téléphone, tablette).
 */
function navTarget(id: string, menu: boolean) {
  return menu ? `[data-tour-menu="${id}"]` : `[data-tour="${id}"]`;
}

function placeOf(featureId: string): string {
  return featureId === 'annonce' || featureId === 'suggestions' ? 'dashboard' : featureId;
}

export default function WelcomeTourHost() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [tour, setTour] = useState<TourRequest | null>(null);
  const [menuMode, setMenuMode] = useState(() => typeof window !== 'undefined' && window.innerWidth < NAV_ICONS_MIN);
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.innerWidth < PHONE_MAX);
  // l'étape en cours quand elle se joue dans la fiche de démonstration
  const [demoStep, setDemoStep] = useState<string | null>(null);
  const [agreement, setAgreement] = useState<Agreement>('locked');
  const [chat, setChat] = useState<ChatDemo>(CHAT_EMPTY);
  const [chatBeat, setChatBeat] = useState<ChatBeat>('open');
  // l'étape en cours attend une page qui se charge : ce que la bulle en dit
  const [pageWait, setPageWait] = useState<{ id: string; note: string } | null>(null);
  // la scène jouée sur une vraie page (tableau de bord, prospection) et son temps
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [beat, setBeat] = useState<SceneBeat | null>(null);
  const reduce = !!useReducedMotion();
  // lus dans les rappels sans les recréer à chaque navigation
  const here = useRef(location);
  useEffect(() => { here.current = location; }, [location]);
  // la première page ouverte par la visite s'ajoute à l'historique, les suivantes la remplacent
  const moved = useRef(false);

  const start = useCallback((req: TourRequest) => {
    if (wasTourSeen(req.userId)) return;
    window.setTimeout(() => setTour(req), START_DELAY);
  }, []);

  useEffect(() => onWelcomeTourRequest(start), [start]);

  // Essai en développement : ?visite=cedant (ou repreneur, investisseur, conseil)
  // rejoue la visite sur la page courante, sans compte et sans la marquer vue.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const wanted = new URLSearchParams(location.search).get('visite');
    if (!isAccountType(wanted)) return;
    const timer = window.setTimeout(() => setTour({ accountType: wanted, firstName: 'Camille', userId: 'essai-dev' }), START_DELAY);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!tour) return;
    setTourActive(true);
    const onResize = () => {
      setMenuMode(window.innerWidth < NAV_ICONS_MIN);
      setPhone(window.innerWidth < PHONE_MAX);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      setTourActive(false);
      setTourMenu(false);
      setTourPageDemo(null);
    };
  }, [tour]);

  // Accord de confidentialité : verrouillé, la signature se joue, les documents s'ouvrent.
  useEffect(() => {
    if (demoStep !== 'confidentialite') return;
    setAgreement('locked');
    const timers = [
      window.setTimeout(() => setAgreement('signing'), SIGN_AT),
      window.setTimeout(() => setAgreement('signed'), SIGNED_AT),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [demoStep]);

  // Messagerie : la conversation se joue dans le vrai panneau, ouvert sur la fiche.
  // Tout est en mémoire ; changer d'étape coupe les minuteries, et le panneau
  // repart vide la fois suivante.
  useEffect(() => {
    if (demoStep !== 'messagerie') return;
    const sent = (read: boolean) => chatMessage('demo-chat-1', true, DEMO_CHAT.first, read);
    const replied = () => [sent(true), chatMessage('demo-chat-2', false, DEMO_CHAT.reply, false)];
    if (reduce) {
      setChat({ ...CHAT_EMPTY, messages: replied() });
      setChatBeat('replied');
      return;
    }
    setChat(CHAT_EMPTY);
    setChatBeat('open');
    // chaque temps part de la fin du précédent : une frappe ralentie (onglet
    // chargé) ne déborde jamais sur l'envoi
    let cancelled = false;
    let timer = 0;
    const wait = (ms: number) => new Promise<void>((done) => { timer = window.setTimeout(done, ms); });
    (async () => {
      await wait(CHAT_TYPE_AT);
      if (cancelled) return;
      setChatBeat('typing');
      for (let typed = 1; typed <= DEMO_CHAT.first.length; typed += 1) {
        setChat((c) => ({ ...c, draft: DEMO_CHAT.first.slice(0, typed) }));
        await wait(CHAT_CHAR_MS);
        if (cancelled) return;
      }
      await wait(CHAT_PRESS_DELAY);
      if (cancelled) return;
      setChat((c) => ({ ...c, sending: true }));
      await wait(CHAT_SEND_DELAY);
      if (cancelled) return;
      setChat((c) => ({ ...c, draft: '', sending: false, messages: [sent(false)] }));
      setChatBeat('sent');
      await wait(CHAT_READ_DELAY);
      if (cancelled) return;
      setChat((c) => ({ ...c, typing: true, messages: c.messages.map((m) => ({ ...m, is_read: true })) }));
      setChatBeat('read');
      await wait(CHAT_REPLY_DELAY);
      if (cancelled) return;
      setChat((c) => ({ ...c, typing: false, messages: [...c.messages, chatMessage('demo-chat-2', false, DEMO_CHAT.reply, false)] }));
      setChatBeat('replied');
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [demoStep, reduce]);

  // Simulateur : il se déplie dans la fiche, on l'amène sous les yeux.
  useEffect(() => {
    if (demoStep !== 'financement') return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('[data-tour="simulateur"]');
      const scroller = el?.closest<HTMLElement>('.overflow-y-auto');
      if (!el || !scroller) return;
      // les curseurs juste sous la bulle : en haut de l'écran sur ordinateur (la
      // bulle se met dessous), sous la feuille compacte sur téléphone
      const wanted = window.innerWidth < 640 ? 330 : 70;
      scroller.scrollBy({ top: el.getBoundingClientRect().top - wanted, behavior: 'smooth' });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [demoStep]);

  // Les scènes du tableau de bord et de la prospection : chaque temps change la
  // page (contenu de démonstration, en mémoire), la lumière, la pose et le texte.
  // La scène part quand la page est là ; changer d'étape coupe les minuteries.
  // Le dernier état reste affiché tant qu'on ne quitte pas la page (une scène
  // de la fiche peut se jouer par-dessus).
  const firstName = tour?.firstName ?? '';
  useEffect(() => {
    const beats = sceneId ? SCENES[sceneId] : undefined;
    if (!sceneId || !beats) { setBeat(null); return; }
    const typed = { activity: '', dept: '' };
    const show = (b: SceneBeat) => {
      setTourPageDemo(sceneDemo(sceneId, b.beat, firstName, typed));
      setBeat(b);
    };
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
    if (reduce) {
      typed.activity = DEMO_RADAR_QUERY.activity;
      typed.dept = DEMO_RADAR_QUERY.dept;
      show(beats[beats.length - 1]);
      return;
    }
    show(beats[0]);
    let current = beats[0];
    const play = () => {
      for (const b of beats.slice(1)) {
        later(b.at, () => {
          if (b.optional && !document.querySelector(b.target)) return;
          current = b;
          show(b);
        });
      }
      if (sceneId !== 'radar') return;
      // la recherche se tape toute seule, lettre par lettre
      const type = (field: 'activity' | 'dept', text: string, from: number) => {
        for (let i = 1; i <= text.length; i += 1) {
          later(from + i * TYPE_CHAR_MS, () => {
            typed[field] = text.slice(0, i);
            setTourPageDemo(sceneDemo(sceneId, current.beat, firstName, typed));
          });
        }
      };
      type('activity', DEMO_RADAR_QUERY.activity, TYPE_ACTIVITY_AT);
      type('dept', DEMO_RADAR_QUERY.dept, TYPE_DEPT_AT);
    };
    // la page (chargée à part) peut tarder : la scène attend son premier élément
    const started = performance.now();
    const ready = () => {
      if (document.querySelector(beats[0].target) || performance.now() - started > SCENE_WAIT_MS) { play(); return; }
      later(100, ready);
    };
    ready();
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      // Interrompue (« Suivant », « Précédent ») alors que sa page reste
      // affichée derrière l'étape suivante : la page montre la fin de la scène
      // plutôt qu'un geste figé en plein milieu.
      const last = beats[beats.length - 1];
      const end = sceneDemo(sceneId, last.beat, firstName, { activity: DEMO_RADAR_QUERY.activity, dept: DEMO_RADAR_QUERY.dept });
      const now = currentTourPageDemo();
      if (end && now && now.page === end.page && (now.page !== 'dashboard' || (end.page === 'dashboard' && now.tab === end.tab))) setTourPageDemo(end);
    };
  }, [sceneId, reduce, firstName]);

  const features = useMemo(() => (tour ? featuresFor(tour.accountType) : []), [tour]);
  /** la page de l'étape, s'il y en a une */
  const pageOf = useCallback((featureId: string | null) => (featureId ? PAGES[featureId] : undefined), []);

  const targets = useMemo(() => {
    const map: Record<string, TourTarget> = {};
    for (const f of features) {
      const page = pageOf(f.id);
      const place = placeOf(f.id);
      if (beat && sceneId === f.id) map[f.id] = (phone && beat.phoneTarget) || beat.target;
      else if (page) map[f.id] = page.target;
      else if (place === 'confidentialite') map[f.id] = agreement === 'signed' ? '[data-tour="documents"]' : '[data-tour="accord"]';
      else if (place === 'financement') map[f.id] = '[data-tour="simulateur"]';
      else if (place === 'messagerie') map[f.id] = '[data-tour="chat"]';
      else if (NAV_IDS.includes(place)) map[f.id] = navTarget(place, menuMode);
      else map[f.id] = `[data-tour="${place}"]`;
    }
    return map;
  }, [features, pageOf, menuMode, phone, agreement, beat, sceneId]);

  /** va sur une page (et une rubrique du tableau de bord), sans recharger ; rien si on y est déjà */
  const go = useCallback((route: string, tab?: string) => {
    const at = here.current;
    if (at.pathname === route && (!tab || at.state?.tab === tab)) return false;
    navigate(route, { state: tab ? { tab } : undefined, replace: moved.current });
    moved.current = true;
    return true;
  }, [navigate]);

  // Chaque étape prépare le site : la vraie page de la fonctionnalité quand
  // elle en a une ; sinon le menu replié ouvert (téléphone, tablette) pour
  // les entrées de la barre, la fiche de démonstration pour l'accord, le
  // simulateur et la messagerie ; tout refermé ailleurs.
  const onStepChange = useCallback((featureId: string | null) => {
    setDemoStep(featureId && DEMO_IDS.includes(featureId) ? featureId : null);
    const page = pageOf(featureId);
    if (featureId === 'carte' && page) requestGlobeTurn(); else cancelGlobeTurn();
    setSceneId(page?.scene ? featureId : null);
    if (page) {
      setTourMenu(false);
      // Le contenu de démonstration est posé AVANT d'aller sur la page : une
      // page réservée l'ouvre alors sans session au lieu de renvoyer à la
      // connexion. Une page sans scène l'efface.
      const first = page.scene && featureId ? SCENES[featureId]?.[0] : undefined;
      setTourPageDemo(first && featureId ? sceneDemo(featureId, first.beat, firstName, { activity: '', dept: '' }) : null);
      const moving = go(page.route, page.tab);
      setPageWait(moving && featureId ? { id: featureId, note: page.loading } : null);
      return;
    }
    const onNav = !!featureId && NAV_IDS.includes(placeOf(featureId));
    // la barre n'existe pas sur la carte : on repasse par une page qui l'a
    const detour = onNav && NO_NAVBAR.includes(here.current.pathname) && go(NAVBAR_PAGE);
    setPageWait(detour && featureId ? { id: featureId, note: 'Un instant…' } : null);
    setTourMenu(menuMode && onNav);
  }, [menuMode, pageOf, go, firstName]);
  const slowTargets = useMemo(() => (pageWait ? { [pageWait.id]: pageWait.note } : undefined), [pageWait]);

  // La scène jouée dans la fiche : Globi montre l'accord, le signe, regarde
  // les documents arriver ; un éclat doré quand l'accord est signé.
  // En messagerie, il montre le panneau, écrit avec le membre, attend la
  // réponse (téléphone en main), applaudit quand elle arrive.
  // Sur les vraies pages, la pose et le texte suivent le temps de la scène ;
  // un éclat quand le favori s'allume et quand l'entreprise rejoint le suivi.
  const stepPose: Pose | null = demoStep === 'confidentialite'
    ? agreement === 'locked' ? 'pointe' : agreement === 'signing' ? 'signe' : 'loupe'
    : demoStep === 'messagerie'
      ? chatBeat === 'open' ? 'pointe' : chatBeat === 'typing' ? 'signe' : chatBeat === 'replied' ? 'applaudit' : 'connexion'
      : beat?.pose ?? null;
  const burstKey = demoStep === 'confidentialite' && agreement === 'signed'
    ? 'accord-signe'
    : beat && ['coeur', 'ajoute'].includes(beat.beat) ? `${sceneId}-${beat.beat}` : null;
  const stepNote = beat?.note ?? null;

  // « Commencer » mène à la première fonctionnalité ; « Passer » laisse le
  // membre où il est, comme « Essayer maintenant » sur une étape qui a sa
  // page (la visite l'y a déjà amené).
  const onFinish = useCallback((route?: string) => {
    if (tour) markTourSeen(tour.userId);
    setTourMenu(false);
    cancelGlobeTurn();
    // fin de la visite : les pages reprennent leur vrai contenu (et leur protection)
    setSceneId(null);
    setTourPageDemo(null);
    setDemoStep(null);
    setPageWait(null);
    setTour(null);
    if (route && route !== here.current.pathname) navigate(route);
  }, [tour, navigate]);

  if (!tour) return null;
  return (
    <>
      <AnimatePresence>
        {demoStep && (
          <motion.div key="demo-listing" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <Suspense fallback={null}>
              {/* la conversation s'ouvre depuis la fiche, par-dessus, comme après « Contacter » */}
              <ChatPanel
                isOpen={demoStep === 'messagerie'}
                onClose={() => setDemoStep(null)}
                listing={DEMO_LISTING}
                user={{ id: DEMO_CHAT.memberId, user_metadata: { full_name: tour.firstName } }}
                demo={chat}
              />
              <BusinessModal
                listing={DEMO_LISTING}
                user={user}
                onClose={() => setDemoStep(null)}
                onContact={() => undefined}
                demo={{
                  dataRoom: demoStep === 'confidentialite' ? agreement : null,
                  simulate: demoStep === 'financement',
                  documents: DEMO_DOCUMENTS,
                  seller: DEMO_SELLER,
                }}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>
      <Suspense fallback={null}>
        <Spotlight
          accountType={tour.accountType}
          firstName={tour.firstName}
          onFinish={onFinish}
          targets={targets}
          withMock={false}
          onStepChange={onStepChange}
          compactSteps={DEMO_IDS}
          stepPose={stepPose}
          burstKey={burstKey}
          stepNote={stepNote}
          slowTargets={slowTargets}

        />
      </Suspense>
    </>
  );
}
