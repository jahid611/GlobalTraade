import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { DECISION_TEXTS, decisionContent, fill, firstNameOf, recipientLang, type Lang } from "../_shared/i18n.ts"
import { EMAIL_FROM, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { Block, EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";

// Prévient un membre par email d'une décision de l'administration : identité
// validée ou refusée, projet validé ou refusé, compte suspendu ou réactivé.
//
// Les décisions sont écrites par la base dans `member_notices` (voir
// supabase/_claude_admin_decisions.sql), avec email_status = 'pending'.
// Cette fonction envoie les avis en attente des dernières 48 h, puis note
// 'sent' ou 'failed'. Tant que RESEND_API_KEY n'est pas posée, elle ne fait
// rien : les avis restent 'pending' et le membre les lit dans son espace.
//
// Appelée par l'écran d'administration juste après une décision (jeton de
// l'administrateur), ou par un cron avec la clé service role (rattrapage).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SITE_URL = (Deno.env.get('SITE_URL') || 'https://globly.fr').replace(/\/$/, '');
const FROM = Deno.env.get('DECISION_FROM') || Deno.env.get('PROSPECT_FROM') || EMAIL_FROM;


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
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: notices, error } = await admin.from('member_notices')
      .select('id, user_id, kind, reason, target_id, target_label')
      .eq('email_status', 'pending').gte('created_at', since)
      .order('created_at', { ascending: true }).limit(25);
    if (error) throw error;

    let sent = 0, failed = 0;
    for (const n of (notices || []) as Notice[]) {
      const mark = (status: 'sent' | 'failed', err?: string) => admin.from('member_notices')
        .update({ email_status: status, email_sent_at: status === 'sent' ? new Date().toISOString() : null, email_error: err ? err.slice(0, 300) : null })
        .eq('id', n.id).eq('email_status', 'pending');
      try {
        // L'avis est écrit dans la langue du membre concerné (profiles.language, vide = français).
        const lang = await recipientLang(admin, n.user_id);
        const c = content(n, lang);
        const { data: userData } = await admin.auth.admin.getUserById(n.user_id);
        const email = userData?.user?.email;
        if (!c || !email) { await mark('failed', !c ? 'type inconnu' : 'adresse introuvable'); failed++; continue; }
        const { data: profile } = await admin.from('profiles').select('full_name').eq('id', n.user_id).maybeSingle();
        const firstName = firstNameOf(profile?.full_name);

        const res = await sendEmail({ from: FROM, to: email, subject: c.subject, lang, tag: n.kind, content: emailContent(firstName, c, n, lang) });
        if (res.ok) { await mark('sent'); sent++; }
        else { await mark('failed', `Resend ${res.error}`); failed++; }
      } catch (e) {
        await mark('failed', e instanceof Error ? e.message : 'erreur');
        failed++;
      }
    }
    return json({ sent, failed });
  } catch (error) {
    console.error('[notify-decision] Error', { error });
    return json({ error: 'Internal server error' }, 500);
  }
})
