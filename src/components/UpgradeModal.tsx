"use client";

import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, Trash } from '@/components/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { PublicationQuota } from '@/services/planService';

// Modal invitant à passer à une formule supérieure (limite de publications atteinte, etc.).
// Avec `quota`, il dit exactement ce qui occupe les places (annonces de vente,
// projets, recherches de repreneur comptent ensemble) et mène à la bonne page
// pour en libérer une.
export function UpgradeModal({
  isOpen, onClose, title, message, ctaLabel, quota,
}: {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  ctaLabel?: string;
  quota?: PublicationQuota;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const parts = quota ? [
    quota.parts.listings > 0 && t('upgrade.part_listings', { count: quota.parts.listings, defaultValue_one: '{{count}} annonce de vente', defaultValue_other: '{{count}} annonces de vente' }),
    quota.parts.projects > 0 && t('upgrade.part_projects', { count: quota.parts.projects, defaultValue_one: '{{count}} projet', defaultValue_other: '{{count}} projets' }),
    quota.parts.searchAds > 0 && t('upgrade.part_search', { count: quota.parts.searchAds, defaultValue_one: '{{count}} recherche de repreneur', defaultValue_other: '{{count}} recherches de repreneur' }),
  ].filter(Boolean) as string[] : [];
  const shownTitle = title || (quota ? t('upgrade.quota_title', 'Limite de publications atteinte') : t('upgrade.title', 'Limite atteinte'));
  const shownMessage = message || (quota
    ? t('upgrade.quota_message', { count: quota.limit, defaultValue_one: 'Votre formule permet {{count}} publication active à la fois. Les annonces de vente, les projets et les recherches de repreneur sont comptés ensemble.', defaultValue_other: 'Votre formule permet {{count}} publications actives à la fois. Les annonces de vente, les projets et les recherches de repreneur sont comptés ensemble.' })
    : t('upgrade.message', 'Vous avez atteint votre nombre d\'annonces actives. Passez en Business pour publier sans limite.'));
  const shownCta = ctaLabel || (quota?.plan === 'free' ? t('upgrade.cta_pro', 'Passer en Pro') : t('upgrade.cta', 'Passer en Business'));
  // Libérer une place : là où se trouve ce qui est déjà publié
  const manage = !quota || quota.parts.listings > 0
    ? { label: t('upgrade.delete_listing', 'Supprimer une annonce'), go: () => navigate('/dashboard', { state: { tab: 'listings' } }) }
    : quota.parts.projects > 0
      ? { label: t('upgrade.manage_project', 'Gérer mon projet'), go: () => navigate('/projects') }
      : { label: t('upgrade.manage_search', 'Gérer ma recherche'), go: () => navigate('/marketplace') };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={onClose} />
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0, y: 20 }}
            transition={{ type: 'spring', damping: 26 }}
            className="relative w-full max-w-sm liquid-glass-heavy border border-white/15 rounded-[2rem] p-8 text-center shadow-2xl overflow-hidden"
          >
            <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors">
              <X className="w-4 h-4" />
            </button>

            {/* Halo */}
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-48 h-48 bg-primary/20 blur-[70px] rounded-full pointer-events-none" />

            <div className="relative">
              {/* Globi triste : la limite est atteinte */}
              <img
                src="/mascot/globi-pleure.png"
                alt=""
                aria-hidden="true"
                width={112}
                height={112}
                className="w-28 h-28 object-contain mx-auto mb-5 drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]"
              />
              <h3 className="text-xl font-light text-white mb-3">
                {shownTitle}
              </h3>
              <p className={`text-sm text-white/50 font-light leading-relaxed ${parts.length ? 'mb-4' : 'mb-8'}`}>
                {shownMessage}
              </p>
              {parts.length > 0 && (
                <p className="text-sm text-white/80 mb-8 rounded-2xl bg-white/[0.05] border border-white/10 px-4 py-2.5">
                  {t('upgrade.already', 'Déjà publié :')} <span className="font-medium text-white">{parts.join(', ')}</span>
                </p>
              )}
              <button
                onClick={() => { onClose(); navigate('/payment'); }}
                className="w-full h-12 rounded-full bg-primary hover:opacity-90 text-white font-medium text-sm flex items-center justify-center gap-2 transition-opacity "
              >
                {shownCta} <ArrowRight className="w-4 h-4" />
              </button>
              {/* Autre solution : libérer une place en supprimant une annonce (tableau de bord, « Mes annonces ») */}
              <button
                onClick={() => { onClose(); manage.go(); }}
                className="mt-3 w-full h-12 rounded-full liquid-btn text-white/90 font-medium text-sm flex items-center justify-center gap-2"
              >
                {(!quota || quota.parts.listings > 0) && <Trash className="w-4 h-4" />} {manage.label}
              </button>
              <button onClick={onClose} className="mt-3 text-xs text-white/40 hover:text-white transition-colors">
                {t('upgrade.later', 'Plus tard')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
