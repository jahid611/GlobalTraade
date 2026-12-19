"use client";

import React, { useState, useEffect, useRef } from 'react';
import { AgreementReminder } from '@/components/AgreementReminder';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, X, MessageCircle, Handshake, Check, XCircle, Trash2, Download } from '@/components/icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { showSuccess, showError } from '@/utils/toast';
import { generateLOI } from '@/utils/loiGenerator';
import { supabase } from '@/integrations/supabase/client';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import { format, isToday, isYesterday } from 'date-fns';
import { useIsMobile } from '@/hooks/use-mobile';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { checkContactQuota } from '@/services/quotaService';
import { DealTimeline } from '@/components/DealTimeline';
import type { ChatMessage, OfferMetadata } from '@/types/domain';
import { OfferCard } from '@/components/messaging/OfferCard';
import { OFFER_MIN_PCT, OFFER_MAX_PCT, isOfferMessage } from '@/lib/offers';
import { formatMoney } from '@/lib/markets';
import { dateLocaleFor } from '@/lib/dateLocale';

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  listing: Record<string, any> | null;
  user: { id: string; user_metadata?: Record<string, any>; [key: string]: any } | null;
  initialNeed?: { id: string; title?: string; [key: string]: unknown };
  /**
   * Conversation de démonstration (visite de bienvenue) : le panneau s'affiche
   * tel quel, mais AUCUNE requête n'est faite (lecture, envoi, temps réel,
   * marquage lu, quota de prise de contact, accord) ; messages, saisie et
   * « en train d'écrire » viennent de la visite. Absent : comportement habituel,
   * strictement inchangé.
   */
  demo?: ChatDemo;
}

export interface ChatDemo {
  /** l'interlocuteur affiché en tête */
  contact: { id: string; full_name: string; avatar_url: string | null };
  /** messages déjà envoyés (is_read : coches de lecture) */
  messages: { id: string; listing_id: string; sender_id: string; receiver_id: string; content: string; created_at: string; is_read?: boolean }[];
  /** le texte en cours de saisie dans le champ */
  draft: string;
  /** le bouton d'envoi est pressé */
  sending?: boolean;
  /** l'interlocuteur est en train d'écrire */
  typing?: boolean;
  /** accord de confidentialité signé (frise de l'affaire) */
  ndaSigned?: boolean;
}

/** Coches d'envoi : une à l'envoi, deux colorées une fois lu. */
function ReadTicks({ read }: { read: boolean }) {
  return (
    <span className={`relative inline-flex items-center ml-1 align-middle transition-colors duration-300 ${read ? 'text-sky-300' : 'text-white/60'}`} aria-label={read ? 'Lu' : 'Envoyé'}>
      <Check className="w-3 h-3" strokeWidth={2.5} />
      <motion.span
        className="absolute left-[5px] top-0 inline-flex"
        initial={false}
        animate={{ opacity: read ? 1 : 0, x: read ? 0 : -3 }}
        transition={{ duration: 0.25 }}
      >
        <Check className="w-3 h-3" strokeWidth={2.5} />
      </motion.span>
      <span className="w-[5px]" />
    </span>
  );
}

export function ChatPanel({ isOpen, onClose, listing, user, initialNeed, demo }: ChatPanelProps) {
  useScrollLock(isOpen);
  const isMobile = useIsMobile();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Record<string, any>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newMessage, setNewMessage] = useState("");
  const [contactProfile, setContactProfile] = useState<Record<string, any> | null>(null);
  const [otherUserOnline, setOtherUserOnline] = useState(false);
  
  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerConditions, setOfferConditions] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [loanPct, setLoanPct] = useState(50); // part emprunt, le reste = fonds propres
  const [offerToEdit, setOfferToEdit] = useState<Record<string, any> | null>(null);
  const [isSendingOffer, setIsSendingOffer] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Démonstration : tout vient de la visite, rien n'est lu ni écrit.
  const isDemo = !!demo;
  const shownMessages = (demo ? demo.messages : messages) as typeof messages;
  const shownLoading = demo ? false : isLoading;
  const shownProfile = demo ? demo.contact : contactProfile;
  const shownDraft = demo ? demo.draft : newMessage;
  const demoTyping = !!demo?.typing;
  // Démonstration : le champ suit la fin du texte qui s'écrit tout seul.
  const draftRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isDemo && draftRef.current) draftRef.current.scrollLeft = draftRef.current.scrollWidth;
  }, [isDemo, shownDraft]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [shownMessages.length, shownLoading, demoTyping]);

  useEffect(() => {
    if (isOpen && initialNeed) {
      setIsOfferModalOpen(true);
    }
  }, [isOpen, initialNeed]);

  const loadedFor = useRef<string | null>(null);
  const fetchMessages = React.useCallback(async () => {
    if (!listing?.id || !user?.id) return;
    // Squelette de chargement à la première ouverture du fil seulement : les
    // rechargements suivants (message reçu, envoyé) se font sans rien masquer.
    const firstLoad = loadedFor.current !== listing.id;
    if (firstLoad) setIsLoading(true);
    
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('listing_id', listing.id)
      .order('created_at', { ascending: true });
      
    if (error) {
      console.error("Error fetching messages:", error);
      setIsLoading(false);
      return;
    }

    if (data) {
      const ownerId = String(listing.owner_id);
      const currentUserId = String(user.id);

      const filtered = data.filter(m => {
        const sId = String(m.sender_id);
        const rId = String(m.receiver_id);
        const isFromMe = sId === currentUserId && rId === ownerId;
        const isToMe = sId === ownerId && rId === currentUserId;
        return isFromMe || isToMe;
      });

      const unreadMsgs = filtered.filter(m => String(m.receiver_id) === currentUserId && !m.is_read);
      if (unreadMsgs.length > 0) {
        supabase.from('messages')
          .update({ is_read: true })
          .in('id', unreadMsgs.map(m => m.id))
          .then();
      }

      setMessages(prev => {
        // Un message déjà affiché garde sa clé d'affichage ; un envoi en cours
        // passe la sienne au message enregistré : pas de ré-animation.
        const known = new Map(prev.map(m => [String(m.id), m.client_key]));
        const optimistic = prev.filter(m => String(m.id).startsWith('temp-'));
        const matched = new Set<string>();
        const merged = filtered.map(dm => {
          if (known.has(String(dm.id))) {
            const key = known.get(String(dm.id));
            return key ? { ...dm, client_key: key } : dm;
          }
          const om = optimistic.find(o => !matched.has(String(o.id)) && o.content === dm.content && String(o.sender_id) === String(dm.sender_id));
          if (!om) return dm;
          matched.add(String(om.id));
          return { ...dm, client_key: om.client_key || String(om.id) };
        });
        const stillOptimistic = optimistic.filter(o => !matched.has(String(o.id)));
        return [...merged, ...stillOptimistic].sort((a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
      });
      loadedFor.current = listing.id;
    }
    setIsLoading(false);
  }, [listing?.id, listing?.owner_id, user?.id]);

  const fetchRef = useRef(fetchMessages);
  useEffect(() => { fetchRef.current = fetchMessages; }, [fetchMessages]);

  useEffect(() => {
    if (isDemo || !isOpen || !listing?.id || !user?.id) return;
    
    fetchRef.current();
    
    const channel = supabase
      .channel(`chat_panel_${listing.id}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages', 
        filter: `listing_id=eq.${listing.id}` 
      }, () => {
        fetchRef.current();
      })
      .on('postgres_changes', { 
        event: 'DELETE', 
        schema: 'public', 
        table: 'messages', 
        filter: `listing_id=eq.${listing.id}` 
      }, () => {
        fetchRef.current();
      })
      // Changement de statut d'une offre (acceptée / refusée / modifiée) : on
      // applique la ligne reçue sans recharger tout le fil.
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `listing_id=eq.${listing.id}`
      }, (payload) => {
        const updated = payload.new as Record<string, any>;
        if (!updated?.id) return;
        setMessages(prev => prev.map(m => m.id === updated.id ? { ...m, ...updated } : m));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [isDemo, isOpen, listing?.id, user?.id]);

  useEffect(() => {
    if (isDemo || !isOpen || !listing) return;
    const getProfile = async () => {
      const { data } = await supabase.from('safe_profiles').select('*').eq('id', listing.owner_id).single();
      if (data) { 
        setContactProfile(data); 
        setOtherUserOnline(new Date().getTime() - new Date(data.updated_at).getTime() < 300000); 
      }
    };
    getProfile();
  }, [isDemo, isOpen, listing?.id, listing?.owner_id]);

  // Messagerie par formule : gratuit = annonce débloquée (5 €) uniquement ;
  // Pro = 20 nouvelles conversations/mois ; Business = illimité.
  // La règle vaut pour TOUT premier envoi de la conversation : message texte
  // comme offre. Renvoie false (et redirige vers les formules) si c'est refusé.
  const ensureCanInitiate = async (): Promise<boolean> => {
    if (!user || !listing) return false;
    const quota = await checkContactQuota(user.id, String(listing.owner_id),
      listing.id ? { targetType: 'listing', targetId: String(listing.id) } : null);
    if (quota.allowed) return true;
    if (quota.reason === 'locked' && listing.id) {
      showError(t('quota.msg_locked', 'La messagerie est réservée aux annonces débloquées (5 €) et aux formules Pro et Business.'));
      navigate(`/payment?unlock=listing:${listing.id}&name=${encodeURIComponent(listing.name || '')}`);
    } else if (quota.reason === 'locked') {
      showError(t('quota.msg_locked_generic', 'La messagerie est réservée aux formules Pro et Business.'));
      navigate('/payment');
    } else {
      showError(t('quota.contacts_reached', 'Limite de nouvelles prises de contact atteinte ce mois-ci. Passez Business pour contacter sans limite.'));
      navigate('/payment');
    }
    return false;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo) return; // la visite écrit et envoie elle-même
    if (!newMessage.trim() || !user || !listing) return;

    const isFirstMessage = messages.filter(m => !String(m.id).startsWith('temp-')).length === 0;
    if (isFirstMessage && !(await ensureCanInitiate())) return;

    const content = newMessage.trim();
    setNewMessage("");

    const tempId = `temp-${Date.now()}`;
    const tempMsg = {
      id: tempId,
      client_key: tempId,
      listing_id: listing.id,
      sender_id: user.id,
      receiver_id: listing.owner_id,
      content,
      created_at: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, tempMsg]);

    const { data, error } = await supabase.from('messages')
      .insert([{ listing_id: listing.id, sender_id: user.id, receiver_id: listing.owner_id, content }])
      .select().single();
      
    if (error) {
      console.error("Insert error:", error);
      showError(t('msg.error'));
      setMessages(prev => prev.filter(m => m.id !== tempId));
    } else if (data) {
      setMessages(prev => prev.some(m => m.id === data.id)
        ? prev.filter(m => m.id !== tempId)
        : prev.map(m => m.id === tempId ? { ...data, client_key: tempId } : m));
    }
  };

  // Son propre message : réellement retiré. Un message reçu : masqué pour soi.
  const handleDeleteMessage = async (msgId: string) => {
    if (demo) return;
    const target = messages.find(m => m.id === msgId);
    setMessages(prev => prev.filter(m => m.id !== msgId));
    const mine = !target || target.sender_id === user?.id;
    const { data, error } = mine
      ? await supabase.from('messages').delete().eq('id', msgId).select('id')
      : await supabase.rpc('hide_message', { p_id: msgId });
    const nothingDone = mine ? !data || (data as unknown[]).length === 0 : false;
    if (error || nothingDone) {
      showError(nothingDone ? t('msg.delete_refused', 'Ce message ne peut pas être supprimé (une offre acceptée reste dans la conversation).') : t('msg.error'));
      fetchRef.current();
    }
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerAmount.trim() || !listing || !user) return;
    
    // Montant numérique sauf pour un besoin non financier (ex. « 10h/semaine »)
    const amount = (initialNeed && initialNeed.type !== 'financial')
      ? offerAmount
      : Number(String(offerAmount).replace(/\D/g, ''));
    if (initialNeed?.type === 'financial' && (isNaN(amount as number) || (amount as number) <= 0)) return;

    // Cohérence d'une offre sur une entreprise : entre 60 % et 110 % du prix demandé
    if (!initialNeed && listing.price > 0 && typeof amount === 'number') {
      const min = Math.round(listing.price * OFFER_MIN_PCT);
      const max = Math.round(listing.price * OFFER_MAX_PCT);
      if (amount < min || amount > max) {
        showError(t('msg.offer_out_of_range', "L'offre doit être comprise entre {{min}} % et {{max}} % du prix demandé.", { min: Math.round(OFFER_MIN_PCT * 100), max: Math.round(OFFER_MAX_PCT * 100) }));
        return;
      }
    }

    const content = initialNeed ? `PROPOSITION AIDE: ${amount}` : `OFFRE: ${amount}€`;
    let metadata: OfferMetadata = { amount, status: 'pending' };

    if (initialNeed) {
      metadata = {
        ...metadata,
        need_id: initialNeed.id,
        need_title: initialNeed.title,
        conditions: offerConditions,
        message: offerMessage
      };
    } else {
      metadata = {
        ...metadata,
        financing: { loan: loanPct, equity: 100 - loanPct }
      };
    }

    const type = initialNeed ? 'need_offer' : 'offer';

    if (isSendingOffer) return;

    if (offerToEdit) {
      const previousMessages = messages;
      setIsSendingOffer(true);
      setMessages(messages.map(m => m.id === offerToEdit.id ? { ...m, content, metadata } : m));

      const { error } = await supabase.from('messages').update({ content, metadata }).eq('id', offerToEdit.id);
      setIsSendingOffer(false);
      if (error) {
        console.error("Offer update error:", error);
        setMessages(previousMessages);
        showError(t('msg.error'));
        return;
      }
      setIsOfferModalOpen(false);
      setOfferToEdit(null);
      setOfferAmount("");
      setOfferConditions("");
      setOfferMessage("");
      showSuccess(t('needs.toast_sent', 'Proposition envoyée avec succès.'));
      return;
    }

    // Même règle que pour le premier message texte : un compte gratuit ne peut
    // pas ouvrir une conversation par une offre sur une annonce non débloquée.
    const isFirstMessage = messages.filter(m => !String(m.id).startsWith('temp-')).length === 0;
    setIsSendingOffer(true);
    if (isFirstMessage && !(await ensureCanInitiate())) {
      setIsSendingOffer(false);
      return;
    }

    const offerTempId = `temp-${Date.now()}`;
    const tempMsg = {
      id: offerTempId,
      client_key: offerTempId,
      listing_id: listing.id,
      sender_id: user.id,
      receiver_id: listing.owner_id,
      content,
      type,
      metadata,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, tempMsg]);

    const { data, error } = await supabase.from('messages')
      .insert([{ listing_id: listing.id, sender_id: user.id, receiver_id: listing.owner_id, content, type, metadata }])
      .select().single();
    setIsSendingOffer(false);

    // Le succès n'est annoncé qu'une fois l'offre réellement enregistrée ; en
    // cas d'échec la fenêtre reste ouverte avec la saisie, pour réessayer.
    if (error || !data) {
      console.error("Offer insert error:", error);
      setMessages(prev => prev.filter(m => m.id !== tempMsg.id));
      showError(t('msg.error'));
      return;
    }

    setMessages(prev => prev.some(m => m.id === data.id)
      ? prev.filter(m => m.id !== tempMsg.id)
      : prev.map(m => m.id === tempMsg.id ? { ...data, client_key: offerTempId } : m));
    setIsOfferModalOpen(false);
    setOfferAmount("");
    setOfferConditions("");
    setOfferMessage("");
    showSuccess(t('needs.toast_sent', 'Proposition envoyée avec succès.'));
  };

  const handleDeleteOffer = async (msg: Record<string, any>) => {
    const previousMessages = messages;
    const optimMsgs = messages.filter(m => m.id !== msg.id);
    setMessages(optimMsgs);
    const { error } = await supabase.from('messages').delete().eq('id', msg.id);
    if (error) {
      setMessages(previousMessages);
      showError(t('msg.error'));
      return;
    }
    showSuccess(t('msg.offer_deleted_success'));
  };

  const handleOfferAction = async (msg: Record<string, any>, newStatus: string) => {
    if (!user) return;
    const newMetadata = { ...(msg.metadata || {}), status: newStatus };
    
    const optimMsgs = messages.map(m => m.id === msg.id ? { ...m, metadata: newMetadata } : m);
    setMessages(optimMsgs);

    const { error } = await supabase.from('messages')
      .update({ metadata: newMetadata })
      .eq('id', msg.id);

    if (!error) {
      if (newStatus === 'accepted') showSuccess(t('msg.offer_accepted_success'));
      if (newStatus === 'declined') showSuccess(t('msg.offer_declined_success'));
    } else {
      showError(t('msg.error'));
    }
  };

  const dateLocale = dateLocaleFor(i18n.language);

  const formatMessageDate = (date: string) => {
    const d = new Date(date);
    if (isToday(d)) return t('msg.today');
    if (isYesterday(d)) return t('msg.yesterday');
    return format(d, 'd MMM', { locale: dateLocale });
  };

  const renderOfferCard = (msg: ChatMessage, isMine: boolean) => (
    <OfferCard
      msg={msg}
      isMine={isMine}
      contactName={contactProfile?.full_name || t('msg.seller')}
      loi={{
        buyerName: isMine ? (user?.user_metadata?.full_name || 'Acheteur') : (contactProfile?.full_name || 'Vendeur'),
        sellerName: isMine ? (contactProfile?.full_name || 'Vendeur') : (user?.user_metadata?.full_name || 'Acheteur'),
        listingName: listing?.name || 'N/A',
      }}
      onOfferAction={handleOfferAction}
      pendingMineSlot={
        <div className="flex gap-2">
          <button onClick={() => handleDeleteOffer(msg)} className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-red-500/10 border border-white/10 hover:border-red-500/20 text-white/50 hover:text-red-500 text-xs font-medium transition-all flex items-center justify-center gap-2">
            <Trash2 size={14} /> {t('msg.offer_delete', "Retirer l'offre")}
          </button>
        </div>
      }
    />
  );

  return (
    <>
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex pointer-events-none justify-start">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={`absolute inset-0 bg-black/60 pointer-events-auto${isDemo ? '' : ' backdrop-blur-sm'}`} onClick={onClose} />
          
          <motion.div
            initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300, mass: 0.8 }}
            // démonstration : fond opaque, pas de flou qui glisse avec le panneau
            className={`relative w-full sm:w-[450px] h-full ${isDemo ? 'bg-[#2b2a2f]' : 'liquid-glass-heavy bg-[#2b2a2f]/90'} pointer-events-auto flex flex-col overflow-hidden !shadow-none border-r border-white/10 text-white`}
            data-tour={isDemo ? 'chat' : undefined}
          >
            <div className="h-[12vh] min-h-[80px] px-[6vw] sm:px-8 border-none flex items-center justify-between shrink-0 bg-transparent">
              <div className="flex items-center gap-[3vw] sm:gap-4">
                <Avatar className="h-[10vw] sm:h-12 w-[10vw] sm:w-12 border-none bg-white/10">
                  <AvatarImage src={shownProfile?.avatar_url ?? undefined} className="object-cover" />
                  <AvatarFallback className="bg-transparent text-white/80 font-light text-lg">{shownProfile?.full_name?.[0]}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col">
                  <h3 className="text-[clamp(1rem,1.2vw,1.125rem)] font-light text-white leading-tight">{shownProfile?.full_name || t('msg.seller')}</h3>
                  <span className="text-[clamp(8px,1vw,9px)] text-primary uppercase tracking-[0.1em] font-medium truncate max-w-[200px] mt-0.5">{listing?.name}</span>
                </div>
              </div>
              <button onClick={onClose} className="w-10 h-10 flex items-center justify-center rounded-full liquid-glass bg-white/10 hover:bg-white/20 text-white border-none !shadow-none transition-colors"><X className="w-5 h-5" strokeWidth={1.5} /></button>
            </div>

            <div className={`flex-1 overflow-y-auto px-[4vw] sm:px-6 py-[2vh] space-y-[2vh] custom-scrollbar${isDemo ? ' flex flex-col' : ''}`}>
              {/* démonstration : la conversation se pose en bas, près du champ */}
              {isDemo && shownMessages.length > 0 && <div aria-hidden="true" className="flex-1" />}
              {shownLoading ? (
                <div className="flex flex-col gap-4 p-4 mt-8">
                  <Skeleton className="h-20 w-[80%] rounded-2xl bg-white/10" />
                  <Skeleton className="h-16 w-[70%] rounded-2xl bg-white/10 ml-auto" />
                  <Skeleton className="h-24 w-[60%] rounded-2xl bg-white/10" />
                </div>
              ) : shownMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4 opacity-80 mt-[5vh]">
                  <div className="w-16 h-16 rounded-full liquid-glass bg-white/10 border-none flex items-center justify-center mb-4 !shadow-none">
                    <MessageCircle className="w-6 h-6 text-white" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-sm font-medium text-white mb-2">{t('msg.new_conv')}</h3>
                  <p className="text-xs font-light text-white/50 leading-relaxed max-w-[250px]">
                    {t('msg.new_conv_desc')}
                  </p>
                </div>
              ) : (
                <>
                  {listing && <AgreementReminder variant="banner" defaultOpen={shownMessages.length === 0} className="mb-3" />}
                  {shownMessages.length > 0 && listing && (
                    <div className="mb-2">
                      <DealTimeline
                        listingId={listing.id}
                        buyerId={user?.id || ''}
                        sellerId={listing.owner_id}
                        messages={shownMessages}
                        ndaSigned={demo ? !!demo.ndaSigned : undefined}
                      />
                    </div>
                  )}
                  {shownMessages.map((msg, i) => {
                    const isMine = msg.sender_id === user?.id;
                    const isOffer = isOfferMessage(msg);
                    const showDate = i === 0 || formatMessageDate(msg.created_at) !== formatMessageDate(shownMessages[i-1].created_at);
                    
                    return (
                      <React.Fragment key={msg.client_key || msg.id}>
                        {showDate && (
                          <div className="text-center my-[3vh]">
                            <span className="text-[9px] uppercase tracking-[0.2em] text-white/80 font-light liquid-glass bg-white/10 border-none px-3 py-1 rounded-full">{formatMessageDate(msg.created_at)}</span>
                          </div>
                        )}
                        
                        {isOffer ? (
                          <div className="w-full flex justify-center my-8">
                            {renderOfferCard(msg as unknown as ChatMessage, isMine)}
                          </div>
                        ) : (
                          <motion.div 
                            initial={{ opacity: 0, y: 15, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-full my-2 group/msg`}
                          >
                            <div className="flex items-center gap-2">
                              {isMine && (
                                <button onClick={() => handleDeleteMessage(msg.id)} className="opacity-0 group-hover/msg:opacity-100 p-1.5 text-white/40 hover:text-red-400 transition-all shrink-0" title="Supprimer le message">
                                  <Trash2 size={14} />
                                </button>
                              )}
                              <div className={`px-5 py-3 rounded-2xl text-[15px] font-light leading-relaxed max-w-[85%] sm:max-w-[75%] shadow-sm ${
                                isMine 
                                  ? 'bg-gradient-to-br from-primary/90 to-primary text-white rounded-tr-sm' 
                                  : 'liquid-glass bg-white/[0.04] text-white/90 border border-white/5 rounded-tl-sm'
                              }`}>
                                {msg.content}
                                <div className={`text-[9px] mt-1.5 tabular-nums ${isMine ? 'text-white/60 text-right' : 'text-white/40 text-left'}`}>
                                  {format(new Date(msg.created_at), 'HH:mm')}
                                  {isDemo && isMine && <ReadTicks read={!!msg.is_read} />}
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  <AnimatePresence>
                    {demoTyping && (
                      <motion.div
                        key="typing"
                        initial={{ opacity: 0, y: 10, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                        className="flex items-center gap-2 my-2 origin-bottom-left"
                        aria-label={t('msg.typing', "{{name}} est en train d'écrire", { name: shownProfile?.full_name || t('msg.seller') })}
                      >
                        <div className="liquid-glass bg-white/[0.04] border border-white/5 rounded-2xl rounded-tl-sm px-4 py-3.5 flex items-center gap-1.5">
                          {[0, 1, 2].map((d) => (
                            <motion.span
                              key={d}
                              className="block w-1.5 h-1.5 rounded-full bg-white/70"
                              animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
                              transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15, ease: 'easeInOut' }}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-white/45 font-light">{t('msg.typing_short', "écrit…")}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
              <div ref={messagesEndRef} className="h-4" />
            </div>

            <div className="p-4 sm:p-6 shrink-0 bg-transparent">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => { if (demo) return; if (!initialNeed && listing?.price > 0 && !offerAmount) setOfferAmount(String(listing.price)); setLoanPct(50); setIsOfferModalOpen(true); }}
                  className="shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl liquid-glass bg-white/[0.02] border border-white/10 hover:bg-primary/10 hover:border-primary/50 text-primary transition-all shadow-md"
                  title={t('msg.make_offer')}
                >
                  <Handshake className="w-5 h-5" />
                </button>
                <form onSubmit={handleSend} className="flex-1 flex items-center liquid-glass bg-white/[0.02] border border-white/10 rounded-2xl p-2 shadow-lg">
                  <input 
                    type="text" 
                    value={shownDraft} 
                    onChange={(e) => setNewMessage(e.target.value)} 
                    readOnly={isDemo}
                    ref={draftRef}
                    placeholder={t('msg.placeholder_short')} 
                    className="flex-1 bg-transparent border-none px-4 py-2 text-[15px] text-white focus:outline-none transition-all font-light placeholder:text-white/30" 
                  />
                  <button 
                    type="submit" 
                    disabled={!shownDraft.trim()} 
                    className={`w-10 h-10 flex items-center justify-center rounded-xl bg-primary text-white disabled:opacity-30 disabled:bg-white/10 disabled:text-white/30 transition-all hover:scale-105 active:scale-95${demo?.sending ? ' !scale-90' : ''}`}
                  >
                    <Send className="w-4 h-4 ml-0.5" />
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>

    <AnimatePresence>
      {isOfferModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-[#2b2a2f]/80 backdrop-blur-md">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0" onClick={() => { setIsOfferModalOpen(false); setOfferToEdit(null); setOfferAmount(""); setOfferConditions(""); setOfferMessage(""); }} />
          <motion.div initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }} className="relative liquid-glass border border-white/10 rounded-[2rem] p-8 max-w-sm w-full text-left shadow-2xl z-10 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex justify-between items-start mb-8">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/20 text-primary flex items-center justify-center shadow-inner">
                  <Handshake className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-light text-white tracking-tight">{initialNeed ? t('needs.offer_modal_title', 'Soumettre une proposition') : t('msg.offer_title')}</h3>
                  <p className="text-xs text-white/50">{initialNeed ? initialNeed.title : listing?.name}</p>
                </div>
              </div>
              <button onClick={() => { setIsOfferModalOpen(false); setOfferToEdit(null); setOfferAmount(""); setOfferConditions(""); setOfferMessage(""); }} className="text-white/50 hover:text-white transition-colors p-1 bg-white/5 rounded-full hover:bg-white/10">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleSendOffer} className="space-y-6">
              {(!initialNeed && listing?.price > 0) ? (
                (() => {
                  const price = Number(listing.price);
                  const min = Math.round(price * OFFER_MIN_PCT);
                  const max = Math.round(price * OFFER_MAX_PCT);
                  const amount = Number(String(offerAmount).replace(/\D/g, '')) || 0;
                  const pct = Math.round((amount / price) * 100);
                  const fmt = (v: number) => formatMoney(v, i18n.language);
                  return (
                    <div>
                      <label className="flex items-center justify-between text-[10px] uppercase tracking-widest text-white/50 mb-3 font-medium">
                        <span>{t('msg.offer_amount')}</span>
                        <span className="text-primary tabular-nums">{pct}% du prix</span>
                      </label>
                      <div className="text-3xl font-light text-white tabular-nums mb-4 text-center">{fmt(amount)}</div>
                      <input
                        type="range" min={min} max={max} step={Math.max(500, Math.round(price / 200))}
                        value={Math.min(max, Math.max(min, amount))}
                        onChange={(e) => setOfferAmount(e.target.value)}
                        className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/10 accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
                      />
                      <div className="flex justify-between text-[10px] text-white/40 mt-2 font-light">
                        <span>Min {fmt(min)}</span>
                        <span>Prix {fmt(price)}</span>
                        <span>Max {fmt(max)}</span>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-white/50 mb-3 font-medium">{initialNeed ? t('needs.offer_amount', 'Votre Apport (Montant ou Description)') : t('msg.offer_amount')}</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder={initialNeed && initialNeed.type !== 'financial' ? "Ex: 10h/semaine" : "0"}
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(initialNeed && initialNeed.type !== 'financial' ? e.target.value : e.target.value.replace(/\D/g, ''))}
                      className="w-full liquid-glass bg-white/[0.02] border border-white/10 rounded-2xl px-5 py-4 text-white text-xl font-light focus:outline-none focus:border-primary/50 focus:bg-primary/[0.02] transition-all shadow-inner"
                    />
                    {(!initialNeed || initialNeed.type === 'financial') && <span className="absolute right-5 top-1/2 -translate-y-1/2 text-white/50 text-xl font-light">€</span>}
                  </div>
                </div>
              )}

              {initialNeed ? (
                <>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-white/50 mb-3 font-medium">{t('needs.offer_conditions', 'Contrepartie demandée / Conditions')}</label>
                    <input
                      type="text"
                      required
                      placeholder={t('needs.offer_conditions_ph', 'Ex: 5% du capital, prêt à 3%, etc.')}
                      value={offerConditions}
                      onChange={(e) => setOfferConditions(e.target.value)}
                      className="w-full liquid-glass bg-white/[0.02] border border-white/10 rounded-2xl px-4 py-3 text-white text-sm font-light focus:outline-none focus:border-primary/50 focus:bg-primary/[0.02] transition-all shadow-inner"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-white/50 mb-3 font-medium">{t('needs.offer_message', 'Message d\'accompagnement')}</label>
                    <textarea
                      required
                      placeholder={t('needs.offer_message_ph', 'Pourquoi croyez-vous en ce projet ?')}
                      value={offerMessage}
                      onChange={(e) => setOfferMessage(e.target.value)}
                      rows={3}
                      className="w-full liquid-glass bg-white/[0.02] border border-white/10 rounded-2xl px-4 py-3 text-white text-sm font-light focus:outline-none focus:border-primary/50 focus:bg-primary/[0.02] transition-all shadow-inner resize-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-white/50 mb-1.5 font-medium">{t('msg.financing_type', 'Répartition du financement')}</label>
                  <p className="text-xs text-white/55 font-light leading-relaxed mb-3">{t('msg.financing_hint', "D'où vient l'argent de votre offre : la part financée par un prêt bancaire et la part que vous apportez vous-même. Le vendeur le voit dans l'offre, et c'est repris dans la lettre d'intention.")}</p>
                  <div className="h-3 w-full rounded-full overflow-hidden flex border border-white/10 mb-3">
                    <div className="h-full bg-primary transition-all" style={{ width: `${loanPct}%` }} />
                    <div className="h-full bg-emerald-400 transition-all" style={{ width: `${100 - loanPct}%` }} />
                  </div>
                  <input
                    type="range" min={0} max={100} step={5} value={loanPct}
                    onChange={(e) => setLoanPct(Number(e.target.value))}
                    className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/10 accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
                  />
                  <div className="flex justify-between text-xs mt-2 font-light">
                    <span className="text-primary">{t('msg.loan', 'Emprunt')} <span className="font-medium tabular-nums">{loanPct}%</span></span>
                    <span className="text-emerald-400">{t('msg.equity', 'Fonds propres')} <span className="font-medium tabular-nums">{100 - loanPct}%</span></span>
                  </div>
                </div>
              )}

              <div className="pt-4 flex flex-col gap-3">
                <Button type="submit" disabled={!offerAmount || isSendingOffer} className="w-full rounded-xl h-14 bg-primary hover:bg-primary/90 text-white text-[15px] font-medium transition-all border-none">
                  {offerToEdit ? t('msg.offer_modify') : t('msg.offer_submit')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => { setIsOfferModalOpen(false); setOfferToEdit(null); setOfferAmount(""); setOfferConditions(""); setOfferMessage(""); }} className="w-full rounded-xl h-12 text-white/50 hover:text-white hover:bg-white/5 transition-colors border-none">
                  {t('msg.offer_cancel')}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </>
  );
}