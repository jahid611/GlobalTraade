"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { MessageCircle, ShieldCheck, Handshake, CheckCircle2, Search, Zap, Star } from '@/components/icons';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { isPurchaseOfferMessage } from '@/lib/offers';

interface DealTimelineProps {
  listingId?: string;
  projectId?: string;
  buyerId: string;
  sellerId: string;
  messages: any[];
  /** Démonstration (visite de bienvenue) : état de l'accord fourni, aucune requête. */
  ndaSigned?: boolean;
}

const MARKETPLACE_STEPS = ['contact', 'nda', 'offer', 'accepted', 'diligence'] as const;
const PROJECT_STEPS = ['contact', 'interest', 'accepted', 'success'] as const;

export function DealTimeline({ listingId, projectId, buyerId, sellerId, messages, ndaSigned: ndaSignedDemo }: DealTimelineProps) {
  const { t } = useTranslation();
  const [ndaSigned, setNdaSigned] = useState(false);
  const isProject = !!projectId;
  const steps = isProject ? PROJECT_STEPS : MARKETPLACE_STEPS;

  // Projet : la collaboration est réussie quand toutes les tâches du workflow sont terminées.
  const [allTasksDone, setAllTasksDone] = useState(false);

  const demo = ndaSignedDemo !== undefined;
  useEffect(() => {
    if (demo || !isProject || !projectId || !buyerId || !sellerId) return;
    let alive = true;
    supabase
      .from('due_diligence_tasks')
      .select('status')
      .eq('project_id', projectId)
      .eq('buyer_id', buyerId)
      .eq('seller_id', sellerId)
      .then(({ data }) => {
        if (alive) setAllTasksDone(!!data && data.length > 0 && data.every((r) => r.status === 'completed'));
      });
    return () => { alive = false; };
  }, [demo, isProject, projectId, buyerId, sellerId, messages.length]);

  useEffect(() => {
    if (demo) { setNdaSigned(!!ndaSignedDemo); return; }
    if (!listingId || !buyerId || isProject) return;
    
    const checkNda = async () => {
      const { data } = await supabase
        .from('ndas')
        .select('status')
        .eq('listing_id', listingId)
        .eq('buyer_id', buyerId)
        .eq('status', 'signed')
        .maybeSingle();
      
      setNdaSigned(!!data);
    };
    
    checkNda();
  }, [listingId, buyerId, isProject, demo, ndaSignedDemo]);

  const currentStep = useMemo(() => {
    if (isProject) {
      // Intérêt : marque d'intérêt ou proposition de collaboration envoyée.
      // Validé : une proposition de collaboration a été acceptée.
      // Réussi : validé, et toutes les tâches du workflow sont terminées.
      const proposals = messages.filter(m => m.type === 'project_interest' || m.type === 'need_offer');
      const accepted = proposals.some(m => m.metadata?.status === 'accepted');
      if (accepted && allTasksDone) return 'success';
      if (accepted) return 'accepted';
      if (proposals.length > 0) return 'interest';
      return 'contact';
    } else {
      const offerMessages = messages.filter(m => isPurchaseOfferMessage(m));
      const acceptedOffer = offerMessages.find(m => m.metadata?.status === 'accepted');
      
      if (acceptedOffer) return 'diligence';
      if (offerMessages.length > 0) return 'offer';
      if (ndaSigned) return 'nda';
      return 'contact';
    }
  }, [messages, ndaSigned, isProject, allTasksDone]);

  const stepIndex = steps.indexOf(currentStep as any);

  const marketplaceConfig = [
    { key: 'contact',   icon: MessageCircle,  label: t('timeline.contact') || 'Contact' },
    { key: 'nda',       icon: ShieldCheck,    label: t('timeline.nda') || 'NDA' },
    { key: 'offer',     icon: Handshake,      label: t('timeline.offer') || 'Offre' },
    { key: 'accepted',  icon: CheckCircle2,   label: t('timeline.accepted') || 'Accepté' },
    { key: 'diligence', icon: Search,         label: t('timeline.diligence') || 'Diligence' },
  ];

  const projectConfig = [
    { key: 'contact',  icon: MessageCircle, label: t('timeline.contact', 'Contact') },
    { key: 'interest', icon: Zap,           label: t('timeline.interest', 'Intérêt') },
    { key: 'accepted', icon: CheckCircle2,  label: t('timeline.validated', 'Validé') },
    { key: 'success',  icon: Star,          label: t('timeline.success', 'Réussi') },
  ];

  const stepConfig = isProject ? projectConfig : marketplaceConfig;

  return (
    <div className="w-full px-2 py-3">
      <div className="flex items-center justify-between relative">
        {/* Background connector line */}
        <div className="absolute top-[18px] left-[24px] right-[24px] h-[2px] bg-white/10 z-0" />
        
        {/* Active connector line */}
        <motion.div 
          className="absolute top-[18px] left-[24px] h-[2px] bg-gradient-to-r from-primary to-primary/60 z-[1]"
          initial={{ width: '0%' }}
          animate={{ width: `${(stepIndex / (steps.length - 1)) * 100}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          style={{ maxWidth: 'calc(100% - 48px)' }}
        />

        {stepConfig.map((step, idx) => {
          const isCompleted = idx < stepIndex;
          const isActive = idx === stepIndex;
          const Icon = step.icon;

          return (
            <div key={step.key} className="flex flex-col items-center z-10 relative" style={{ width: `${100 / steps.length}%` }}>
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: idx * 0.1, duration: 0.3 }}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 ${
                  isCompleted
                    ? 'bg-primary text-white shadow-lg shadow-primary/30'
                    : isActive
                      ? 'bg-[#0B0B0C] text-primary border-2 border-primary shadow-lg shadow-primary/20'
                      : 'bg-[#0B0B0C] text-white/30 border border-white/10'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={isCompleted || isActive ? 2 : 1.5} />
              </motion.div>
              
              <span className={`text-[9px] mt-1.5 text-center leading-tight font-medium uppercase tracking-wider max-w-[60px] ${
                isCompleted
                  ? 'text-primary'
                  : isActive
                    ? 'text-white'
                    : 'text-white/30'
              }`}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}