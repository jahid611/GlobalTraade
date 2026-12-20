import React, { useRef } from 'react';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '@/hooks/use-mobile';
import { FavoriteHeart } from '@/components/FavoriteHeart';
import { X } from '@/components/icons';
import type { Listing } from '@/types/domain';
import { ListingDetails, type ListingDemo } from '@/components/listing/ListingDetails';
import { useListingFavorite } from '@/components/listing/useListingFavorite';
import { UnlockCelebration } from '@/components/listing/UnlockCelebration';

export type { ListingDemo } from '@/components/listing/ListingDetails';

// La fiche d'une annonce ouverte par-dessus la carte 3D : une fenêtre (une
// feuille glissante sur téléphone). Son contenu est partagé avec la page de
// l'annonce (/annonce/:id) : voir src/components/listing/ListingDetails.tsx.

interface BusinessModalProps {
  listing: Listing | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

export function BusinessModal({ listing, user, onContact, onClose, onEdit, celebrate, openDataRoom, demo }: BusinessModalProps) {
  const isMobile = useIsMobile();
  const { t } = useTranslation();
  const favorite = useListingFavorite(listing?.id, !!demo);
  const dragControls = useDragControls();
  // Glisser-pour-fermer depuis n'importe où dans la fiche (façon sheet iOS) :
  // le drag ne démarre que si le contenu est en HAUT du scroll et que le doigt
  // descend — sinon le défilement normal reste possible.
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const dismissing = useRef(false);

  if (!listing) return null;
  const isOwner = user && listing.owner_id === user.id;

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
          role="dialog"
          aria-modal="true"
          aria-label={listing.name}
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
          <UnlockCelebration play={!!celebrate} listingId={listing.id} />

          {/* Poignée native iOS */}
          <div className="w-full flex justify-center pt-3 pb-5 sm:hidden shrink-0 touch-none cursor-grab absolute top-0 z-20" onPointerDown={(e) => dragControls.start(e)}>
            <div className="w-10 h-1.5 bg-white/30 rounded-full" />
          </div>

          <div className="sm:hidden absolute top-4 right-4 z-30 flex items-center gap-2">
            {!isOwner && (
              <button onClick={favorite.onToggle} aria-pressed={favorite.isFavorite} aria-label={(favorite.isFavorite ? t('card.unfavorite', 'Retirer des favoris') : t('card.favorite', 'Ajouter aux favoris')) as string} className={`p-2 rounded-full transition-colors flex items-center justify-center shadow-lg ${favorite.isFavorite ? 'bg-pink-400/15 border border-pink-400/40' : 'bg-white/5 border border-white/10 text-white/80'}`}>
                <FavoriteHeart active={favorite.isFavorite} size={20} />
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
            <ListingDetails
              listing={listing}
              user={user}
              layout="modal"
              favorite={favorite}
              onClose={onClose}
              onContact={onContact}
              onEdit={onEdit}
              openDataRoom={openDataRoom}
              demo={demo}
            />
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

export default BusinessModal;
