"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/components/AuthProvider';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Handshake, Search, Plus, MessageCircle, MoreVertical, Archive, Trash2, Send, ChevronLeft, Lock, ListChecks } from '@/components/icons';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { showSuccess, showError } from '@/utils/toast';
import { ConversationList } from './messaging/ConversationList';
import { ChatWindow } from './messaging/ChatWindow';
import type { ChatMessage, Conversation, OfferMetadata } from '@/types/domain';
import { OFFER_MIN_PCT, OFFER_MAX_PCT, isPurchaseOfferMessage } from '@/lib/offers';
import { formatMoney } from '@/lib/markets';

/** Messages chargés d'un coup (les plus récents). */
const MESSAGE_LIMIT = 1000;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawMessage = Record<string, any> & { id: string; content: string; created_at: string; sender_id: string; receiver_id: string; listing_id?: string | null; project_id?: string | null };

interface MessagingCoreProps {
  variant?: 'full' | 'sidebar';
  onClose?: () => void;
}

export function MessagingCore({ variant = 'full', onClose }: MessagingCoreProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [allMessages, setAllMessages] = useState<ChatMessage[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'list' | 'chat'>(variant === 'sidebar' ? 'list' : 'chat');
  
  const [convToDelete, setConvToDelete] = useState<Conversation | null>(null);
  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [loanPct, setLoanPct] = useState(50); // part financée par emprunt (le reste = fonds propres)

  const [isMobileListOpen, setIsMobileListOpen] = useState(true);
  const [contactStatus, setContactStatus] = useState<'none' | 'pending' | 'connected'>('none');
  const [activeTab, setActiveTab] = useState<'messages' | 'workflow'>('messages');

  // Lien direct (bouton d'un e-mail) : /messages?c=<conversation>&offre=<message>&onglet=workflow
  // ouvre la conversation (le fil, pas la liste, aussi sur mobile) et montre l'offre.
  const [searchParams, setSearchParams] = useSearchParams();
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);
  const linkedConvDone = useRef<string | null>(null);
  useEffect(() => {
    if (variant !== 'full' || loading) return;
    const convId = searchParams.get('c');
    if (!convId || linkedConvDone.current === convId) return;
    linkedConvDone.current = convId;
    const conv = conversations.find((c) => c.id === convId);
    if (conv) {
      setActiveConv(conv);
      setIsMobileListOpen(false);
      // &onglet=workflow (mails du workflow) : ouvre directement le suivi des tâches.
      setActiveTab(searchParams.get('onglet') === 'workflow' ? 'workflow' : 'messages');
      setFocusMessageId(searchParams.get('offre'));
    }
    const next = new URLSearchParams(searchParams);
    next.delete('c');
    next.delete('offre');
    next.delete('onglet');
    setSearchParams(next, { replace: true });
  }, [variant, loading, conversations, searchParams, setSearchParams]);

  useEffect(() => {
    if (user) {
      fetchAllData();
      // Temps réel : seulement les messages du membre (envoyés ou reçus), appliqués
      // un à un à la liste déjà chargée, sans tout relire. (Une suppression ne se
      // filtre pas côté Supabase : on retire simplement le message s'il est connu.)
      const apply = (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => {
        if (payload.eventType === 'DELETE') {
          const id = payload.old?.id as string | undefined;
          if (!id || !rawMessages.current.has(String(id))) return;
          rawMessages.current.delete(String(id));
        } else if (payload.new?.id) {
          const prev = rawMessages.current.get(String(payload.new.id));
          rawMessages.current.set(String(payload.new.id), { ...(prev || {}), ...payload.new } as RawMessage);
        }
        rebuildSoon();
      };
      const channel = supabase.channel(`messaging-${user.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` }, apply)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `receiver_id=eq.${user.id}` }, apply)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender_id=eq.${user.id}` }, apply)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `sender_id=eq.${user.id}` }, apply)
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, apply)
        .subscribe();
      return () => {
        supabase.removeChannel(channel);
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        if (rebuildTimer.current) clearTimeout(rebuildTimer.current);
      };
    }
  }, [user]);

  useEffect(() => {
    if (activeConv && user) {
      checkContactStatus();
      markMessagesAsRead();
    }
  }, [activeConv, user]);

  const markMessagesAsRead = async () => {
    if (!activeConv || !user) return;
    // Uniquement la conversation ouverte : même projet OU même annonce (selon
    // le type de conversation) ET même interlocuteur. La mise à jour en base
    // porte sur ces identifiants-là, donc elle est restreinte de la même façon.
    const unreadMsgs = allMessages.filter(m => 
      (activeConv.project_id ? m.project_id === activeConv.project_id : (!m.project_id && m.listing_id === activeConv.listing_id)) && 
      m.sender_id === activeConv.other_user_id &&
      m.receiver_id === user.id && 
      !m.is_read &&
      !String(m.id).startsWith('temp-')
    );

    if (unreadMsgs.length > 0) {
      setAllMessages(prev => prev.map(m => 
        unreadMsgs.some(u => u.id === m.id) ? { ...m, is_read: true } : m
      ));
      
      await supabase.from('messages')
        .update({ is_read: true })
        .in('id', unreadMsgs.map(m => m.id));
        
      setConversations(prev => prev.map(c => 
        c.id === activeConv.id ? { ...c, unread: false } : c
      ));
    }
  };

  const checkContactStatus = async () => {
    const { data } = await supabase.from('connections').select('*')
      .or(`and(requester_id.eq.${user.id},recipient_id.eq.${activeConv.other_user_id}),and(requester_id.eq.${activeConv.other_user_id},recipient_id.eq.${user.id})`);
    
    if (data && data.length > 0) {
      setContactStatus(data[0].status === 'accepted' ? 'connected' : 'pending');
    } else {
      setContactStatus('none');
    }
  };

  // Un envoi déclenche plusieurs signaux à la suite (insertion, lecture…) :
  // on les regroupe en un seul rechargement discret, sans écran de chargement.
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSoon = () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => { refreshTimer.current = null; fetchAllData(false); }, 350);
  };

  // Le message provisoire devient le message enregistré, à la même place et
  // avec la même clé d'affichage : rien ne clignote. La liste des conversations
  // se met à jour juste après, en arrière-plan.
  const confirmSent = (tempId: string, saved: ChatMessage | null) => {
    if (saved) {
      setAllMessages(prev => prev.map(m => (m.id === tempId ? { ...m, ...saved, client_key: tempId } : m)));
      // le message enregistré rejoint les messages connus : pas besoin de tout relire
      rawMessages.current.set(String(saved.id), saved as unknown as RawMessage);
      rebuildSoon();
      return;
    }
    refreshSoon();
  };

  // Les messages bruts (par identifiant) et les fiches déjà lues (membres,
  // annonces, projets) : un nouveau message ne relit que ce qui manque.
  const rawMessages = useRef<Map<string, RawMessage>>(new Map());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lookups = useRef({ profiles: new Map<string, any>(), listings: new Map<string, any>(), projects: new Map<string, any>() });
  const rebuildTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rebuildSoon = () => {
    if (rebuildTimer.current) clearTimeout(rebuildTimer.current);
    rebuildTimer.current = setTimeout(() => { rebuildTimer.current = null; void rebuild(); }, 150);
  };

  /**
   * Relit les messages du membre : les MESSAGE_LIMIT plus récents (les plus
   * anciens au-delà ne sont plus chargés d'un coup), du plus récent au plus
   * ancien, puis remis dans l'ordre de lecture.
   */
  const fetchAllData = async (showLoading = true) => {
    if (!user) return;
    if (showLoading) {
      setLoading(true);
      lookups.current = { profiles: new Map(), listings: new Map(), projects: new Map() };
    }

    const { data: messages, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_LIMIT);

    if (error) {
      console.error("Messaging Error:", error);
      setLoading(false);
      return;
    }

    rawMessages.current = new Map((messages || []).map((m) => [String(m.id), m as RawMessage]));
    await rebuild();
  };

  /** Conversations et fil à partir des messages bruts connus. */
  const rebuild = async () => {
    if (!user) return;
    const messages = Array.from(rawMessages.current.values())
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    if (messages.length > 0) {
      const { profiles, listings, projects } = lookups.current;
      const missing = (ids: (string | null | undefined)[], known: Map<string, unknown>) =>
        Array.from(new Set(ids.filter((id): id is string => !!id && !known.has(id))));
      const profileIds = missing(messages.flatMap(m => [m.sender_id, m.receiver_id]), profiles);
      const listingIds = missing(messages.map(m => m.listing_id), listings);
      const projectIds = missing(messages.map(m => m.project_id), projects);

      const [profilesRes, listingsRes, projectsRes] = await Promise.all([
        profileIds.length > 0
          ? supabase.from('safe_profiles').select('*').in('id', profileIds)
          : Promise.resolve({ data: [] }),
        listingIds.length > 0
          ? supabase.from('listings_secure').select('*').in('id', listingIds)
          : Promise.resolve({ data: [] }),
        projectIds.length > 0
          ? supabase.from('projects_secure').select('*').in('id', projectIds)
          : Promise.resolve({ data: [] })
      ]);
      (profilesRes.data || []).forEach((p) => profiles.set(p.id, p));
      (listingsRes.data || []).forEach((l) => listings.set(l.id, l));
      (projectsRes.data || []).forEach((p) => projects.set(p.id, p));

      const profileMap = profiles;
      const listingMap = listings;
      const projectMap = projects;

      const convMap = new Map<string, Conversation>();
      const enrichedMessages = messages.map(msg => {
        const sender = profileMap.get(msg.sender_id);
        const receiver = profileMap.get(msg.receiver_id);
        const listing = listingMap.get(msg.listing_id);
        const project = projectMap.get(msg.project_id);
        
        const otherUser = msg.sender_id === user.id ? receiver : sender;
        if (!otherUser) return { ...msg, sender, receiver, listing, project };

        const convId = msg.project_id ? `project_${msg.project_id}_${otherUser.id}` : `${msg.listing_id}_${otherUser.id}`;
        
        if (!convMap.has(convId)) {
          convMap.set(convId, {
            id: convId,
            listing_id: msg.listing_id,
            project_id: msg.project_id,
            listing_name: project?.title || listing?.title || listing?.name || t('msg.discussion', 'Discussion'),
            listing_owner_id: project?.owner_id || listing?.owner_id,
            listing_price: listing?.price ?? null,
            other_user_id: otherUser.id,
            contact_name: otherUser.full_name || t('msg.unknown_member', 'Membre'),
            contact_kyc: otherUser.kyc_status || 'not_started',
            avatar_url: otherUser.avatar_url,
            my_name: user.user_metadata?.full_name,
            last_message: msg.content,
            date: msg.created_at,
            unread: msg.receiver_id === user.id && !msg.is_read
          });
        } else {
          const existing = convMap.get(convId);
          convMap.set(convId, {
            ...existing,
            last_message: msg.content,
            date: msg.created_at,
            unread: existing.unread || (msg.receiver_id === user.id && !msg.is_read)
          });
        }
        return { ...msg, sender, receiver, listing, project };
      });

      setAllMessages(prev => {
        // Un message déjà affiché garde sa clé d'affichage ; un envoi en cours
        // (provisoire) passe la sienne au message enregistré qui lui correspond.
        // Sans cela, React le redessine et son animation d'entrée rejoue.
        const known = new Map(prev.map(m => [String(m.id), m.client_key]));
        const optimistic = prev.filter(m => String(m.id).startsWith('temp-'));
        const matched = new Set<string>();
        const merged = enrichedMessages.map(em => {
          if (known.has(String(em.id))) {
            const key = known.get(String(em.id));
            return key ? { ...em, client_key: key } : em;
          }
          const om = optimistic.find(o => !matched.has(String(o.id)) && o.content === em.content && o.sender_id === em.sender_id);
          if (!om) return em;
          matched.add(String(om.id));
          return { ...em, client_key: om.client_key || String(om.id) };
        });
        const stillOptimistic = optimistic.filter(o => !matched.has(String(o.id)));
        return [...merged, ...stillOptimistic].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      });
      setConversations(Array.from(convMap.values()).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    } else {
      // Plus aucun message en base : on vide l'état (sinon la dernière
      // conversation supprimée reste affichée). Les envois en cours restent.
      setAllMessages(prev => prev.filter(m => String(m.id).startsWith('temp-')));
      setConversations([]);
    }
    setLoading(false);
  };

  const handleSendMessage = async (content: string) => {
    if (!activeConv || !user) return;
    
    const tempId = `temp-${Date.now()}`;
    const tempMsg = {
      id: tempId,
      client_key: tempId,
      listing_id: activeConv.listing_id,
      project_id: activeConv.project_id,
      sender_id: user.id,
      receiver_id: activeConv.other_user_id,
      content,
      created_at: new Date().toISOString()
    };
    
    setAllMessages(prev => [...prev, tempMsg]);

    const { data: saved, error } = await supabase.from('messages').insert([{
      listing_id: activeConv.listing_id,
      project_id: activeConv.project_id,
      sender_id: user.id,
      receiver_id: activeConv.other_user_id,
      content
    }]).select().single();
    
    if (error) {
      showError(t('msg.error'));
      setAllMessages(prev => prev.filter(m => m.id !== tempId));
    } else {
      confirmSent(tempId, saved);
    }
  };

  // Son propre message : il est réellement retiré (sauf une offre acceptée, que
  // la base refuse de supprimer). Un message reçu : il est seulement masqué
  // pour soi — l'autre garde son historique.
  const handleDeleteMessage = async (msgId: string) => {
    const target = allMessages.find(m => m.id === msgId);
    setAllMessages(prev => prev.filter(m => m.id !== msgId));
    const mine = !target || target.sender_id === user?.id;
    const { data, error } = mine
      ? await supabase.from('messages').delete().eq('id', msgId).select('id')
      : await supabase.rpc('hide_message', { p_id: msgId });
    const nothingDone = mine ? !data || (data as unknown[]).length === 0 : false;
    if (error || nothingDone) {
      showError(nothingDone ? t('msg.delete_refused', 'Ce message ne peut pas être supprimé (une offre acceptée reste dans la conversation).') : t('msg.error'));
      fetchAllData(false);
    }
  };

  const handleOpenOffer = () => {
    const today = new Date().toDateString();
    const todayOffersCount = allMessages.filter(m => 
      m.sender_id === user?.id && 
      isPurchaseOfferMessage(m) &&
      new Date(m.created_at).toDateString() === today
    ).length;

    if (todayOffersCount >= 4) {
      showError(t('msg.offer_limit_reached', "Vous avez atteint la limite de 4 offres par jour."));
      return;
    }

    // Pré-remplit au prix demandé (offre à 100 %) quand il est connu
    const price = Number(activeConv?.listing_price) || 0;
    setOfferAmount(price > 0 ? String(price) : "");
    setLoanPct(50);
    setIsOfferModalOpen(true);
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerAmount || !activeConv || !user) return;
    let amount = Number(offerAmount);

    // Cohérence : sur une entreprise au prix connu, l'offre est bornée
    // entre 60 % et 110 % du prix demandé.
    const price = Number(activeConv.listing_price) || 0;
    if (!activeConv.project_id && price > 0) {
      const min = Math.round(price * OFFER_MIN_PCT);
      const max = Math.round(price * OFFER_MAX_PCT);
      if (amount < min || amount > max) {
        showError(t('msg.offer_out_of_range', "L'offre doit être comprise entre {{min}} % et {{max}} % du prix demandé.", { min: Math.round(OFFER_MIN_PCT * 100), max: Math.round(OFFER_MAX_PCT * 100) }));
        amount = Math.min(max, Math.max(min, amount));
        setOfferAmount(String(amount));
        return;
      }
    }
    if (amount <= 0) return;

    const financing = activeConv.project_id ? null : { loan: loanPct, equity: 100 - loanPct };
    const meta = { amount, financing, status: 'pending' };

    const tempId = `temp-${Date.now()}`;
    const tempMsg = {
      id: tempId,
      client_key: tempId,
      listing_id: activeConv.listing_id,
      project_id: activeConv.project_id,
      sender_id: user.id,
      receiver_id: activeConv.other_user_id,
      content: `OFFRE: ${amount}€`,
      type: 'offer',
      metadata: meta,
      created_at: new Date().toISOString()
    };

    setAllMessages(prev => [...prev, tempMsg]);

    const { data: saved, error } = await supabase.from('messages').insert([{
      listing_id: activeConv.listing_id,
      project_id: activeConv.project_id,
      sender_id: user.id,
      receiver_id: activeConv.other_user_id,
      content: `OFFRE: ${amount}€`,
      type: 'offer',
      metadata: meta
    }]).select().single();
    
    if (error) {
      showError(t('msg.error'));
      setAllMessages(prev => prev.filter(m => m.id !== tempId));
    } else {
      showSuccess(t('msg.offer_sent_success'));
      setIsOfferModalOpen(false);
      setOfferAmount("");
      confirmSent(tempId, saved);
    }
  };

  const handleOfferAction = async (msg: ChatMessage, newStatus: string) => {
    if (!user) return;
    const newMetadata = { ...(msg.metadata || {}), status: newStatus };
    const { error } = await supabase.from('messages')
      .update({ metadata: newMetadata })
      .eq('id', msg.id);

    if (!error) {
      if (newStatus === 'accepted') showSuccess(t('msg.offer_accepted_success'));
      if (newStatus === 'declined') showSuccess(t('msg.offer_declined_success'));
      fetchAllData(false);
    } else {
      showError(t('msg.error'));
    }
  };

  const handleAddContact = async () => {
    if (!user || !activeConv) return;
    const { error } = await supabase.from('connections').insert({
      requester_id: user.id,
      recipient_id: activeConv.other_user_id
    });
    if (!error) {
      setContactStatus('pending');
      showSuccess(t('msg.req_sent'));
    }
  };

  const handleArchiveConv = async () => {
    if (!convToDelete || !user) return;
    
    // Suppression locale immédiate
    setConversations(prev => prev.filter(c => c.id !== convToDelete.id));
    if (activeConv?.id === convToDelete.id) setActiveConv(null);

    try {
      // Masquée pour moi seulement : l'autre garde la conversation et ses offres.
      const { error } = await supabase.rpc('hide_conversation', {
        p_other: convToDelete.other_user_id,
        p_listing: convToDelete.project_id ? null : (convToDelete.listing_id ?? null),
        p_project: convToDelete.project_id ?? null,
      });

      if (error) throw error;
      showSuccess(t('msg.deleted', 'Conversation supprimée.'));
    } catch (err) {
      console.error("Delete conversation error:", err);
      showError(t('msg.error'));
      fetchAllData(false);
    } finally {
      setConvToDelete(null);
    }
  };

  const filteredMessages = useMemo(() => {
    if (!activeConv) return [];
    return allMessages.filter(m => 
      (activeConv.project_id ? m.project_id === activeConv.project_id : m.listing_id === activeConv.listing_id) && 
      (m.sender_id === activeConv.other_user_id || m.receiver_id === activeConv.other_user_id)
    );
  }, [allMessages, activeConv]);

  if (variant === 'sidebar') {
    return (
      <motion.div
        key="messaging-sidebar-panel"
        initial={{ x: '-100%', opacity: 0.5 }} 
        animate={{ x: 0, opacity: 1 }} 
        exit={{ x: '-100%', opacity: 0 }} 
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className={`fixed top-0 left-0 h-[100dvh] ${activeTab === 'workflow' ? 'w-full' : 'w-full sm:w-[420px]'} liquid-glass-heavy bg-[#2b2a2f]/95 border-r border-white/20 z-[150] flex flex-col shadow-[30px_0_80px_rgba(0,0,0,0.7)] text-white transition-all duration-500`}
      >
        {view === 'list' && (
          <div className="flex items-center justify-between px-6 pt-8 pb-4 shrink-0 bg-transparent text-white">
            <h3 className="text-[clamp(1.5rem,1.8vw,1.75rem)] font-light text-white tracking-tight leading-none">
              {t('msg.title', 'Messagerie')} <span className="text-primary font-medium">{t('msg.title_private', 'Privée')}</span>
            </h3>
            <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition-all border border-white/20 outline-none active:scale-95">
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        )}
        
        <div className="flex-1 overflow-hidden text-white min-h-0">
          {loading ? (
            <div className="p-4 space-y-4 mt-4">
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
            </div>
          ) : view === 'list' ? (
            <ConversationList 
              conversations={conversations} 
              activeConvId={activeConv?.id}
              onSelect={(c) => { setActiveConv(c); setView('chat'); }}
              onDelete={setConvToDelete}
              language={i18n.language}
              t={t}
            />
          ) : (
            <ChatWindow 
              activeConv={activeConv}
              messages={filteredMessages}
              userId={user?.id || ''}
              onSendMessage={handleSendMessage}
              onDeleteMessage={handleDeleteMessage}
              onOpenOffer={handleOpenOffer}
              onOfferAction={handleOfferAction}
              onAddContact={handleAddContact}
              contactStatus={contactStatus}
              onBack={() => {
                if (activeTab === 'workflow') setActiveTab('messages');
                else setView('list');
              }}
              alwaysShowBack
              onClose={onClose}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              t={t}
            />
          )}
        </div>
        {renderModals()}
      </motion.div>
    );
  }

  const unreadTotal = conversations.filter((c) => c.unread).length;

  return (
    <div className={`flex flex-1 h-full w-full max-w-full mx-auto overflow-hidden bg-transparent pb-0 sm:pb-6 gap-0 sm:gap-6 px-0 sm:px-6 lg:px-8 text-white`}>
      <div className={`${(!isMobileListOpen || activeTab === 'workflow') ? 'hidden md:flex' : 'flex'} ${activeTab === 'workflow' ? 'md:hidden' : ''} flex-col w-full md:w-[400px] 2xl:w-[440px] shrink-0 h-full sm:liquid-glass sm:bg-black/40 sm:border-white/20 sm:rounded-3xl sm:overflow-hidden shadow-2xl text-white`}>
        <div className="hidden sm:block mb-1 px-6 pt-5 text-white">
          <h1 className="text-[clamp(1.5rem,2vw,2rem)] font-light text-white tracking-tight leading-none mb-1">
            {t('msg.title', 'Messagerie')} <span className="text-primary font-medium">{t('msg.title_private', 'Privée')}</span>
          </h1>
          <p className="text-[10px] text-white/60 uppercase tracking-widest font-medium">{t('msg.subtitle_strict', 'Échanges strictement confidentiels')}</p>
          {/* Où j'en suis d'un coup d'œil : nombre de conversations, dont non lues */}
          {!loading && conversations.length > 0 && (
            <div className="hidden md:flex items-center gap-2 mt-3 text-xs font-light text-white/60">
              <span>{t('msg.count', '{{count}} conversation(s)', { count: conversations.length })}</span>
              {unreadTotal > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/30 px-2 py-0.5 text-primary font-medium">
                  {t('msg.unread_count', '{{count}} non lue(s)', { count: unreadTotal })}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex-1 overflow-hidden bg-transparent text-white">
          {loading ? (
            <div className="p-4 space-y-4 mt-4">
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
              <Skeleton className="h-20 w-full rounded-2xl bg-white/20" />
            </div>
          ) : (
            <ConversationList 
              conversations={conversations} 
              activeConvId={activeConv?.id}
              onSelect={(c) => { setActiveConv(c); setIsMobileListOpen(false); setActiveTab('messages'); }}
              onDelete={setConvToDelete}
              language={i18n.language}
              t={t}
            />
          )}
        </div>
      </div>

      <div className={`${isMobileListOpen ? 'hidden md:flex' : 'flex'} flex-col flex-1 h-full bg-transparent text-white`}>
        {activeConv ? (
          <div className="flex-1 w-full h-full sm:liquid-glass sm:bg-black/40 sm:border sm:border-white/20 sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl text-white">
            <ChatWindow 
              activeConv={activeConv}
              messages={filteredMessages}
              userId={user?.id || ''}
              onSendMessage={handleSendMessage}
              onDeleteMessage={handleDeleteMessage}
              onOpenOffer={handleOpenOffer}
              onOfferAction={handleOfferAction}
              onAddContact={handleAddContact}
              contactStatus={contactStatus}
              onBack={() => {
                if (activeTab === 'workflow') setActiveTab('messages');
                else setIsMobileListOpen(true);
              }}
              focusMessageId={focusMessageId}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              t={t}
            />
          </div>
        ) : (
          <div className="flex-1 hidden md:flex flex-col items-center justify-center text-center liquid-glass bg-black/40 border-white/20 rounded-3xl shadow-2xl relative overflow-y-auto custom-scrollbar text-white px-8 py-10">
            <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1, duration: 0.5 }} className="relative z-10 flex flex-col items-center w-full max-w-3xl">
              <div className="w-[150px] lg:w-[180px] mb-5">
                <img src="/mascot/globi-bouee.png" alt="" className="w-full h-auto drop-shadow-2xl" />
              </div>
              <h3 className="text-[clamp(1.5rem,2vw,2rem)] font-light mb-2 text-white tracking-tight">{t('msg.negotiation_space', 'Espace de Négociation')}</h3>
              <p className="text-[clamp(0.875rem,1vw,1rem)] font-light max-w-md text-white/60 leading-relaxed">
                {!loading && conversations.length === 0
                  ? t('msg.empty_long', "Vous n'avez pas encore de conversation. Contactez un cédant depuis une annonce et l'échange s'ouvrira ici.")
                  : t('msg.select_conv', 'Sélectionnez une conversation pour démarrer la transaction.')}
              </p>

              {!loading && conversations.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                  <Link to="/marketplace" className="h-11 px-6 inline-flex items-center rounded-full bg-primary hover:bg-primary/90 text-white text-sm font-medium transition-colors">
                    {t('msg.cta_market', 'Parcourir les annonces')}
                  </Link>
                  <Link to="/app" className="h-11 px-6 inline-flex items-center rounded-full border border-white/20 text-white/90 hover:bg-white/10 text-sm font-medium transition-colors">
                    {t('msg.cta_map', 'Explorer la carte')}
                  </Link>
                </div>
              )}

              {/* Ce que l'on peut faire dans une conversation */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 w-full mt-9 text-left">
                {[
                  { icon: Lock, title: t('msg.tile_private_title', 'Échanges confidentiels'), desc: t('msg.tile_private_desc', 'Seuls vous et votre interlocuteur lisez la conversation.') },
                  { icon: Handshake, title: t('msg.tile_offer_title', 'Offres chiffrées'), desc: t('msg.tile_offer_desc', "Envoyez une offre de reprise et suivez la réponse dans le fil.") },
                  { icon: ListChecks, title: t('msg.tile_steps_title', 'Étapes de la cession'), desc: t('msg.tile_steps_desc', "Suivez l'avancement de la transaction, étape par étape.") },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <div key={tile.title as string} className="flex lg:flex-col items-start gap-3 rounded-2xl bg-white/[0.04] border border-white/10 p-4">
                      <div className="shrink-0 w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-primary">
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white mb-0.5">{tile.title}</p>
                        <p className="text-xs font-light text-white/60 leading-relaxed">{tile.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </div>
      {renderModals()}
    </div>
  );

  function renderModals() {
    return (
      <>
        <AnimatePresence>
          {convToDelete && (
            <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm text-white">
              <motion.div initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }} style={{ background: "rgba(34,33,39,0.98)" }} className="liquid-glass-heavy border border-white/20 p-8 rounded-[2rem] max-w-sm w-full text-center shadow-2xl">
                <div className="w-14 h-14 mx-auto bg-red-500/20 text-red-500 rounded-full flex items-center justify-center mb-6 border border-red-500/40">
                  <Archive className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-light text-white mb-2 tracking-tight">{t('msg.delete_title', 'Supprimer la conversation ?')}</h3>
                <p className="text-[clamp(0.875rem,1vw,1rem)] text-white/60 mb-8 font-light leading-relaxed">{t('msg.delete_desc', 'Cette action est irréversible et supprimera tous les messages.')}</p>
                <div className="flex flex-col gap-3">
                  <Button onClick={handleArchiveConv} variant="destructive" className="rounded-full h-12 font-medium transition-all w-full outline-none [text-shadow:none]">{t('profile.remove', 'Retirer')}</Button>
                  <Button variant="ghost" onClick={() => setConvToDelete(null)} className="text-white hover:text-white hover:bg-white/20 rounded-full h-12 transition-colors w-full outline-none font-medium [text-shadow:none]">{t('settings.cancel', 'Annuler')}</Button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isOfferModalOpen && (
            <div className="fixed inset-0 z-[1000] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm text-white">
              <motion.div initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 10 }} style={{ background: "rgba(34,33,39,0.98)" }} className="liquid-glass-heavy border border-white/20 p-8 rounded-[2rem] max-w-sm w-full shadow-2xl">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-primary/20 text-primary flex items-center justify-center shadow-inner border border-primary/40">
                    <Handshake className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-light text-white tracking-tight">
                    {activeConv.project_id ? "Proposer une collaboration" : t('msg.make_offer', 'Faire une offre')}
                  </h3>
                </div>
                <form onSubmit={handleSendOffer} className="space-y-7">
                  {(() => {
                    const price = Number(activeConv.listing_price) || 0;
                    const bounded = !activeConv.project_id && price > 0;
                    const min = Math.round(price * OFFER_MIN_PCT);
                    const max = Math.round(price * OFFER_MAX_PCT);
                    const amount = Number(offerAmount) || 0;
                    const pct = price > 0 ? Math.round((amount / price) * 100) : 0;
                    const fmt = (v: number) => formatMoney(v, i18n.language);
                    return (
                      <div>
                        <label className="flex items-center justify-between text-[10px] uppercase tracking-widest text-white/60 font-medium mb-3 pl-1">
                          <span>{activeConv.project_id ? "Montant de l'investissement (€)" : t('msg.offer_amount', "Montant de l'offre (€)")}</span>
                          {bounded && <span className="text-primary tabular-nums">{pct}% du prix</span>}
                        </label>

                        {bounded ? (
                          <>
                            <div className="text-3xl font-light text-white tabular-nums mb-4 text-center">{fmt(amount)}</div>
                            <input
                              type="range" min={min} max={max} step={Math.max(500, Math.round(price / 200))}
                              value={Math.min(max, Math.max(min, amount))}
                              onChange={(e) => setOfferAmount(e.target.value)}
                              className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/10 accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-lg"
                            />
                            <div className="flex justify-between text-[10px] text-white/40 mt-2 font-light">
                              <span>Min {fmt(min)} ({Math.round(OFFER_MIN_PCT * 100)}%)</span>
                              <span>Prix demandé {fmt(price)}</span>
                              <span>Max {fmt(max)}</span>
                            </div>
                          </>
                        ) : (
                          <input type="number" value={offerAmount} onChange={(e) => setOfferAmount(e.target.value)} required className="w-full liquid-glass bg-white/[0.02] border-white/20 rounded-2xl px-5 py-4 text-white text-xl font-light focus:outline-none focus:border-primary/50 transition-all outline-none" placeholder="0 €" />
                        )}
                      </div>
                    );
                  })()}

                  {!activeConv.project_id && (
                    <div>
                      <label className="flex items-center justify-between text-[10px] uppercase tracking-widest text-white/60 font-medium mb-1.5 pl-1">
                        <span>{t('msg.financing_type', 'Répartition du financement')}</span>
                      </label>
                      <p className="text-xs text-white/55 font-light leading-relaxed mb-3 pl-1">{t('msg.financing_hint', "D'où vient l'argent de votre offre : la part financée par un prêt bancaire et la part que vous apportez vous-même. Le vendeur le voit dans l'offre, et c'est repris dans la lettre d'intention.")}</p>
                      {/* Barre équilibrée emprunt / fonds propres */}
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

                  <div className="flex flex-col gap-3 pt-2">
                    <Button type="submit" className="w-full bg-primary hover:bg-primary/90 text-white rounded-full h-14 text-sm font-medium transition-all border-none outline-none [text-shadow:none]">
                      {activeConv.project_id ? "Envoyer la proposition" : t('msg.send_offer', "Envoyer l'offre")}
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setIsOfferModalOpen(false)} className="text-white hover:text-white hover:bg-white/20 rounded-full h-12 transition-colors font-medium w-full outline-none [text-shadow:none]">{t('settings.cancel', 'Annuler')}</Button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }
}