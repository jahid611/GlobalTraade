import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { DECISION_TEXTS, decisionContent, fill, firstNameOf, recipientLang, type Lang } from "../_shared/i18n.ts"
import { EMAIL_FROM, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { Block, EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";
import { sendAdminAlert } from "../_shared/adminAlert.ts";

// Prévient un membre par email d'une décision de l'administration : identité
// validée ou refusée, projet validé ou refusé, compte suspendu ou réactivé.
//
// Les décisions sont écrites par la base dans `member_notices` (voir
// supabase/_claude_admin_decisions.sql), avec email_status = 'pending'.
// Cette fonction envoie les avis en attente des 7 derniers jours. Un échec
// n'est plus définitif tout de suite : l'avis reste « en attente » et il est
// réessayé (5 essais au plus, colonne email_attempts). Après le 5e échec, ou
// si l'avis a plus de 7 jours, il passe en 'failed' et l'équipe reçoit UN mail
// d'alerte (ADMIN_ALERT_TO) qui liste les avis non remis (colonne email_alerted_at).
// Tant que RESEND_API_KEY n'est pas posée, elle ne fait rien : les avis
// restent 'pending' et le membre les lit dans son espace.
//
// Appelée par l'écran d'administration juste après une décision (jeton de
// l'administrateur, en double vérification), par kyc-decide, et toutes les
// heures par un cron avec la clé de service (supabase/migrations_revue/13_alertes_admin.sql).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SITE_URL = (Deno.env.get('SITE_URL') || 'https://globly.fr').replace(/\/$/, '');
// Jamais l'expéditeur de la prospection : les avis sont des mails du site.
const FROM = Deno.env.get('DECISION_FROM') || EMAIL_FROM;
const MAX_ATTEMPTS = 5;
const MAX_AGE_DAYS = 7;


type Notice = { id: string; user_id: string; kind: string; reason: string | null; target_id: string | null; target_label: string | null };

type Content = { subject: string; title: string; text: string; cta: string; url: string };

/** Page ouverte par le bouton de chaque type d'avis (les textes sont dans ../_shared/i18n.ts). */
function targetUrl(n: Notice): string {
  switch (n.kind) {
    case 'project_verified':
      return `${SITE_URL}/projects?focus=${n.target_id}`;
    case 'project_rejected':
      return `${SITE_URL}/projects?focus=${n.target_id}&modifier=1`;
    case 'account_suspended':
      return `${SITE_URL}/contact?sujet=compte`;
    case 'kyc_rejected':
    case 'kyc_reset':
      return `${SITE_URL}/profile?verification=1`;
    case 'account_restored':
      return `${SITE_URL}/dashboard`;
    default:
      return `${SITE_URL}/profile`;
  }
}

/** Objet, texte et bouton de l'avis, dans la langue du membre. */
function content(n: Notice, lang: Lang): Content | null {
  const c = decisionContent(lang, n.kind, n.target_label);
  return c ? { ...c, url: targetUrl(n) } : null;
}

/** Mail aux couleurs de Globly pour un avis de l'équipe. */
function emailContent(firstName: string, c: Content, n: Notice, lang: Lang): EmailContent {
  const t = DECISION_TEXTS[lang];
  const ui = EMAIL_UI[lang];
  const look: Record<string, { mascot?: EmailContent['mascot']; tone: EmailContent['tone']; eyebrow: string }> = {
    kyc_verified: { mascot: 'bravo', tone: 'success', eyebrow: ui.eyebrow.verification },
    kyc_rejected: { mascot: 'reflexion', tone: 'warning', eyebrow: ui.eyebrow.verification },
    kyc_reset: { mascot: 'reflexion', tone: 'warning', eyebrow: ui.eyebrow.verification },
    project_verified: { mascot: 'etoile', tone: 'success', eyebrow: ui.eyebrow.project },
    project_rejected: { mascot: 'reflexion', tone: 'warning', eyebrow: ui.eyebrow.project },
    account_suspended: { tone: 'danger', eyebrow: ui.eyebrow.account },
    account_restored: { mascot: 'bravo', tone: 'success', eyebrow: ui.eyebrow.account },
  };
  const l = look[n.kind] || { tone: 'brand', eyebrow: ui.eyebrow.account };
  const blocks: Block[] = [];
  if (n.kind === 'account_restored') blocks.push({ type: 'text', text: ui.restoredText });
  else blocks.push({ type: 'text', text: c.text });
  if (n.kind === 'kyc_verified') blocks.push({ type: 'checks', items: ui.kycChecks });
  if (n.reason) blocks.push({ type: 'note', title: t.reasonLabel, text: n.reason, tone: l.tone === 'danger' ? 'danger' : 'warning' });
  if (n.kind === 'kyc_rejected') blocks.push({ type: 'text', text: ui.kycRetry });
  return {
    preheader: c.text.slice(0, 120),
    eyebrow: l.eyebrow, mascot: l.mascot, tone: l.tone,
    title: n.kind === 'account_restored' ? ui.restoredTitle : c.title,
    greeting: hello(ui, firstName),
    blocks,
    cta: { label: c.cta, url: c.url },
    footerNote: t.footer,
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) return json({ error: 'Unauthorized' }, 401);

    // Appelant : la clé service role (cron), ou un administrateur — c'est la
    // base qui le dit, avec la même règle que pour toutes les actions admin.
    if (!(await isServiceCaller(req))) {
      const asCaller = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        { global: { headers: { Authorization: authHeader } } });
      const { data: isAdmin, error } = await asCaller.rpc('current_user_is_admin');
      if (error || isAdmin !== true) return json({ error: 'Forbidden' }, 403);
    }

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) return json({ sent: 0, pending: true, reason: 'email_not_configured' });

    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const since = new Date(Date.now() - MAX_AGE_DAYS * 86400 * 1000).toISOString();

    // Avis trop anciens restés en attente : échec définitif (l'équipe sera prévenue plus bas).
    await admin.from('member_notices')
      .update({ email_status: 'failed', email_error: `non remis après ${MAX_AGE_DAYS} jours` })
      .eq('email_status', 'pending').lt('created_at', since);

    const { data: notices, error } = await admin.from('member_notices')
      .select('id, user_id, kind, reason, target_id, target_label, email_attempts')
      .eq('email_status', 'pending').gte('created_at', since)
      .order('created_at', { ascending: true }).limit(25);
    if (error) throw error;

    let sent = 0, failed = 0, retried = 0;
    for (const n of (notices || []) as (Notice & { email_attempts?: number | null })[]) {
      const attempts = (n.email_attempts ?? 0) + 1;
      const markSent = () => admin.from('member_notices')
        .update({ email_status: 'sent', email_sent_at: new Date().toISOString(), email_error: null, email_attempts: attempts })
        .eq('id', n.id).eq('email_status', 'pending');
      // échec : on réessaiera, sauf au dernier essai ou si l'erreur ne peut pas disparaître
      const markFailed = (err: string, final = false) => {
        const definitive = final || attempts >= MAX_ATTEMPTS;
        if (definitive) failed++; else retried++;
        return admin.from('member_notices')
          .update({ email_status: definitive ? 'failed' : 'pending', email_sent_at: null, email_error: err.slice(0, 300), email_attempts: attempts })
          .eq('id', n.id).eq('email_status', 'pending');
      };
      try {
        // L'avis est écrit dans la langue du membre concerné (profiles.language, vide = français).
        const lang = await recipientLang(admin, n.user_id);
        const c = content(n, lang);
        const { data: userData } = await admin.auth.admin.getUserById(n.user_id);
        const email = userData?.user?.email;
        if (!c || !email) { await markFailed(!c ? 'type inconnu' : 'adresse introuvable', true); continue; }
        const { data: profile } = await admin.from('profiles').select('full_name').eq('id', n.user_id).maybeSingle();
        const firstName = firstNameOf(profile?.full_name);

        const res = await sendEmail({ from: FROM, to: email, subject: c.subject, lang, tag: n.kind, content: emailContent(firstName, c, n, lang) });
        if (res.ok) { await markSent(); sent++; }
        else await markFailed(`Resend ${res.error}`);
      } catch (e) {
        await markFailed(e instanceof Error ? e.message : 'erreur');
      }
    }

    // Échecs définitifs pas encore signalés : un seul mail à l'équipe.
    let alerted = 0;
    const { data: lost } = await admin.from('member_notices')
      .select('id, user_id, kind, target_label, email_error, created_at')
      .eq('email_status', 'failed').is('email_alerted_at', null)
      .order('created_at', { ascending: true }).limit(50);
    if (lost?.length) {
      const lines = lost.map((x: { kind: string; target_label: string | null; email_error: string | null; created_at: string }) =>
        `• ${new Date(x.created_at).toLocaleDateString('fr-FR')} · ${x.kind}${x.target_label ? ` (${x.target_label})` : ''} : ${x.email_error || 'erreur inconnue'}`);
      const res = await sendAdminAlert({
        subject: `${lost.length} avis de décision non remis par mail`,
        eyebrow: 'Mails des membres',
        title: 'Des membres n\'ont pas reçu le mail d\'une décision',
        text: `Ces avis restent lisibles dans l'espace du membre, mais le mail n'est pas parti malgré plusieurs essais :\n\n${lines.join('\n')}\n\nVérifiez la clé Resend et l'adresse du membre, puis prévenez-le si besoin.`,
        section: 'audit',
        tag: 'admin_notice_failed',
      });
      if (res.ok) {
        await admin.from('member_notices').update({ email_alerted_at: new Date().toISOString() }).in('id', lost.map((x: { id: string }) => x.id));
        alerted = lost.length;
      } else {
        console.error('[notify-decision] alerte équipe', res.error);
      }
    }
    return json({ sent, failed, retried, alerted });
  } catch (error) {
    console.error('[notify-decision] Error', { error });
    return json({ error: 'Internal server error' }, 500);
  }
})
