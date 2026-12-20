import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Check, X, Loader2, ShieldCheck } from '@/components/icons';

// Page ouverte depuis le mail « Identité à vérifier » envoyé à l'équipe Globly.
// Le lien est signé (fonction kyc-decide) : pas besoin d'être connecté. On voit
// le document, puis on valide ou on refuse en un clic. Page interne, en français.

type Info = {
  member: { name: string | null; company: string | null; email: string | null; createdAt: string; avatar: string | null };
  status: string;
  doc: { url: string; type: 'image' | 'pdf' } | null;
};

const DEFAULT_REASON = "Le document n'est pas lisible ou ne correspond pas au nom du profil. Merci d'envoyer une photo nette et complète de votre pièce d'identité.";

const STATUS_TEXT: Record<string, { label: string; color: string }> = {
  pending: { label: 'En attente de décision', color: '#fbbf24' },
  verified: { label: 'Identité validée', color: '#34d399' },
  rejected: { label: 'Vérification refusée', color: '#f87171' },
  none: { label: 'Aucune demande en cours', color: 'rgba(255,255,255,0.6)' },
};

export default function KycReview() {
  const [params] = useSearchParams();
  const link = { u: params.get('u'), e: params.get('e'), d: params.get('d'), t: params.get('t') };
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'verified' | 'rejected' | null>(null);
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState(DEFAULT_REASON);

  const call = async (action?: 'verified' | 'rejected') => {
    const { data, error: err } = await supabase.functions.invoke('kyc-decide', {
      body: { ...link, action, reason: action === 'rejected' ? reason : undefined },
    });
    if (err) {
      let msg = 'Une erreur est survenue.';
      try {
        const detail = await (err as { context?: Response }).context?.json();
        msg = detail?.error === 'invalid_link' ? 'Ce lien est invalide ou a expiré (3 jours). Ouvrez la demande depuis l\'administration.'
          : detail?.error === 'document_changed' ? 'Le membre a déposé un autre document depuis ce mail : ce lien ne vaut plus. Ouvrez la demande depuis l\'administration.'
          : detail?.error || msg;
      } catch { /* réponse illisible */ }
      throw new Error(msg);
    }
    return data as Info;
  };

  useEffect(() => {
    call().then(setInfo).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const decide = async (action: 'verified' | 'rejected') => {
    if (action === 'rejected' && reason.trim().length < 10) return;
    setBusy(action);
    try { setInfo(await call(action)); setRefusing(false); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(null); }
  };

  const status = info ? STATUS_TEXT[info.status] ?? STATUS_TEXT.none : null;

  return (
    <main className="min-h-screen bg-[#0b0b10] text-white px-4 py-10 sm:py-16">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-2 text-sm text-white/50 mb-3">
          <ShieldCheck className="w-4 h-4" /> Vérification d'identité · équipe Globly
        </div>

        {error && !info && (
          <div className="rounded-2xl border border-red-400/30 bg-red-500/10 p-6">
            <p className="text-red-200">{error}</p>
            <Link to="/admin?section=kyc" className="inline-block mt-4 text-sm underline text-white/80">Ouvrir l'administration</Link>
          </div>
        )}

        {!info && !error && (
          <div className="flex items-center gap-3 text-white/60 py-20 justify-center"><Loader2 className="w-5 h-5 animate-spin" /> Chargement de la demande…</div>
        )}

        {info && status && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-light">{info.member.name || 'Membre sans nom'}</h1>
                <p className="text-white/60 mt-1 text-sm break-all">
                  {info.member.email || 'Email non renseigné'}
                  {info.member.company ? ` · ${info.member.company}` : ''}
                  {` · inscrit le ${new Date(info.member.createdAt).toLocaleDateString('fr-FR')}`}
                </p>
              </div>
              <span className="text-sm font-medium px-3 py-1.5 rounded-full border w-fit" style={{ color: status.color, borderColor: status.color }}>
                {status.label}
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden mb-6">
              {!info.doc ? (
                <p className="p-8 text-center text-white/60">Aucun document trouvé pour ce membre.</p>
              ) : info.doc.type === 'pdf' ? (
                <iframe src={info.doc.url} title="Pièce d'identité" className="w-full h-[70vh] bg-white" />
              ) : (
                <a href={info.doc.url} target="_blank" rel="noreferrer noopener">
                  <img src={info.doc.url} alt="Pièce d'identité" className="w-full max-h-[70vh] object-contain bg-black" />
                </a>
              )}
            </div>

            {error && <p className="text-red-300 text-sm mb-4">{error}</p>}

            {info.status === 'pending' ? (
              refusing ? (
                <div className="rounded-2xl border border-red-400/25 bg-red-500/[0.06] p-5">
                  <label htmlFor="motif" className="block text-sm text-white/80 mb-2">Motif du refus (envoyé au membre)</label>
                  <textarea id="motif" value={reason} onChange={(e) => setReason(e.target.value)} rows={4}
                    className="w-full rounded-xl bg-black/40 border border-white/15 p-3 text-sm text-white focus:outline-none focus:border-white/40" />
                  <div className="flex flex-col sm:flex-row gap-2 mt-3">
                    <button type="button" onClick={() => decide('rejected')} disabled={!!busy || reason.trim().length < 10}
                      className="flex-1 min-h-[48px] rounded-full bg-red-500 hover:bg-red-500/90 disabled:opacity-50 font-medium flex items-center justify-center gap-2">
                      {busy === 'rejected' ? <Loader2 className="w-5 h-5 animate-spin" /> : <X className="w-5 h-5" />} Confirmer le refus
                    </button>
                    <button type="button" onClick={() => setRefusing(false)} className="min-h-[48px] px-6 rounded-full border border-white/15 text-white/80">Annuler</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3">
                  <button type="button" onClick={() => decide('verified')} disabled={!!busy || !info.doc}
                    className="flex-1 min-h-[52px] rounded-full bg-emerald-500 hover:bg-emerald-500/90 disabled:opacity-50 text-black font-semibold flex items-center justify-center gap-2">
                    {busy === 'verified' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />} Valider l'identité
                  </button>
                  <button type="button" onClick={() => setRefusing(true)} disabled={!!busy}
                    className="flex-1 min-h-[52px] rounded-full border border-red-400/50 text-red-200 hover:bg-red-500/10 font-medium flex items-center justify-center gap-2">
                    <X className="w-5 h-5" /> Refuser
                  </button>
                </div>
              )
            ) : (
              <p className="text-white/70 text-sm">
                {info.status === 'verified' ? 'Le badge « Vérifié » est affiché sur son profil. Le membre est prévenu par email.'
                  : info.status === 'rejected' ? 'Le membre est prévenu par email avec le motif, et peut envoyer un nouveau document.'
                  : 'Il n\'y a plus de décision à prendre pour cette demande.'}
                {' '}<Link to="/admin?section=kyc" className="underline">Voir toutes les demandes</Link>
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
