// Mail « nouveau message » (et « nouvelle offre »), envoyé au destinataire.
//
// Appelant UNIQUE : le déclencheur de la base sur messages (AFTER INSERT),
// avec la clé de service : { message_id }. (L'ancien appel par l'expéditeur
// lui-même est fermé : il permettait de rejouer le mail à volonté.)
//
// Pour ne pas inonder un membre :
//  - un message ne déclenche qu'UN mail : la colonne messages.email_notified_at
//    est posée avant l'envoi (si elle l'est déjà, on s'arrête) ;
//  - au plus 20 mails par heure pour un même destinataire ;
//  - aucun mail si un autre message du même expéditeur, envoyé dans les
//    30 dernières minutes, est encore non lu (il a déjà été prévenu) ;
//  - les offres partent toujours ;
//  - rien si le membre a coupé ces mails (profiles.email_notifications = false).
// Les messages « system » (suivi des tâches) ne sont pas envoyés par mail.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { MESSAGE_TEXTS, fill, firstNameOf, formatMoney, recipientLang } from "../_shared/i18n.ts"
import { SITE_URL, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";
import { WORKFLOW_TEXTS } from "../_shared/workflowTexts.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const THROTTLE_MINUTES = 30;
const PREVIEW_MAX = 400;

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    if (!(await isServiceCaller(req))) return json({ error: 'Unauthorized' }, 401);

    const payload = await req.json().catch(() => ({}));
    const message_id = payload.message_id || payload.record?.id;
    if (!message_id) return json({ error: 'Missing message_id' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

    const { data: msg } = await admin
      .from('messages')
      .select('id, content, sender_id, receiver_id, listing_id, project_id, type, metadata, created_at')
      .eq('id', message_id)
      .maybeSingle();
    if (!msg) return json({ error: 'Message not found' }, 404);

    if (msg.type === 'system' || !msg.receiver_id || msg.receiver_id === msg.sender_id) return json({ skipped: 'not_notifiable' });

    // Un message = un mail au plus : on « réserve » le message avant tout envoi.
    const { data: claimed, error: claimError } = await admin.from('messages')
      .update({ email_notified_at: new Date().toISOString() })
      .eq('id', msg.id).is('email_notified_at', null).select('id');
    if (claimError) {
      // base pas encore à jour (colonne absente) : on refuse plutôt que de risquer des doublons
      console.error('[notify-message] claim', claimError.message);
      return json({ error: 'claim_failed' }, 500);
    }
    if (!claimed?.length) return json({ skipped: 'already_notified' });

    const isOffer = msg.type === 'offer';

    // Préférence du destinataire.
    const { data: receiver } = await admin.from('profiles').select('email_notifications').eq('id', msg.receiver_id).maybeSingle();
    if (receiver?.email_notifications === false) return json({ skipped: 'opted_out' });

    // Plafond par destinataire, offres comprises.
    const { data: underCap } = await admin.rpc('rate_limit_hit', { p_key: `mail:message:${msg.receiver_id}`, p_window: '1 hour', p_max: 20 });
    if (underCap === false) return json({ skipped: 'hourly_cap' });

    // Anti-rafale : déjà prévenu pour un message récent encore non lu.
    if (!isOffer) {
      const since = new Date(new Date(msg.created_at).getTime() - THROTTLE_MINUTES * 60_000).toISOString();
      const { count } = await admin.from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('sender_id', msg.sender_id)
        .eq('receiver_id', msg.receiver_id)
        .eq('is_read', false)
        .neq('id', msg.id)
        .gte('created_at', since)
        .lt('created_at', msg.created_at);
      if ((count ?? 0) > 0) return json({ skipped: 'throttled' });
    }

    const { data: userData } = await admin.auth.admin.getUserById(msg.receiver_id);
    const receiverEmail = userData?.user?.email;
    if (!receiverEmail) return json({ skipped: 'no_email' });

    let subjectName = '';
    let listedPrice: number | null = null;
    if (msg.listing_id) {
      const { data } = await admin.from('listings').select('name, price').eq('id', msg.listing_id).maybeSingle();
      subjectName = String(data?.name || '').trim();
      listedPrice = data?.price != null ? Number(data.price) : null;
    } else if (msg.project_id) {
      const { data } = await admin.from('projects').select('title').eq('id', msg.project_id).maybeSingle();
      subjectName = String(data?.title || '').trim();
    }

    const [{ data: senderProfile }, { data: receiverProfile }] = await Promise.all([
      admin.from('profiles').select('full_name').eq('id', msg.sender_id).maybeSingle(),
      admin.from('profiles').select('full_name').eq('id', msg.receiver_id).maybeSingle(),
    ]);
    const lang = await recipientLang(admin, msg.receiver_id);
    const t = MESSAGE_TEXTS[lang];
    const ui = EMAIL_UI[lang];
    const senderFull = String(senderProfile?.full_name || '').trim();
    const senderName = senderFull || t.senderFallback;
    const senderFirst = firstNameOf(senderFull) || senderName;

    // La conversation telle que la messagerie la nomme, vue par le destinataire.
    const convId = msg.project_id ? `project_${msg.project_id}_${msg.sender_id}` : `${msg.listing_id}_${msg.sender_id}`;
    const convUrl = `${SITE_URL}/messages?c=${encodeURIComponent(convId)}`;
    const greeting = hello(ui, firstNameOf(receiverProfile?.full_name));
    const common = { greeting, footerNote: ui.activityFooter, manageUrl: `${SITE_URL}/settings#notifications`, manageLabel: ui.activityManage };

    let subject: string;
    let content: EmailContent;
    if (isOffer) {
      const amount = Number((msg.metadata as Record<string, unknown> | null)?.amount);
      const amountText = Number.isFinite(amount) ? formatMoney(amount, lang) : '—';
      subject = subjectName ? fill(ui.offerSubject, { amount: amountText, listing: subjectName }) : fill(t.offerSubject, { sender: senderName });
      content = {
        ...common,
        preheader: fill(t.offerTitle, { sender: senderName }) + ` · ${amountText}`,
        eyebrow: ui.eyebrow.offer, title: ui.offerTitle, mascot: 'offre', tone: 'success',
        blocks: [
          { type: 'text', text: fill(ui.offerIntro, { sender: senderName, listing: subjectName || '—' }) },
          { type: 'figure', label: ui.offerLabel, value: amountText, sub: listedPrice ? fill(ui.offerListed, { price: formatMoney(listedPrice, lang) }) : undefined },
          { type: 'text', text: ui.offerNext },
        ],
        cta: { label: ui.seeOffer, url: `${convUrl}&offre=${msg.id}` },
      };
    } else {
      subject = subjectName ? fill(t.subject, { listing: subjectName }) : t.subjectNoListing;
      const text = String(msg.content || '').replace(/\*\*/g, '');
      const preview = text.length > PREVIEW_MAX ? text.slice(0, PREVIEW_MAX).trimEnd() + '…' : text;
      content = {
        ...common,
        preheader: preview.slice(0, 110),
        eyebrow: ui.eyebrow.messaging, title: fill(t.title, { sender: senderFirst }), mascot: 'bonjour',
        blocks: [
          { type: 'text', text: subjectName ? fill(t.intro, { listing: `**${subjectName}**` }) : t.introNoListing },
          { type: 'quote', author: senderName, text: preview },
          // Marque d'intérêt ou proposition de collaboration : la conversation passe à l'étape « Intérêt ».
          ...((msg.type === 'project_interest' || msg.type === 'need_offer')
            ? [{ type: 'facts' as const, rows: [{ label: WORKFLOW_TEXTS[lang].stageLabel, value: WORKFLOW_TEXTS[lang].stages.interest }] }]
            : []),
        ],
        cta: { label: fill(ui.replyTo, { name: senderFirst }), url: convUrl },
      };
    }

    const sent = await sendEmail({ to: receiverEmail, subject, content, lang, unsubscribe: { kind: 'm', userId: msg.receiver_id }, tag: isOffer ? 'offer' : 'message' });
    if (!sent.ok) {
      console.error('[notify-message] Resend', sent.error);
      return json({ error: 'send_failed' }, 502);
    }
    return json({ sent: true, id: sent.id });
  } catch (error) {
    console.error('[notify-message] Error', error);
    return json({ error: 'Internal server error' }, 500);
  }
});
