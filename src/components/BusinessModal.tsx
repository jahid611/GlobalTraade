import React, { useEffect, useState, useRef } from 'react';
import { AgreementReminder } from '@/components/AgreementReminder';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import { supabase } from '@/integrations/supabase/client';
import { useIsMobile } from '@/hooks/use-mobile';
import { FavoriteHeart } from '@/components/FavoriteHeart';
import { X, CheckCircle2, AlertTriangle, ChevronLeft, ChevronRight, ImageIcon, FileText, Info, ShieldCheck, Lock, LockOpen, Sparkles } from '@/components/icons';
import { showSuccess, showError } from '@/utils/toast';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { useTranslation } from 'react-i18next';
import { DataRoomPanel, type DataRoomDemo } from './DataRoomPanel';
import { DealCalculator } from './DealCalculator';
import { AIInsightsPanel } from './AIInsightsPanel';
import { OfferComparator } from './OfferComparator';
import { CompanyScore } from './CompanyScore';
import { MarketGuide } from './MarketGuide';
import { usePlan, hasContentAccess, UNLOCK_PRICE } from '@/services/planService';
import type { Listing } from '@/types/domain';
import { formatMoney, marketOf } from '@/lib/markets';
import { listingCountry, showsCountry } from '@/lib/geoRegions';
import { countryLabel } from '@/lib/countries';
import { CountryTag } from '@/components/CountryFlag';
import { useIsUnlocked } from '@/services/unlockService';
import { startCheckout, openCheckout } from '@/services/stripe';
import { StripeCheckoutModal } from './StripeCheckoutModal';


const businessCache: Record<string, any> = {};

// Défini AU NIVEAU MODULE : déclaré dans le rendu de la fiche, il changeait
// d'identité à chaque rendu et React remontait tout son contenu.
function LockedGate({ hasFullAccess, onUnlock, children }: { hasFullAccess: boolean; onUnlock: () => void; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  return (
    hasFullAccess ? <>{children}</> : (
      <div className="relative">
        <div className="blur-md select-none pointer-events-none">{children}</div>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
          <p className="text-sm text-white font-light text-center px-8">
            {t('quota.unlock_hint', 'Débloquez cette annonce pour {{price}} : contenu complet, messagerie et analyses.', { price: formatMoney(UNLOCK_PRICE, i18n.language) })}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={onUnlock}
              className="rounded-full h-10 px-6 bg-primary hover:bg-primary/90 text-white text-xs uppercase tracking-widest font-medium outline-none transition-colors"
            >
              {t('quota.unlock_cta', 'Débloquer - {{price}}', { price: formatMoney(UNLOCK_PRICE, i18n.language) })}
            </button>
            <button
              onClick={() => navigate('/payment')}
              className="rounded-full h-10 px-6 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs uppercase tracking-widest font-medium outline-none transition-colors"
            >
              {t('quota.see_plans', 'Voir les formules')}
            </button>
          </div>
        </div>
      </div>
    )
  );
}

interface BusinessModalProps {
  listing: Listing | null;
  user: any;
  onClose: () => void;
  onContact: (listing: Listing, need?: string) => void;
  onEdit?: (listing: Listing) => void;
  celebrate?: boolean; // joue l'animation de déblocage à l'ouverture (retour de paiement)
  /** Lien direct d'un e-mail : ouvre la Data Room dès l'ouverture de la fiche (propriétaire, ou accès complet). */
  openDataRoom?: boolean;
  /**
   * Annonce de démonstration (visite de bienvenue) : la fiche s'affiche en
   * entier, mais AUCUNE requête n'est faite pour elle (vues, favori, profil du
   * vendeur, déblocage, accord, documents, message, signalement) ; les actions
   * sont simulées. Absent : comportement habituel, strictement inchangé.
   */
  demo?: ListingDemo;
}

export interface ListingDemo {
  /** Data Room ouverte par la visite, et l'état de son accord ; null ou absent : fermée (le bouton l'ouvre). */
  dataRoom?: DataRoomDemo['agreement'] | null;
  /** simulateur ouvert, curseurs qui bougent seuls */
  simulate?: boolean;
  documents: DataRoomDemo['documents'];
  /** le vendeur affiché en bas de la fiche */
  seller?: { id: string; full_name: string; avatar_url: string | null };
}

export function BusinessModal({ listing, user, onContact, onClose, onEdit, celebrate, openDataRoom, demo }: BusinessModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const { t, i18n } = useTranslation();
  
  const cacheKey = listing ? `${listing.id}_${user?.id || 'anon'}` : '';
  
  const [ownerProfile, setOwnerProfile] = useState<any>(businessCache[cacheKey]?.ownerProfile || null);
  const [viewCount, setViewCount] = useState(listing?.view_count || 0);
  const [isFavorite, setIsFavorite] = useState(businessCache[cacheKey]?.isFavorite || false);
  const [hasReported, setHasReported] = useState(false);
  const dragControls = useDragControls();
  // Glisser-pour-fermer depuis n'importe où dans la fiche (façon sheet iOS) :
  // le drag ne démarre que si le contenu est en HAUT du scroll et que le doigt
  // descend — sinon le défilement normal reste possible.
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const dismissing = useRef(false);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // Glisser du doigt dans la visionneuse photo (téléphone) : à gauche = photo suivante,
  // à droite = précédente. Un geste surtout vertical ou trop court ne change rien.
  // La photo suit le doigt (dragX), puis glisse hors de l'écran pendant que la
  // suivante arrive du côté opposé (slideDir). Sur ordinateur, les flèches
  // déclenchent le même glissement.
  const swipeStart = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const stepLightbox = (dir: 1 | -1) => {
    const n = listing?.image_urls?.length ?? 0;
    if (n < 2) return;
    setSlideDir(dir);
    setLightboxIndex(i => (i === null ? i : (i + dir + n) % n));
  };
  const [isDataRoomOpen, setIsDataRoomOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportText, setReportText] = useState("");

  // Déblocage 5 € : interface Stripe ouverte directement sur la fiche
  const [unlockCS, setUnlockCS] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  // Démonstration ouverte à la main (hors visite) : l'accord se signe pour de faux.
  const [demoAgreement, setDemoAgreement] = useState<DataRoomDemo['agreement']>('locked');

  // Animation de déblocage (retour de paiement) : cadenas qui s'ouvre puis révélation
  const [celebrateStage, setCelebrateStage] = useState<'idle' | 'locked' | 'open'>('idle');
  useEffect(() => {
    if (!celebrate || !listing) return;
    setCelebrateStage('locked');
    const t1 = setTimeout(() => setCelebrateStage('open'), 650);      // le cadenas s'ouvre
    const t2 = setTimeout(() => setCelebrateStage('idle'), 2400);     // révélation
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [celebrate, listing?.id]);

  useScrollLock(!!listing || lightboxIndex !== null || isReportModalOpen);

  useEffect(() => {
    if (!listing?.id) return;
    // Démonstration : rien n'est lu ni écrit pour cette annonce.
    if (demo) {
      setViewCount(listing.view_count || 0);
      setOwnerProfile(demo.seller ?? null);
      setHasReported(false);
      return;
    }
    
    const cache = businessCache[cacheKey] || {};
    if (!businessCache[cacheKey]) businessCache[cacheKey] = cache;

    // Reset and sync states when listing changes
    setViewCount(cache.viewCount !== undefined ? cache.viewCount : (listing.view_count || 0));
    setIsFavorite(cache.isFavorite !== undefined ? cache.isFavorite : false);
    setOwnerProfile(cache.ownerProfile !== undefined ? cache.ownerProfile : null);
    setHasReported(false);

    const registerView = async () => {
      const currentUserId = user?.id;
      // Ne pas insérer si c'est le propriétaire ou si anonyme
      if (currentUserId && listing.owner_id !== currentUserId) {
        // Une seule vue par membre et par annonce (contrainte UNIQUE en base). Un
        // simple insert renvoyait une erreur 409 à chaque nouvelle ouverture d'une
        // annonce déjà vue : on demande plutôt à la base d'ignorer le doublon, et
        // `count` dit si une ligne a réellement été ajoutée.
        const { error, count } = await supabase.from('listing_views').upsert(
          [{ listing_id: listing.id, viewer_id: currentUserId }],
          { onConflict: 'listing_id,viewer_id', ignoreDuplicates: true, count: 'exact' },
        );

        if (!error && count !== 0) {
          // Succès = c'est une nouvelle vue ! On met à jour l'affichage global via le cache React Query
          setViewCount(prev => {
            const next = prev + 1;
            if (businessCache[cacheKey]) businessCache[cacheKey].viewCount = next;
            return next;
          });
          queryClient.setQueryData(['listings'], (oldData: any[]) => {
            if (!oldData) return oldData;
            return oldData.map(l => l.id === listing.id ? { ...l, view_count: (l.view_count || 0) + 1 } : l);
          });
        }
      }
    };

    // On n'essaie d'enregistrer qu'une seule fois par session pour cette annonce
    // (clé liée à l'utilisateur : sinon, après un changement de compte dans la
    // même session, la vue du second compte n'était jamais enregistrée)
    if (!businessCache[`${cacheKey}_viewed`]) {
      businessCache[`${cacheKey}_viewed`] = true;
      registerView();
    }
    
    if (user && cache.isFavorite === undefined) {
      supabase.from('favorites').select('id').eq('user_id', user.id).eq('listing_id', listing.id).maybeSingle().then(({ data }) => {
        const isFav = !!data;
        setIsFavorite(isFav);
        businessCache[cacheKey].isFavorite = isFav;
      });
    }
    
    if (listing?.owner_id && cache.ownerProfile === undefined) {
      supabase.from('safe_profiles').select('*').eq('id', listing.owner_id).single().then(({ data }) => {
        if (data) {
          setOwnerProfile(data);
          businessCache[cacheKey].ownerProfile = data;
        }
      });
    }
  }, [listing?.id, user?.id]);

  const toggleFavorite = async () => {
    if (demo) { setIsFavorite((v: boolean) => !v); return; }
    if (!user) return navigate('/login');
    const newState = !isFavorite;
    
    setIsFavorite(newState);
    businessCache[cacheKey].isFavorite = newState;
    
    if (!newState) {
      const { error } = await supabase.from('favorites').delete().eq('user_id', user.id).eq('listing_id', listing.id);
      if (error) {
        showError(`${t('modal.error_remove')}${error.message}`);
        setIsFavorite(!newState);
        businessCache[cacheKey].isFavorite = !newState;
      }
    } else {
      const { error } = await supabase.from('favorites').insert([{ user_id: user.id, listing_id: listing.id }]);
      if (error) {
        if (error.code === '23505') {
          return;
        }
        showError(`${t('modal.error_add')}${error.message}`);
        setIsFavorite(!newState);
        businessCache[cacheKey].isFavorite = !newState;
      }
    }
  };

  const handleReport = () => {
    if (demo) { showSuccess(t('modal.demo_note', "Annonce de démonstration : rien n'est envoyé.")); return; }
    if (!user) return navigate('/login');
    setIsReportModalOpen(true);
  };

  const submitReport = async () => {
    if (!user || !reportText.trim()) return;
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      listing_id: listing.id,
      content: reportText.trim()
    });
    if (error) {
      showError(t('modal.report_error', "Erreur lors de l'envoi du signalement."));
    } else {
      setHasReported(true);
      setIsReportModalOpen(false);
      setReportText("");
      showSuccess(t('modal.report_success'));
    }
  };

  const formatEuro = (val: number | undefined | null) => {
    if (val === undefined || val === null || val === 0) return '-';
    return formatMoney(val, i18n.language);
  };

  // Formules : en gratuit on ne voit que le prix demandé et les photos.
  // Accès complet = annonce débloquée à 5 €, formule Pro/Business, ou propriétaire.
  const { plan, isFetching: planFetching } = usePlan(user?.id);
  const { unlocked, isFetching: unlockFetching } = useIsUnlocked(demo ? undefined : user?.id, 'listing', demo ? undefined : listing?.id);

  // Lien direct vers les documents : la Data Room s'ouvre d'elle-même, une fois
  // par fiche, dès que le droit d'y entrer est confirmé (jamais avant).
  const dataRoomAllowed = !!openDataRoom && !demo && !!listing && !!user && (
    listing.owner_id === user.id ||
    hasContentAccess({ isOwner: false, plan, planFetching, unlocked, unlockFetching })
  );
  const dataRoomAutoOpened = useRef<string | null>(null);
  useEffect(() => {
    if (!dataRoomAllowed || !listing || dataRoomAutoOpened.current === listing.id) return;
    dataRoomAutoOpened.current = listing.id;
    setIsDataRoomOpen(true);
  }, [dataRoomAllowed, listing?.id]);

  if (!listing) return null;
  const isOwner = user && listing.owner_id === user.id;
  // Règles du pays de l'annonce : nom de l'identifiant (SIRET, NIF…), et si le
  // site peut le vérifier dans un registre officiel (la France seulement).
  const market = marketOf(listing.country);
  const idName = market.identifier.name;
  // Le pays est écrit à côté de l'adresse quand l'annonce n'est pas dans le pays du visiteur.
  const foreign = showsCountry(listing, i18n.language);
  // SÉCURITÉ : l'accès payant n'est accordé que sur un plan CONFIRMÉ (pas en
  // cours de rafraîchissement) — évite tout flash de contenu débloqué avec un
  // cache de plan périmé (ex. juste après un downgrade). Pareil pour le déblocage.
  // La démonstration montre la fiche complète, sans rien débloquer.
  const hasFullAccess = demo ? true : hasContentAccess({ isOwner: !!isOwner, plan, planFetching, unlocked, unlockFetching });
  // Connecté, ou en démonstration (la fiche se montre comme à un membre connecté).
  const signedIn = !!user || !!demo;
  const dataRoomOpen = demo?.dataRoom ? true : isDataRoomOpen;
  const contact = (l: Listing) => {
    if (demo) { showSuccess(t('modal.demo_note', "Annonce de démonstration : rien n'est envoyé.")); return; }
    onContact(l);
  };
  // CA / EBITDA : soumis à l'autorisation du vendeur, même avec l'accès complet
  const financialsShared = isOwner || listing.share_financials !== false;

  // Déblocage 5 € : on ouvre l'interface Stripe DIRECTEMENT ici (sans quitter la
  // carte). Après paiement, Stripe renvoie sur cette même fiche avec l'animation.
  const goUnlock = async () => {
    if (!user) return navigate('/login', { state: { from: { pathname: '/app', search: `?focus=${listing.id}` } } });
    setUnlocking(true);
    const r = await startCheckout({
      kind: 'unlock',
      target: { type: 'listing', id: listing.id, name: listing.name || '' },
      returnPath: `/app?focus=${listing.id}&celebrate=1`,
    });
    setUnlocking(false);
    // Session perdue entre-temps : connexion, puis retour sur cette fiche.
    if (r.needsLogin) return navigate('/login', { state: { from: { pathname: '/app', search: `?focus=${listing.id}` } } });
    // App mobile : le paiement se fait hors de l'application (navigateur du
    // téléphone). Au retour, `globly:resume` rafraîchit la fiche.
    if (r.ok && r.url) await openCheckout(r.url);
    else if (r.ok && r.clientSecret) setUnlockCS(r.clientSecret);
    else showError(r.notConfigured
      ? t('quota.stripe_soon', 'Le paiement en ligne sera bientôt disponible.')
      : (r.error || t('msg.error', 'Une erreur est survenue.')));
  };

  const hasGallery = listing.image_urls && listing.image_urls.length > 0;
  const isSafeUrl = (url: string) => url && (url.startsWith('http://') || url.startsWith('https://'));

  return (
    <AnimatePresence>
      <div key="main-modal" className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center sm:p-6 md:p-8 pointer-events-none">
        {/* Backdrop (Fidèle à iOS) */}
        <motion.div 
          initial={{ opacity: 0 }} 
          animate={{ opacity: 1 }} 
          exit={{ opacity: 0 }} 
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className="absolute inset-0 bg-black/40 backdrop-blur-md pointer-events-auto" 
          onClick={onClose} 
        />
        
        <motion.div
          initial={{ y: isMobile ? '100%' : 40, opacity: isMobile ? 1 : 0, scale: isMobile ? 1 : 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: isMobile ? '100%' : 40, opacity: isMobile ? 1 : 0, scale: isMobile ? 1 : 0.95 }}
          transition={{ type: 'spring', damping: 32, stiffness: 300, mass: 0.9 }}
          drag={isMobile ? "y" : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 1 }} // Permet de tirer vers le bas de manière ultra fluide
          onDragEnd={(e, info) => { dismissing.current = false; if (isMobile && (info.offset.y > 120 || info.velocity.y > 400)) onClose(); }}
          className="lisible relative w-full sm:max-w-4xl lg:max-w-[1000px] pointer-events-auto z-10 liquid-glass-heavy rounded-t-[2.5rem] sm:rounded-[2.5rem] flex flex-col max-h-[calc(100dvh-env(safe-area-inset-top,0px)-0.75rem)] sm:max-h-[90vh] overflow-hidden shadow-2xl"
        >
          {/* Animation de déblocage (cadenas qui s'ouvre + révélation) */}
          <AnimatePresence>
            {celebrateStage !== 'idle' && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}
                className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-[#16151a]/95 backdrop-blur-md pointer-events-none"
              >
                {/* Halo qui explose à l'ouverture */}
                <motion.div
                  className="absolute w-48 h-48 rounded-full bg-emerald-400/30 blur-3xl"
                  animate={celebrateStage === 'open' ? { scale: [0.6, 1.8, 1.2], opacity: [0.5, 0.9, 0] } : { scale: 0.6, opacity: 0.4 }}
                  transition={{ duration: 1.4, ease: 'easeOut' }}
                />
                {/* Étincelles */}
                {celebrateStage === 'open' && [...Array(10)].map((_, i) => (
                  <motion.span key={i} className="absolute w-1.5 h-1.5 rounded-full bg-emerald-300"
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: Math.cos((i / 10) * 6.283) * 120, y: Math.sin((i / 10) * 6.283) * 120, opacity: 0 }}
                    transition={{ duration: 0.9, ease: 'easeOut' }} />
                ))}
                {/* Le cadenas */}
                <motion.div
                  className="relative w-24 h-24 rounded-[1.75rem] flex items-center justify-center border"
                  style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.12)' }}
                  initial={{ scale: 0.4, rotate: -6 }}
                  animate={celebrateStage === 'open'
                    ? { scale: [1, 1.15, 1], rotate: 0 }
                    : { scale: [0.9, 1], rotate: [-6, 6, -4, 4, 0] }}
                  transition={{ duration: celebrateStage === 'open' ? 0.5 : 0.6, type: 'spring', damping: 10 }}
                >
                  <AnimatePresence mode="wait">
                    {celebrateStage === 'open' ? (
                      <motion.span key="open" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 9 }}>
                        <LockOpen className="w-11 h-11 text-emerald-400" strokeWidth={1.5} />
                      </motion.span>
                    ) : (
                      <motion.span key="locked" exit={{ scale: 0.5, opacity: 0 }}>
                        <Lock className="w-11 h-11 text-white/80" strokeWidth={1.5} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
                <motion.p
                  className="mt-6 text-lg font-light text-white flex items-center gap-2"
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                >
                  {celebrateStage === 'open' && <Sparkles className="w-4 h-4 text-emerald-400" />}
                  {celebrateStage === 'open' ? t('unlock.done', 'Annonce débloquée !') : t('unlock.opening', 'Déverrouillage…')}
                </motion.p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Poignée native iOS */}
          <div className="w-full flex justify-center pt-3 pb-5 sm:hidden shrink-0 touch-none cursor-grab absolute top-0 z-20" onPointerDown={(e) => dragControls.start(e)}>
            <div className="w-10 h-1.5 bg-white/30 rounded-full" />
          </div>

          <div className="sm:hidden absolute top-4 right-4 z-30 flex items-center gap-2">
            {!isOwner && (
              <button onClick={toggleFavorite} aria-pressed={isFavorite} className={`p-2 rounded-full transition-colors flex items-center justify-center shadow-lg ${isFavorite ? 'bg-pink-400/15 border border-pink-400/40' : 'bg-white/5 border border-white/10 text-white/80'}`}>
                <FavoriteHeart active={isFavorite} size={20} />
              </button>
            )}
            {/* Téléphone : la croix seule, de la même taille que le cœur à côté */}
            <button onClick={onClose} aria-label={t('modal.close')} className="h-9 w-9 text-white bg-white/10 border border-white/20 rounded-full transition-colors flex items-center justify-center shadow-lg active:scale-95">
              <X size={18} />
            </button>
          </div>

          <div
            ref={scrollRef}
            onPointerDown={(e) => { touchStartY.current = e.clientY; dismissing.current = false; }}
            onPointerMove={(e) => {
              if (!isMobile || dismissing.current) return;
              const el = scrollRef.current;
              if (el && el.scrollTop <= 0 && e.clientY - touchStartY.current > 6) {
                dismissing.current = true;
                dragControls.start(e);
              }
            }}
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            className="flex-1 overflow-y-auto custom-scrollbar relative z-10">
            <div className="p-6 sm:p-10 md:p-12 pt-12 sm:pt-12 relative z-10">
              
              <div className="flex flex-col md:flex-row justify-between items-start gap-6 md:gap-8 mb-10 sm:mb-14">
                <div className="flex flex-col sm:flex-row gap-5 sm:gap-6 items-start w-full md:w-auto">
                  
                  {listing.logo_url && (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-white/20 shrink-0 bg-white/5 flex items-center justify-center shadow-inner relative group">
                      <img src={listing.logo_url} alt="logo" className="w-full h-full object-cover" />
                    </div>
                  )}
                  
                  <div className="flex flex-col flex-1 min-w-0 pr-16 sm:pr-0">
                    <div className="flex items-center flex-wrap gap-2 sm:gap-3 mb-2">
                      <span className="text-[10px] uppercase tracking-widest text-primary font-medium">
                        {t(`industry.${listing.industry}`, { defaultValue: listing.industry })}
                      </span>
                      {listing.siret && (!listing.hide_siret || isOwner) && (
                        <>
                          <span className="text-white/20 hidden sm:inline">•</span>
                          <span className="text-[10px] uppercase tracking-widest flex items-center gap-1.5 text-white/40">
                            {!listing.hide_siret ? (
                              `${t('listing.id_label', { defaultValue: '{{name}} :', name: idName })} ${listing.siret}`
                            ) : (
                              <span className="flex items-center gap-1.5">
                                {t('listing.id_label', { defaultValue: '{{name}} :', name: idName })} {listing.siret}
                                <span className="text-white/40 normal-case tracking-normal italic">{t('modal.siret_hidden')}</span>
                              </span>
                            )}
                          </span>
                        </>
                      )}
                      {(listing.hide_siret && !isOwner) && (
                        <>
                          <span className="text-white/20 hidden sm:inline">•</span>
                          <span className="text-[10px] uppercase tracking-widest text-emerald-400/80 font-medium">{market.identifier.onlineCheck
                            ? t('listing.id_verified', { defaultValue: '{{name}} vérifié', name: idName })
                            : t('listing.id_provided', { defaultValue: '{{name}} renseigné', name: idName })}</span>
                        </>
                      )}
                    </div>
                    
                    {demo && (
                      <span className="mb-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-300/10 px-3 py-1 text-[11px] font-medium text-amber-200">
                        <Sparkles className="w-3.5 h-3.5" /> {t('modal.demo_badge', 'Annonce de démonstration')}
                      </span>
                    )}
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-light tracking-tight text-white mb-2 drop-shadow-sm break-words">{listing.name}</h1>
                    
                    {!listing.logo_url && (
                      <p className="text-xs text-white/30 font-light italic mb-3">{t('modal.no_logo')}</p>
                    )}

                    <p className="text-sm text-white/60 font-light max-w-xl leading-relaxed mt-2">
                      {t('modal.located_at')} {listing.address || t('modal.protected_address')}.
                      {foreign && <CountryTag country={listing.country} className="ml-2 align-baseline text-white/90 font-normal" />} <br className="hidden sm:block" />
                      {t('modal.views')} {viewCount} {t('modal.views_times')}
                    </p>
                    {/* Annonce hors de France : on dit quelles règles s'appliquent, et que les prix restent en euros. */}
                    {listingCountry(listing) !== 'FR' && (
                      <p className="text-xs text-white/55 font-light max-w-xl leading-relaxed mt-2">
                        {t('listing.country_rules', {
                          defaultValue: "Pays de l'entreprise : {{country}}. Les règles de ce pays s'appliquent à la vente. Les montants sont affichés en euros.",
                          country: countryLabel(listingCountry(listing), i18n.language),
                        })}
                      </p>
                    )}
                    {listing.website_url && isSafeUrl(listing.website_url) && (
                      <a href={listing.website_url} target="_blank" rel="noopener noreferrer" className="text-sm text-white/40 hover:text-white underline underline-offset-4 mt-3 transition-colors w-fit">
                        {t('modal.website')}
                      </a>
                    )}
                  </div>
                </div>

                <div className="hidden sm:flex flex-row items-center gap-3 w-full md:w-auto shrink-0 justify-start md:justify-end mt-2 md:mt-0">
                  {!isOwner && (
                    <button onClick={toggleFavorite} aria-pressed={isFavorite} className={`p-3 rounded-full border transition-all shadow-sm flex items-center justify-center ${isFavorite ? 'bg-pink-400/15 border-pink-400/40 hover:bg-pink-400/25' : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'}`}>
                      <FavoriteHeart active={isFavorite} size={18} />
                    </button>
                  )}
                  <button onClick={onClose} aria-label={t('modal.close')} title={t('modal.close')} className="p-3 rounded-full bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/15 transition-all shadow-sm flex items-center justify-center">
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="mb-10 sm:mb-14 pb-8 border-b border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8">
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-widest text-primary mb-2 font-medium">{t('modal.asking_price')}</span>
                    <span className="text-3xl sm:text-4xl font-light text-white drop-shadow-sm truncate">{formatEuro(listing.price)}</span>
                  </div>
                  <div className="flex flex-col sm:border-l border-white/10 sm:pl-6">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 mb-2 font-medium">{t('modal.revenue_n1')}</span>
                    {!signedIn || !hasFullAccess ? (
                      <button onClick={user ? goUnlock : () => navigate('/login')} className="flex items-center gap-2 text-left text-lg font-light text-white/40 hover:text-white transition-colors">
                        <Lock className="w-4 h-4 shrink-0" /> {t('modal.confidential')}
                      </button>
                    ) : !financialsShared ? (
                      <span className="text-sm font-light text-white/40 italic mt-2">{t('modal.seller_authorization', 'Sur autorisation du vendeur')}</span>
                    ) : (
                      <span className="text-3xl sm:text-4xl font-light text-white drop-shadow-sm truncate">{formatEuro(listing.revenue_n1)}</span>
                    )}
                  </div>
                  <div className="flex flex-col sm:border-l border-white/10 sm:pl-6">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 mb-2 font-medium">{t('modal.ebitda')}</span>
                    {!signedIn || !hasFullAccess ? (
                      <button onClick={user ? goUnlock : () => navigate('/login')} className="flex items-center gap-2 text-left text-lg font-light text-white/40 hover:text-white transition-colors">
                        <Lock className="w-4 h-4 shrink-0" /> {t('modal.confidential')}
                      </button>
                    ) : !financialsShared ? (
                      <span className="text-sm font-light text-white/40 italic mt-2">{t('modal.seller_authorization', 'Sur autorisation du vendeur')}</span>
                    ) : (
                      <span className="text-3xl sm:text-4xl font-light text-white drop-shadow-sm truncate">{formatEuro(listing.ebitda)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mb-12 sm:mb-16">
              <LockedGate hasFullAccess={hasFullAccess} onUnlock={goUnlock}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16">
                <div>
                  <h3 className="text-[10px] uppercase tracking-widest text-white/40 mb-4 font-medium flex items-center gap-2"><FileText className="w-3.5 h-3.5"/> {t('modal.about')}</h3>
                  <p className="text-white/70 font-light leading-relaxed whitespace-pre-wrap text-sm sm:text-base">
                    {hasFullAccess ? (listing.description || t('modal.no_desc')) : t('modal.no_desc')}
                  </p>
                </div>

                {listing.reason_for_selling && (
                  <div>
                    <h3 className="text-[10px] uppercase tracking-widest text-white/40 mb-4 font-medium flex items-center gap-2"><Info className="w-3.5 h-3.5"/> {t('modal.reason')}</h3>
                    <p className="text-white/70 font-light leading-relaxed whitespace-pre-wrap text-sm sm:text-base">
                      {hasFullAccess ? listing.reason_for_selling : ''}
                    </p>
                  </div>
                )}
              </div>
              </LockedGate>
              </div>

              <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />

              {hasFullAccess && (
              <div className="mb-12 sm:mb-16">
                <span className="text-[10px] uppercase tracking-widest text-white/40 mb-6 block font-medium">{t('modal.ops_details')}</span>
                <div className="flex flex-wrap gap-x-8 sm:gap-x-16 gap-y-6">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 font-medium">{t('modal.established')}</span>
                    <span className={`font-light truncate ${listing.established_year ? 'text-lg sm:text-xl text-white' : 'text-sm text-white/60 italic'}`}>{listing.established_year || t('modal.na')}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 font-medium">{t('modal.surface')}</span>
                    <span className={`font-light truncate ${listing.surface ? 'text-lg sm:text-xl text-white' : 'text-sm text-white/60 italic'}`}>{listing.surface ? `${listing.surface} m²` : t('modal.na')}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 font-medium">{t('modal.employees')}</span>
                    <span className={`font-light truncate ${listing.employees ? 'text-lg sm:text-xl text-white' : 'text-sm text-white/60 italic'}`}>{listing.employees || t('modal.na')}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 font-medium">{t('modal.rent')}</span>
                    <span className={`font-light truncate ${listing.rent ? 'text-lg sm:text-xl text-white' : 'text-sm text-white/60 italic'}`}>{listing.rent ? formatEuro(listing.rent) : t('modal.na')}</span>
                  </div>
                </div>
              </div>
              )}

              {(listing.revenue_n2 || listing.revenue_n3) && signedIn && hasFullAccess && financialsShared && (
                <div className="mb-12 sm:mb-16">
                  <span className="text-[10px] uppercase tracking-widest text-white/40 mb-6 block font-medium">{t('modal.history')}</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8">
                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 mb-1 font-medium">{t('modal.year_n3')}</span>
                      <span className="text-xl sm:text-2xl font-light text-white truncate">{formatEuro(listing.revenue_n3)}</span>
                    </div>
                    <div className="flex flex-col sm:border-l border-white/10 sm:pl-6">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 mb-1 font-medium">{t('modal.year_n2')}</span>
                      <span className="text-xl sm:text-2xl font-light text-white truncate">{formatEuro(listing.revenue_n2)}</span>
                    </div>
                    <div className="flex flex-col sm:border-l border-white/10 sm:pl-6">
                      <span className="text-[10px] uppercase tracking-widest text-white/40 mb-1 font-medium">{t('modal.year_n1')}</span>
                      <span className="text-xl sm:text-2xl font-light text-white truncate">{formatEuro(listing.revenue_n1)}</span>
                    </div>
                  </div>
                </div>
              )}

              {listing.lease_details && hasFullAccess && (
                <div className="mb-12 sm:mb-16">
                  <span className="text-[10px] uppercase tracking-widest text-white/40 mb-4 block font-medium">{t('modal.lease')}</span>
                  <p className="text-sm sm:text-base text-white/70 font-light leading-relaxed whitespace-pre-wrap max-w-4xl">
                    {listing.lease_details}
                  </p>
                </div>
              )}

              {/* Guide du pays de l'annonce (comment se passe la vente, financement,
                  vocabulaire) : information générale et publique, visible par tous,
                  annonce débloquée ou non. Rien ne s'affiche pour un pays sans guide. */}
              <MarketGuide key={listing.id} country={listingCountry(listing)} className="mb-12 sm:mb-16" />

              {/* Simulateur de financement (LBO) — VISIBLE par tous quand le vendeur
                  partage ses financiers, mais UTILISABLE seulement après déblocage
                  5 € / plan Pro-Business / propriétaire. Si le vendeur ne partage pas
                  ses financiers, personne ne le voit (sinon un gratuit paierait pour
                  rien). Tout le monde voit donc la même fiche. */}
              {listing.price > 0 && financialsShared && (
                <div className="mb-12 sm:mb-16">
                  <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />
                  {hasFullAccess && listing.ebitda ? (
                    <DealCalculator listing={listing} demo={!!demo?.simulate} />
                  ) : (
                    <div className="relative rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden">
                      {/* Aperçu flouté (pas de vraies données) */}
                      <div className="blur-md select-none pointer-events-none p-6 space-y-4 opacity-60">
                        <div className="h-6 w-56 bg-white/15 rounded-full" />
                        <div className="grid grid-cols-2 gap-4">
                          <div className="h-24 bg-white/10 rounded-2xl" />
                          <div className="h-24 bg-white/10 rounded-2xl" />
                        </div>
                        <div className="h-3 w-full bg-white/10 rounded-full" />
                        <div className="h-3 w-2/3 bg-white/10 rounded-full" />
                      </div>
                      {/* Overlay verrouillé */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-6 text-center">
                        <div className="w-11 h-11 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center">
                          <Lock className="w-5 h-5 text-primary" />
                        </div>
                        <p className="text-sm text-white font-medium">{t('modal.sim_locked_title', 'Simulateur de financement')}</p>
                        <p className="text-xs text-white/60 max-w-xs font-light">{t('modal.sim_locked_text', "Débloquez l'annonce pour simuler votre emprunt, votre apport et vos mensualités.")}</p>
                        <div className="flex flex-wrap justify-center gap-3 mt-1">
                          <button onClick={goUnlock} disabled={unlocking} className="rounded-full h-10 px-6 bg-primary hover:bg-primary/90 text-white text-xs uppercase tracking-widest font-medium outline-none transition-colors">
                            {t('quota.unlock_cta', 'Débloquer - {{price}}', { price: formatMoney(UNLOCK_PRICE, i18n.language) })}
                          </button>
                          <button onClick={() => navigate('/payment')} className="rounded-full h-10 px-6 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs uppercase tracking-widest font-medium outline-none transition-colors">
                            {t('quota.see_plans', 'Voir les formules')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Note /100 en 10 critères : points forts et axes d'amélioration.
                  Elle expose marge, multiple et EBE par salarié : même règle que
                  CA / EBITDA, soumise à l'autorisation du vendeur. */}
              {signedIn && hasFullAccess && !isOwner && financialsShared && (
                <div className="mb-12 sm:mb-16">
                  <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />
                  <CompanyScore listing={listing} />
                </div>
              )}

              {/* AI Insights — dérivés des financiers : soumis au partage du vendeur */}
              {signedIn && financialsShared && listing.ebitda && listing.revenue_n1 && (
                <div className="mb-12 sm:mb-16">
                  <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />
                  <LockedGate hasFullAccess={hasFullAccess} onUnlock={goUnlock}>
                    <AIInsightsPanel listing={listing} />
                  </LockedGate>
                </div>
              )}

              {/* Offer Comparator — For sellers only */}
              {isOwner && user && (
                <div className="mb-12 sm:mb-16">
                  <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />
                  <OfferComparator listingId={listing.id} listingPrice={listing.price} sellerId={user.id} />
                </div>
              )}

              {hasGallery && (
                <>
                  <div className="w-full h-px bg-white/10 mb-10 sm:mb-14" />
                  <div className="mb-12 sm:mb-16 relative">
                    <span className="text-[10px] uppercase tracking-widest text-white/40 mb-6 block font-medium flex items-center gap-2">
                      <ImageIcon className="w-3.5 h-3.5" /> {t('modal.gallery')}
                    </span>
                    <Carousel opts={{ align: "center", loop: true }} className="w-full relative px-2 sm:px-12">
                      <CarouselContent className="-ml-2 sm:-ml-4">
                        {listing.image_urls.map((img: string, i: number) => (
                          <CarouselItem key={i} className="pl-2 sm:pl-4 basis-full flex justify-center items-center">
                            <img 
                              src={img} 
                              alt={`Gallery ${i}`} 
                              onClick={() => setLightboxIndex(i)}
                              className="h-48 sm:h-64 md:h-80 w-auto max-w-full object-contain cursor-pointer hover:scale-105 transition-transform duration-700 drop-shadow-2xl rounded-xl" 
                            />
                          </CarouselItem>
                        ))}
                      </CarouselContent>
                      {listing.image_urls.length > 1 && (
                        <>
                          <CarouselPrevious className="absolute left-0 sm:-left-4 top-1/2 -translate-y-1/2 z-20 bg-white/5 hover:bg-white/10 border-white/10 text-white w-8 h-8 sm:w-10 sm:h-10 backdrop-blur-md" />
                          <CarouselNext className="absolute right-0 sm:-right-4 top-1/2 -translate-y-1/2 z-20 bg-white/5 hover:bg-white/10 border-white/10 text-white w-8 h-8 sm:w-10 sm:h-10 backdrop-blur-md" />
                        </>
                      )}
                    </Carousel>
                  </div>
                </>
              )}

              {/* Ce que l'annonce ne dit pas se règle par la messagerie : un bloc
                  à part, sur toute la largeur, au-dessus de la barre d'actions. */}
              {!isOwner && <AgreementReminder className="w-full mb-8" />}

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 sm:gap-8 pt-8 border-t border-white/10 mt-auto">
                {ownerProfile ? (
                  <div className="flex flex-col">
                    <div className="flex items-center gap-4 w-full sm:w-auto">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-white/20 shrink-0 bg-white/5">
                        {ownerProfile.avatar_url ? (
                          <img src={ownerProfile.avatar_url} alt="avatar" className="w-full h-full object-cover" />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-white/50 text-xs font-medium">{ownerProfile.full_name?.[0] || '?'}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-white/40 font-medium block mb-0.5">{t('modal.published_by')}</span>
                        {demo ? (
                          <span className="text-sm font-medium text-white">{ownerProfile.full_name}</span>
                        ) : (
                          <Link to={`/profile/${ownerProfile.id}`} className="text-sm font-medium text-white hover:text-white/80 transition-colors">
                            {ownerProfile.full_name}
                          </Link>
                        )}
                      </div>
                    </div>
                    
                    {!isOwner && (
                      <button onClick={handleReport} disabled={hasReported} className={`mt-4 flex items-center gap-1.5 text-xs font-light transition-colors w-fit ${hasReported ? 'text-emerald-400' : 'text-white/30 hover:text-red-400'}`}>
                        {hasReported ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                        {hasReported ? t('modal.report_sent') : t('modal.report_content')}
                      </button>
                    )}
                  </div>
                ) : <div className="hidden sm:block" />}

                <div className="flex justify-center w-full sm:w-auto shrink-0">
                  {!signedIn ? (
                    <button onClick={() => navigate('/login')} className="w-fit whitespace-nowrap rounded-full bg-white text-black hover:bg-white/90 h-12 px-8 text-sm font-medium transition-colors shadow-lg shadow-white/10">
                      {t('modal.login_contact')}
                    </button>
                  ) : isOwner ? (
                    <div className="flex gap-3">
                      <button onClick={() => setIsDataRoomOpen(true)} className="w-fit whitespace-nowrap rounded-full bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 h-12 px-6 text-sm font-medium transition-all flex items-center gap-2 shadow-lg">
                        <ShieldCheck size={18} /> Data Room
                      </button>
                      <button onClick={() => onEdit && onEdit(listing)} className="w-fit whitespace-nowrap rounded-full border border-white/20 bg-white/5 text-white hover:bg-white/10 h-12 px-8 text-sm font-light transition-all backdrop-blur-md">
                        {t('modal.edit_info')}
                      </button>
                    </div>
                  ) : !hasFullAccess ? (
                    <div className="flex gap-3 flex-wrap justify-center">
                      <button onClick={goUnlock} className="w-fit whitespace-nowrap h-12 px-8 text-sm font-medium rounded-full bg-primary text-white hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 flex items-center gap-2">
                        <Lock size={16} /> {t('quota.unlock_contact', 'Débloquer et contacter - {{price}}', { price: formatMoney(UNLOCK_PRICE, i18n.language) })}
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-3 flex-wrap justify-center">
                      <button onClick={() => setIsDataRoomOpen(true)} className="w-fit whitespace-nowrap rounded-full bg-[#2b2a2f] border border-white/10 text-white hover:bg-white/10 h-12 px-6 text-sm font-medium transition-all flex items-center gap-2 shadow-lg">
                        <ShieldCheck size={18} className="text-primary" /> Data Room (NDA)
                      </button>
                      <button onClick={() => contact(listing)} className="w-fit whitespace-nowrap h-12 px-8 text-sm font-medium rounded-full bg-white text-black hover:bg-white/90 transition-all shadow-lg shadow-white/20 hover:shadow-white/30 hover:scale-[1.02]">
                        {t('modal.contact_seller')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {lightboxIndex !== null && listing?.image_urls && (
        <div
          key="lightbox"
          className="fixed inset-0 z-[999] bg-black/80 flex items-center justify-center backdrop-blur-xl touch-pan-y"
          onTouchStart={(e) => { const t0 = e.touches[0]; swipeStart.current = { x: t0.clientX, y: t0.clientY, horizontal: null }; }}
          onTouchMove={(e) => {
            const s0 = swipeStart.current;
            if (!s0 || listing.image_urls.length < 2) return;
            const t1 = e.touches[0];
            const dx = t1.clientX - s0.x, dy = t1.clientY - s0.y;
            // On décide du sens du geste au premier mouvement net, puis on s'y tient.
            if (s0.horizontal === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s0.horizontal = Math.abs(dx) > Math.abs(dy);
            if (s0.horizontal) setDragX(dx);
          }}
          onTouchEnd={(e) => {
            const s0 = swipeStart.current; swipeStart.current = null;
            if (!s0?.horizontal) { setDragX(0); return; }
            const dx = e.changedTouches[0].clientX - s0.x;
            if (Math.abs(dx) > 60) stepLightbox(dx < 0 ? 1 : -1);
            setDragX(0);
          }}
        >
          <button onClick={() => setLightboxIndex(null)} className="absolute top-6 right-6 w-12 h-12 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-all z-50">
            <X size={24} />
          </button>
          
          <AnimatePresence initial={false} custom={slideDir} mode="popLayout">
            <motion.img
              key={lightboxIndex}
              src={listing.image_urls[lightboxIndex]}
              alt="Zoom"
              draggable={false}
              custom={slideDir}
              variants={{
                enter: (d: number) => ({ x: d > 0 ? '70vw' : '-70vw', opacity: 0, scale: 0.96 }),
                exit: (d: number) => ({ x: d > 0 ? '-70vw' : '70vw', opacity: 0, scale: 0.96 }),
              }}
              initial="enter"
              animate={{ x: dragX, opacity: 1 - Math.min(Math.abs(dragX) / 600, 0.4), scale: 1 }}
              exit="exit"
              transition={dragX !== 0
                ? { duration: 0 }
                : { x: { type: 'spring', stiffness: 320, damping: 34 }, opacity: { duration: 0.2 }, scale: { duration: 0.25 } }}
              className="max-w-[90vw] max-h-[90vh] object-contain select-none drop-shadow-2xl"
            />
          </AnimatePresence>

          {listing.image_urls.length > 1 && (
            <>
              <button 
                onClick={(e) => { e.stopPropagation(); stepLightbox(-1); }} 
                className="absolute left-4 sm:left-10 w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center bg-white/5 hover:bg-white/20 rounded-full text-white transition-all z-50"
              >
                <ChevronLeft size={32} strokeWidth={1} />
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); stepLightbox(1); }} 
                className="absolute right-4 sm:right-10 w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center bg-white/5 hover:bg-white/20 rounded-full text-white transition-all z-50"
              >
                <ChevronRight size={32} strokeWidth={1} />
              </button>
            </>
          )}

          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 text-white/50 text-sm tracking-widest z-50">
            {lightboxIndex + 1} / {listing.image_urls.length}
          </div>
        </div>
      )}

      <DataRoomPanel
        key="data-room"
        isOpen={dataRoomOpen}
        initialTab={openDataRoom ? 'access' : undefined}
        onClose={() => setIsDataRoomOpen(false)}
        listing={listing}
        user={user}
        demo={demo ? {
          agreement: demo.dataRoom ?? demoAgreement,
          documents: demo.documents,
          onSign: () => {
            if (demo.dataRoom) return; // la visite mène la signature elle-même
            setDemoAgreement('signing');
            setTimeout(() => setDemoAgreement('signed'), 900);
          },
        } : undefined}
      />

      {/* Interface Stripe (déblocage 5 €) affichée directement sur la fiche */}
      {unlockCS && (
        <StripeCheckoutModal
          clientSecret={unlockCS}
          onClose={() => setUnlockCS(null)}
          summary={{
            title: t('pay.unlock_title', 'Débloquer cette annonce'),
            subject: listing?.name ? `« ${listing.name} »` : undefined,
            lines: [
              t('pay.b_unlock_listing_1', "Le dossier complet de l'entreprise : description, chiffre d'affaires, résultat, bail."),
              t('pay.b_unlock_listing_2', 'La messagerie pour écrire directement au vendeur.'),
              t('pay.b_unlock_listing_3', 'Le simulateur de financement et la note sur 100 de cette annonce.'),
            ],
            note: t('pay.one_time', 'Paiement unique, sans abonnement : rien ne sera prélevé ensuite.'),
          }}
        />
      )}

      {/* Report Modal */}
      <AnimatePresence>
        {isReportModalOpen && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsReportModalOpen(false)} />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.95, opacity: 0, y: 20 }} 
              className="lisible relative bg-[#232228] border border-white/15 rounded-[2rem] p-8 max-w-md w-full shadow-2xl overflow-hidden"
            >
              <button onClick={() => setIsReportModalOpen(false)} className="absolute top-4 right-4 p-2 text-white/40 hover:text-white transition-colors rounded-full hover:bg-white/10">
                <X size={18} />
              </button>
              
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 border border-red-500/20">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-light text-white">{t('modal.report_problem', 'Signaler un problème')}</h3>
                  <p className="text-xs text-white/50">{t('modal.on_listing', 'Sur l\'annonce')} {listing.name}</p>
                </div>
              </div>
              
              <div className="space-y-4 relative">
                <textarea 
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  placeholder={t('modal.report_placeholder', 'Décrivez le problème rencontré...')}
                  className="w-full h-32 bg-white/[0.07] border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-red-500/50 transition-all resize-none placeholder:text-white/30"
                  maxLength={1500}
                />
                <div className="absolute bottom-3 right-4 text-[10px] text-white/30">
                  {reportText.split(/\s+/).filter(w => w.length > 0).length} {t('modal.report_words_max', '/ 300 mots max')}
                </div>
              </div>

              <div className="mt-6 flex gap-3">
                <button onClick={() => setIsReportModalOpen(false)} className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white text-sm font-medium transition-all">
                  {t('settings.cancel', 'Annuler')}
                </button>
                <button 
                  onClick={submitReport} 
                  disabled={!reportText.trim()}
                  className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-50 disabled:hover:bg-red-500 text-white text-sm font-medium transition-all shadow-lg shadow-red-500/20"
                >
                  {t('modal.send', 'Envoyer')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </AnimatePresence>
  );
}