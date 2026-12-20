"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, FileText, Download, ShieldCheck, Lock, Upload, Eye, CheckCircle2, History, Users, ShieldAlert, Loader2, Unlock, FileCheck2 } from '@/components/icons';
import { supabase } from '@/integrations/supabase/client';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import { useLatest } from '@/hooks/use-latest';
import { showSuccess, showError } from '@/utils/toast';
import { generateBlindTeaser } from '@/utils/teaserGenerator';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { exportVDRAuditTrail } from '@/utils/pdfExport';
import { generateNdaProof } from '@/utils/ndaProof';
import type { Listing } from '@/types/domain';
import type { User } from '@supabase/supabase-js';
import { dateLocaleFor } from '@/lib/dateLocale';
import { formatDate } from '@/lib/markets';

interface DataRoomPanelProps {
  isOpen: boolean;
  onClose: () => void;
  listing: Listing;
  user: User | null;
  /** Démonstration (visite de bienvenue) : rien n'est lu ni écrit en base. */
  demo?: DataRoomDemo;
  /** Onglet ouvert d'emblée pour le propriétaire (lien direct d'un e-mail). */
  initialTab?: 'docs' | 'access' | 'audit';
}

/**
 * Data Room de démonstration : l'accord et les documents sont fournis par
 * l'appelant ; signer, ouvrir ou télécharger ne fait aucune requête.
 */
export interface DataRoomDemo {
  /** verrouillé, signature en cours (animation), signé (documents ouverts) */
  agreement: 'locked' | 'signing' | 'signed';
  documents: VdrDocument[];
  /** « Signer » touché pendant la démonstration */
  onSign?: () => void;
}

// Data room, tel que stocké en base (tables vdr_documents / vdr_access_logs)
export type VdrDocument = {
  id: string;
  listing_id: string;
  name: string;
  file_path: string;
  size_bytes: number;
  created_at: string | null;
};

type VdrAccessLog = {
  id: string;
  document_id: string;
  viewer_id: string;
  viewed_at: string | null;
  // enrichi côté client avec le profil du lecteur
  viewer?: { full_name: string | null; avatar_url: string | null } | null;
};

const VALID_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Message d'une erreur attrapée (`unknown`) : Error, erreur Supabase (objet
// { message }) ou chaîne ; sinon le repli fourni.
const errorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg) return msg;
  }
  return fallback;
};

export function DataRoomPanel({ isOpen, onClose, listing, user, demo, initialTab }: DataRoomPanelProps) {
  useScrollLock(isOpen);
  const [ndaStatus, setNdaStatus] = useState<string | null>(null);
  // l'accord signé par le visiteur (pour son attestation)
  const [myNda, setMyNda] = useState<{ id: string; signed_at: string; status: string } | null>(null);
  const [documents, setDocuments] = useState<VdrDocument[]>([]);
  const [buyersWithNda, setBuyersWithNda] = useState<any[]>([]);
  const [accessLogs, setAccessLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(!demo);
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{url: string, name: string} | null>(null);
  const [activeTab, setActiveTab] = useState<'docs' | 'access' | 'audit'>('docs');
  const { t, i18n } = useTranslation();

  const isOwner = !demo && user && listing?.owner_id === user.id;
  // Lien direct : le propriétaire arrive sur l'onglet demandé (qui a accès).
  useEffect(() => {
    if (isOpen && initialTab && isOwner) setActiveTab(initialTab);
  }, [isOpen, initialTab, isOwner]);
  // En démonstration, l'état de l'accord et les documents viennent de l'appelant.
  const buyerNdaStatus = demo ? (demo.agreement === 'signed' ? 'signed' : null) : ndaStatus;
  const buyerDocuments = demo ? demo.documents : documents;
  const signing = demo?.agreement === 'signing';
  const reduceMotion = useReducedMotion();
  const dateLocale = dateLocaleFor(i18n.language);
  const isFrench = (i18n.language || 'fr').startsWith('fr');

  const isDemo = !!demo;
  // fetchData est recréée à chaque rendu : l'effet appelle la dernière version
  // sans dépendre d'elle (il ne se relance qu'à l'ouverture ou si l'annonce change).
  const fetchDataRef = useLatest((silent?: boolean) => fetchData(silent));
  useEffect(() => {
    if (isDemo) return;
    if (isOpen && user && listing) {
      fetchDataRef.current();
      setActiveTab('docs');
    }
  }, [isOpen, user, listing, isDemo, fetchDataRef]);

  const fetchData = async (silent = false) => {
    // Après une action (signature, envoi, suppression), la liste se met à jour sans repasser par l'écran de chargement.
    if (!silent) setLoading(true);
    try {
      if (!isOwner) {
        const { data: nda, error: ndaError } = await supabase
          .from('ndas')
          .select('id, status, signed_at')
          .eq('listing_id', listing.id)
          .eq('buyer_id', user.id)
          .maybeSingle();
        
        if (ndaError && ndaError.code !== 'PGRST116') console.error("Erreur NDA:", ndaError);
        setNdaStatus(nda?.status || null);
        setMyNda(nda?.id && nda.signed_at ? nda : null);

        if (nda?.status === 'signed') {
          const { data: docs, error: docsError } = await supabase
            .from('vdr_documents')
            .select('*')
            .eq('listing_id', listing.id)
            .order('created_at', { ascending: false });
            
          if (docsError && docsError.code !== 'PGRST116') {
            console.error("Erreur récupération documents VDR:", docsError);
          }
          setDocuments(docs || []);
        }
      } else {
        // Mode Propriétaire
        const { data: docs, error: docsOwnerError } = await supabase
          .from('vdr_documents')
          .select('*')
          .eq('listing_id', listing.id)
          .order('created_at', { ascending: false });
          
        if (docsOwnerError && docsOwnerError.code !== 'PGRST116') console.error("Erreur docs proprio:", docsOwnerError);
        setDocuments(docs || []);

        const { data: ndas, error: ndaError } = await supabase
          .from('ndas')
          .select('*')
          .eq('listing_id', listing.id)
          .in('status', ['signed', 'revoked'])
          .order('signed_at', { ascending: false });
        
        if (ndaError && ndaError.code !== 'PGRST116') console.error("Erreur NDA:", ndaError);

        let logs: VdrAccessLog[] = [];
        if (docs && docs.length > 0) {
          // Filtrer rigoureusement les UUIDs pour éviter l'erreur 400
          const docIds = docs.map(d => d.id).filter(id => id && VALID_UUID.test(id));
          
          if (docIds.length > 0) {
            const { data: rawLogs, error: logError } = await supabase
              .from('vdr_access_logs')
              .select('*')
              .in('document_id', docIds)
              .order('viewed_at', { ascending: false }); // CHANGEMENT ICI: viewed_at au lieu de created_at
              
            if (logError && logError.code !== 'PGRST116') console.error("Erreur Logs:", logError);
            logs = rawLogs || [];
          }
        }

        const rawProfileIds = [
          ...(ndas || []).map(n => n.buyer_id),
          ...logs.map(l => l.viewer_id)
        ];
        
        const profileIds = new Set(rawProfileIds.filter(id => id && VALID_UUID.test(id)));

        let profilesMap = new Map();
        if (profileIds.size > 0) {
          // Vue publique : la RLS de `profiles` ne renvoie que sa propre ligne
          const { data: profiles } = await supabase
            .from('safe_profiles')
            .select('id, full_name, avatar_url')
            .in('id', Array.from(profileIds));
          
          if (profiles) profilesMap = new Map(profiles.map(p => [p.id, p]));
        }

        const enrichedNdas = (ndas || []).map(n => ({
          ...n,
          buyer: profilesMap.get(n.buyer_id) || null
        }));
        setBuyersWithNda(enrichedNdas);

        const enrichedLogs = logs.map(l => {
          const doc = docs?.find(d => d.id === l.document_id);
          return {
            ...l,
            viewer: profilesMap.get(l.viewer_id) || null,
            document: doc ? { name: doc.name } : null
          };
        });
        setAccessLogs(enrichedLogs);
      }
    } catch (err) {
      console.error("Erreur globale VDR:", err);
    } finally {
      setLoading(false);
    }
  };

  const signNda = async () => {
    if (demo) { demo.onSign?.(); return; }
    try {
      const { error } = await supabase.from('ndas').upsert({
        listing_id: listing.id,
        buyer_id: user.id,
        status: 'signed',
        signed_at: new Date().toISOString(),
      }, { onConflict: 'listing_id,buyer_id' });

      if (error) throw error;
      showSuccess(t('vdr.toast_nda_signed'));
      fetchData(true);
    } catch (err) {
      showError(errorMessage(err, t('msg.error', 'Une erreur est survenue.')));
    }
  };

  // Attestation de signature (PDF) : pour le signataire, et pour le cédant qui veut garder la preuve.
  const downloadProof = async (nda: { id: string; signed_at: string; status: string }, signerId: string, signerName?: string | null) => {
    try {
      let name = signerName || '';
      if (!name) {
        const { data } = await supabase.from('safe_profiles').select('full_name').eq('id', signerId).maybeSingle();
        name = data?.full_name || '';
      }
      await generateNdaProof({
        ndaId: nda.id,
        listingId: String(listing.id),
        listingName: listing.name,
        signerId,
        signerName: name || (t('vdr.unknown_user') as string),
        signedAt: nda.signed_at,
        status: nda.status === 'revoked' ? 'revoked' : 'signed',
        intro: `${t('vdr.nda_p1')} ${t('vdr.nda_p2')}`,
        commitments: [t('vdr.nda_l1'), t('vdr.nda_l2'), t('vdr.nda_l3'), t('vdr.nda_l4')] as string[],
        lang: i18n.language,
      });
    } catch (err) {
      showError(errorMessage(err, t('msg.error', 'Une erreur est survenue.')));
    }
  };

  const toggleAccess = async (ndaId: string, newStatus: 'signed' | 'revoked') => {
    try {
      const { data, error } = await supabase.from('ndas')
        .update({ status: newStatus })
        .eq('id', ndaId)
        .select();

      if (error) throw error;
      showSuccess(newStatus === 'revoked' ? t('vdr.toast_revoked') : t('vdr.toast_restored'));
      fetchData(true);
    } catch (err) {
      showError(errorMessage(err, t('msg.error', 'Une erreur est survenue.')));
    }
  };

  const uploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    
    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `${listing.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage.from('vdr').upload(filePath, file);
      if (uploadError) throw uploadError;

      const { error: dbError } = await supabase.from('vdr_documents').insert({
        listing_id: listing.id,
        name: file.name,
        file_path: filePath,
        size_bytes: file.size
      });

      if (dbError) throw dbError;
      showSuccess(t('vdr.toast_doc_success'));
      fetchData(true);
    } catch (err) {
      showError(`${t('vdr.toast_upload_error')}${errorMessage(err, '')}`);
    } finally {
      setUploading(false);
    }
  };

  const logAccess = async (docId: string) => {
    if (!isOwner && user) {
      const { error } = await supabase.from('vdr_access_logs').insert({
        document_id: docId,
        viewer_id: user.id
      });
      if (error) console.error("Erreur insertion log d'accès:", error.message);
    }
  };

  const demoDocument = () => showSuccess(t('vdr.demo_doc', "Document de démonstration : sur une vraie annonce, il s'ouvre ici, marqué à votre nom."));

  const downloadDocument = async (doc: VdrDocument) => {
    if (demo) { demoDocument(); return; }
    try {
      const { data, error } = await supabase.storage.from('vdr').createSignedUrl(doc.file_path, 60, {
        download: doc.name
      });
      if (error) throw error;
      
      await logAccess(doc.id);

      const a = document.createElement('a');
      a.href = data.signedUrl;
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      showError(t('vdr.toast_access_error'));
    }
  };

  const viewDocument = async (doc: VdrDocument) => {
    if (demo) { demoDocument(); return; }
    try {
      const { data, error } = await supabase.storage.from('vdr').createSignedUrl(doc.file_path, 300);
      if (error) throw error;
      
      await logAccess(doc.id);
      setPreviewDoc({ url: data.signedUrl, name: doc.name });
    } catch (err) {
      showError(t('vdr.toast_access_error'));
    }
  };

  const handleExportAuditPDF = () => {
    exportVDRAuditTrail(accessLogs, listing?.name || 'Dossier', t, i18n.language);
    showSuccess(t('vdr.toast_audit_success', "Registre d'audit généré avec succès."));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[200] flex pointer-events-none justify-start">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-md pointer-events-auto"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300, mass: 0.8 }}
            className="lisible relative h-full w-full sm:w-[500px] liquid-glass-heavy bg-[#2b2a2f]/95 border-r border-white/10 z-[210] flex flex-col shadow-2xl pointer-events-auto"
          >
            {/* VDR Header */}
            <div className="flex flex-col p-6 border-b border-white/10 bg-black/20 shrink-0">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-light text-white flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                  </div>
                  {t('vdr.header_title')}
                </h2>
                <button onClick={onClose} className="p-2 text-white/50 hover:text-white hover:bg-white/10 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-white/60">
                {t('vdr.reassure', 'Ces documents sont protégés : seules les personnes autorisées par le vendeur peuvent les voir.')}
              </p>
            </div>

            {/* Owner Tabs */}
            {isOwner && (
              <div className="flex px-6 pt-4 border-b border-white/5 shrink-0 gap-6">
                <button 
                  onClick={() => setActiveTab('docs')}
                  className={`pb-3 text-xs font-medium uppercase tracking-widest transition-colors relative ${activeTab === 'docs' ? 'text-primary' : 'text-white/40 hover:text-white'}`}
                >
                  <FileText className="w-4 h-4 inline mr-1.5 -mt-0.5" /> {t('vdr.tab_files')}
                  {activeTab === 'docs' && <motion.div layoutId="vdr-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
                </button>
                <button 
                  onClick={() => setActiveTab('access')}
                  className={`pb-3 text-xs font-medium uppercase tracking-widest transition-colors relative ${activeTab === 'access' ? 'text-primary' : 'text-white/40 hover:text-white'}`}
                >
                  <Users className="w-4 h-4 inline mr-1.5 -mt-0.5" /> {t('vdr.tab_ndas')}
                  {activeTab === 'access' && <motion.div layoutId="vdr-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
                </button>
                <button 
                  onClick={() => setActiveTab('audit')}
                  className={`pb-3 text-xs font-medium uppercase tracking-widest transition-colors relative ${activeTab === 'audit' ? 'text-primary' : 'text-white/40 hover:text-white'}`}
                >
                  <History className="w-4 h-4 inline mr-1.5 -mt-0.5" /> {t('vdr.tab_audit')}
                  {activeTab === 'audit' && <motion.div layoutId="vdr-tab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />}
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-32 text-white/30 gap-3 mt-10">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span className="text-xs uppercase tracking-widest">{t('vdr.decrypting')}</span>
                </div>
              ) : isOwner ? (
                <div className="space-y-6">
                  {/* TAB: DOCUMENTS */}
                  {activeTab === 'docs' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-xs uppercase tracking-widest text-white/40 font-medium">{t('vdr.doc_index')}</h3>
                        <div className="relative">
                          <input type="file" onChange={uploadDocument} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-[0px] z-10" disabled={uploading} />
                          <button className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 transition-colors text-xs font-medium">
                            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                            {uploading ? t('vdr.uploading') : t('vdr.new_doc')}
                          </button>
                        </div>
                      </div>

                      {documents.length === 0 ? (
                        <div className="text-sm text-white/40 border border-white/10 border-dashed rounded-2xl p-10 text-center bg-white/[0.02] font-light">
                          <FileText className="w-8 h-8 mx-auto mb-3 opacity-20" />
                          {t('vdr.empty_docs')}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {documents.map((doc) => (
                            <div key={doc.id} className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors group">
                              <div className="flex items-center gap-3 overflow-hidden">
                                <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                                  <FileText className="w-5 h-5 text-white/60" />
                                </div>
                                <div className="truncate">
                                  <p className="text-sm text-white font-medium truncate">{doc.name}</p>
                                  <p className="text-[10px] text-white/40 uppercase tracking-wider mt-0.5">
                                    {(doc.size_bytes / 1024 / 1024).toFixed(2)} MB • {format(new Date(doc.created_at), 'dd MMM yyyy', { locale: dateLocale })}
                                  </p>
                                </div>
                              </div>
                              <div className="flex gap-2 shrink-0 opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:focus-within:opacity-100 transition-opacity">
                                <button onClick={() => viewDocument(doc)} className="w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-primary/20 hover:text-primary border border-white/10 rounded-lg text-white transition-colors" title={t('vdr.view')}>
                                  <Eye size={16} />
                                </button>
                                <button onClick={() => downloadDocument(doc)} className="w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-primary/20 hover:text-primary border border-white/10 rounded-lg text-white transition-colors" title={t('vdr.download')}>
                                  <Download size={16} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB: ACCESS (NDAs) */}
                  {activeTab === 'access' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                      <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-6">
                        <p className="text-xs text-blue-200 font-light leading-relaxed">
                          {t('vdr.nda_desc')}
                        </p>
                      </div>
                      
                      {buyersWithNda.length === 0 ? (
                        <p className="text-sm text-white/40 italic text-center py-10">{t('vdr.no_nda_yet')}</p>
                      ) : (
                        <div className="space-y-3">
                          {buyersWithNda.map((nda) => (
                            <div key={nda.id} className={`flex items-center gap-3 p-4 rounded-xl border transition-colors ${nda.status === 'revoked' ? 'bg-red-500/5 border-red-500/20' : 'bg-white/5 border-white/10'}`}>
                              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-sm font-light text-white border border-white/20 overflow-hidden shrink-0">
                                {nda.buyer?.avatar_url ? (
                                  <img src={nda.buyer.avatar_url} alt="avatar" className={`w-full h-full object-cover ${nda.status === 'revoked' ? 'grayscale' : ''}`} />
                                ) : (
                                  nda.buyer?.full_name?.[0] || '?'
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                {nda.buyer ? (
                                  <Link to={`/profile/${nda.buyer_id}`} className="text-sm font-medium text-white hover:text-primary transition-colors truncate block">
                                    {nda.buyer.full_name || t('vdr.unknown_user')}
                                  </Link>
                                ) : (
                                  <p className="text-sm font-medium text-white truncate block">{t('vdr.unknown_user')}</p>
                                )}
                                <div className="flex items-center gap-2 mt-0.5">
                                  {nda.status === 'signed' ? (
                                    <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-widest flex items-center gap-1">
                                      <CheckCircle2 size={12}/> {t('vdr.signed_on')} {formatDate(nda.signed_at, i18n.language, 'short')}
                                    </p>
                                  ) : (
                                    <p className="text-[10px] text-red-400 font-bold uppercase tracking-widest flex items-center gap-1">
                                      <Lock size={12}/> {t('vdr.status_revoked')}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {nda.signed_at && (
                                  <button onClick={() => downloadProof(nda, nda.buyer_id, nda.buyer?.full_name)} title={t('vdr.proof_download', "Télécharger l'attestation de signature") as string} aria-label={t('vdr.proof_download', "Télécharger l'attestation de signature") as string} className="p-2.5 bg-white/5 hover:bg-white/15 border border-white/10 hover:border-white/25 text-white/70 hover:text-white rounded-lg transition-colors">
                                    <FileCheck2 size={16} />
                                  </button>
                                )}
                                {nda.status === 'signed' ? (
                                  <button onClick={() => toggleAccess(nda.id, 'revoked')} title={t('vdr.revoke_access')} className="p-2.5 bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-500/30 text-white/50 hover:text-red-400 rounded-lg transition-colors">
                                    <Lock size={16} />
                                  </button>
                                ) : (
                                  <button onClick={() => toggleAccess(nda.id, 'signed')} title={t('vdr.restore_access')} className="p-2.5 bg-red-500/10 hover:bg-emerald-500/20 border border-red-500/20 hover:border-emerald-500/30 text-red-400 hover:text-emerald-400 rounded-lg transition-colors">
                                    <Unlock size={16} />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB: AUDIT TRAIL */}
                  {activeTab === 'audit' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 mb-6">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs text-amber-200 font-light leading-relaxed">
                            {t('vdr.audit_desc')}
                          </p>
                          {accessLogs.length > 0 && (
                            <button 
                              onClick={handleExportAuditPDF} 
                              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 text-[10px] uppercase tracking-widest font-medium transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" /> {t('vdr.export_pdf', 'Exporter PDF')}
                            </button>
                          )}
                        </div>
                      </div>

                      {accessLogs.length === 0 ? (
                        <div className="text-sm text-white/40 border border-white/10 border-dashed rounded-2xl p-10 text-center bg-white/[0.02] font-light">
                          <History className="w-8 h-8 mx-auto mb-3 opacity-20" />
                          <strong className="text-white/60 block mb-2">{t('vdr.no_activity_title')}</strong>
                          {t('vdr.no_activity_desc')}
                        </div>
                      ) : (
                        <div className="relative border-l border-white/10 ml-4 space-y-6 pb-4">
                          {accessLogs.map((log) => (
                            <div key={log.id} className="relative pl-6">
                              <div className="absolute -left-1.5 top-1.5 w-3 h-3 rounded-full bg-primary border-2 border-[#2b2a2f]" />
                              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3">
                                <p className="text-xs text-white/50 mb-1 font-medium">{format(new Date(log.viewed_at || log.created_at || new Date()), isFrench ? "dd MMM 'à' HH:mm" : 'dd MMM, HH:mm', { locale: dateLocale })}</p>
                                <p className="text-sm text-white/90 font-light">
                                  {log.viewer ? (
                                    <Link to={`/profile/${log.viewer_id}`} className="font-medium text-white hover:text-primary transition-colors">
                                      {log.viewer.full_name || t('vdr.unknown_user')}
                                    </Link>
                                  ) : (
                                    <strong className="font-medium text-white">{t('vdr.unknown_user')}</strong>
                                  )}{' '}
                                  {t('vdr.log_viewed')} <span className="text-primary italic">{log.document?.name || t('vdr.unknown_file')}</span>
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </div>
              ) : buyerNdaStatus === 'revoked' ? (
                // BUYER VIEW - NDA REVOKED BY OWNER
                <div className="flex flex-col items-center justify-center text-center mt-10 p-6 border border-red-500/20 bg-red-500/5 rounded-3xl">
                  <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center mb-6 border border-red-500/20">
                    <ShieldAlert className="w-8 h-8 text-red-500" />
                  </div>
                  <h3 className="text-xl font-light text-white mb-2">{t('vdr.status_revoked')}</h3>
                  <p className="text-sm text-red-200/70 font-light leading-relaxed">
                    {t('vdr.access_revoked_msg')}
                  </p>
                </div>
              ) : buyerNdaStatus !== 'signed' ? (
                // BUYER VIEW - NDA NOT SIGNED
                <div className="flex flex-col items-center justify-center text-center mt-6">
                  <div className="w-20 h-20 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center mb-6 shadow-inner">
                    <Lock className="w-10 h-10 text-white/40" />
                  </div>
                  <h3 className="text-2xl font-light text-white mb-3">{t('vdr.confidential_space')}</h3>
                  <p className="text-sm text-white/50 mb-8 max-w-sm font-light leading-relaxed">
                    {t('vdr.buyer_req')}
                  </p>
                  
                  <div data-tour="accord" className="w-full">
                  <div className="w-full text-left bg-black/40 border border-white/10 rounded-2xl p-6 mb-8 h-48 overflow-y-auto text-xs text-white/60 font-light leading-relaxed custom-scrollbar shadow-inner">
                    <strong className="text-white text-sm block mb-4 border-b border-white/10 pb-2">{t('vdr.nda_doc_title')}</strong>
                    {t('vdr.nda_p1')}
                    <br/><br/>
                    {t('vdr.nda_p2')}<br/><br/>
                    <span className="text-white/80">{t('vdr.nda_l1')}</span><br/>
                    <span className="text-white/80">{t('vdr.nda_l2')}</span><br/>
                    <span className="text-white/80">{t('vdr.nda_l3')}</span><br/>
                    <span className="text-white/80">{t('vdr.nda_l4')}</span>
                  </div>

                  <button onClick={signNda} disabled={signing} className={`w-full py-4 rounded-full font-medium transition-all hover:scale-[1.02] ${signing ? 'bg-primary text-white shadow-[0_0_40px_rgba(89,85,232,0.5)]' : 'bg-white text-black hover:bg-white/90 shadow-[0_0_30px_rgba(255,255,255,0.2)]'}`}>
                    {signing ? (
                      <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {t('vdr.signing', 'Signature en cours…')}</span>
                    ) : t('vdr.sign_btn')}
                  </button>
                  </div>

                  <div className="w-full h-px bg-white/10 my-8 relative">
                    <span className="absolute left-1/2 -translate-x-1/2 -top-2 bg-[#2b2a2f] px-4 text-[10px] text-white/40 uppercase tracking-widest font-bold">{t('vdr.or')}</span>
                  </div>
                  
                  <button onClick={() => generateBlindTeaser(listing, t, i18n.language)} className="w-full py-3.5 rounded-full bg-primary/10 border border-primary/30 text-primary text-sm font-medium hover:bg-primary/20 transition-all flex items-center justify-center gap-2">
                    <FileText className="w-4 h-4" />
                    {t('vdr.dl_teaser')}
                  </button>
                </div>
              ) : (
                // BUYER VIEW - NDA SIGNED
                <div className="space-y-8 mt-2">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-5 flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-sm text-emerald-100 font-medium mb-1">{t('vdr.auth_access')}</p>
                      <p className="text-xs text-emerald-400/80 font-light leading-relaxed">{t('vdr.auth_desc')}</p>
                      {myNda && user && (
                        <button onClick={() => downloadProof(myNda, user.id)} className="mt-3 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-medium transition-colors">
                          <FileCheck2 className="w-4 h-4" /> {t('vdr.proof_mine', 'Télécharger ma preuve de signature')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div data-tour="documents">
                    <h3 className="text-[10px] uppercase tracking-widest text-white/40 mb-4 font-bold">{t('vdr.docs_avail')} ({buyerDocuments.length})</h3>
                    {buyerDocuments.length === 0 ? (
                      <p className="text-sm text-white/40 border border-white/5 rounded-2xl p-8 text-center bg-white/[0.02] font-light">
                        {t('vdr.no_docs_buyer')}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {buyerDocuments.map((doc, i) => (
                          <motion.div
                            key={doc.id}
                            // démonstration : les documents arrivent un à un, une fois l'accord signé
                            initial={demo ? { opacity: 0, y: 10 } : false}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: demo ? 0.15 + i * 0.12 : 0, duration: 0.3 }}
                            className="relative overflow-hidden flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors group"
                          >
                            {/* démonstration : la lumière de la visite balaie chaque document à son arrivée */}
                            {demo && !reduceMotion && (
                              <motion.span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
                                style={{ background: 'linear-gradient(100deg, transparent 15%, rgba(245,180,0,0.16) 45%, rgba(255,255,255,0.14) 50%, transparent 80%)' }}
                                initial={{ x: '-120%' }}
                                animate={{ x: '260%' }}
                                transition={{ delay: 0.3 + i * 0.12, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                              />
                            )}
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20">
                                <FileText className="w-5 h-5 text-primary" />
                              </div>
                              <div className="truncate">
                                <p className="text-sm text-white font-medium truncate">{doc.name}</p>
                                <p className="text-[10px] text-white/40 uppercase tracking-wider mt-0.5">
                                  {(doc.size_bytes / 1024 / 1024).toFixed(2)} MB
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-2 shrink-0 opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:focus-within:opacity-100 transition-opacity">
                              <button onClick={() => viewDocument(doc)} className="w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-primary/20 hover:text-primary border border-white/10 rounded-lg text-white transition-colors" title={t('vdr.view')}>
                                <Eye size={16} />
                              </button>
                              <button onClick={() => downloadDocument(doc)} className="w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-primary/20 hover:text-primary border border-white/10 rounded-lg text-white transition-colors" title={t('vdr.download')}>
                                <Download size={16} />
                              </button>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-[300] bg-black/95 backdrop-blur-md flex flex-col pointer-events-auto">
          <div className="flex items-center justify-between p-4 border-b border-white/10 bg-[#2b2a2f]">
            <h3 className="text-white font-medium flex items-center gap-3">
              <div className="p-2 bg-primary/20 rounded-lg"><FileText className="w-4 h-4 text-primary" /></div>
              {previewDoc.name}
            </h3>
            <button onClick={() => setPreviewDoc(null)} className="w-10 h-10 flex items-center justify-center bg-white/10 hover:bg-red-500/20 hover:text-red-400 text-white rounded-full transition-colors border border-white/10">
              <X size={20} />
            </button>
          </div>
          <div className="flex-1 w-full h-full relative p-4 sm:p-8 flex items-center justify-center">
            {/* Simulation of Dynamic Watermark */}
            <div className="absolute inset-0 pointer-events-none z-50 flex items-center justify-center opacity-10 overflow-hidden">
              <div className="rotate-[-45deg] text-white font-bold text-4xl whitespace-nowrap text-center">
                {t('vdr.watermark')}<br/>
                {t('vdr.watermark_traced')} {user?.email}<br/>
                {new Date().toISOString()}
              </div>
            </div>
            <iframe 
              src={previewDoc.url} 
              className="w-full h-full max-w-5xl border border-white/10 bg-white rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] relative z-40"
              title={previewDoc.name}
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}