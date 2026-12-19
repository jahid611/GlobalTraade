// Mail « nouveau message » (et « nouvelle offre »), envoyé au destinataire.
//
// Appelants :
//  - le déclencheur de la base sur messages (AFTER INSERT), avec la clé de
//    service : { message_id } ;
//  - l'expéditeur lui-même (ancien appel depuis le site), avec son jeton.
//
// Pour ne pas inonder un membre :
//  - aucun mail si un autre message du même expéditeur, envoyé dans les
//    30 dernières minutes, est encore non lu (il a déjà été prévenu) ;
//  - les offres partent toujours ;
//  - rien si le membre a coupé ces mails (profiles.email_notifications = false).
// Les messages « system » (suivi des tâches) ne sont pas envoyés par mail.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { MESSAGE_TEXTS, fill, formatMoney, recipientLang } from "../_shared/i18n.ts"
import { EMAIL_FROM } from "../_shared/email.ts";
import { isServiceCaller } from "../_shared/auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const SITE_URL = (Deno.env.get('SITE_URL') || 'https://globly.fr').replace(/\/$/, '');
const THROTTLE_MINUTES = 30;
const PREVIEW_MAX = 400;

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const isServiceRole = await isServiceCaller(req);
    let callerId: string | null = null;
    if (!isServiceRole) {
      const asCaller = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        { global: { headers: { Authorization: authHeader } } });
      const { data: { user } } = await asCaller.auth.getUser();
      if (!user) return json({ error: 'Unauthorized' }, 401);
      callerId = user.id;
    }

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

    if (!isServiceRole && callerId !== msg.sender_id) return json({ error: 'Forbidden' }, 403);
    if (msg.type === 'system' || !msg.receiver_id || msg.receiver_id === msg.sender_id) return json({ skipped: 'not_notifiable' });

    const isOffer = msg.type === 'offer';

    // Préférence du destinataire.
    const { data: receiver } = await admin.from('profiles').select('email_notifications').eq('id', msg.receiver_id).maybeSingle();
    if (receiver?.email_notifications === false) return json({ skipped: 'opted_out' });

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
    if (msg.listing_id) {
      const { data } = await admin.from('listings').select('name').eq('id', msg.listing_id).maybeSingle();
      subjectName = String(data?.name || '').trim();
    } else if (msg.project_id) {
      const { data } = await admin.from('projects').select('title').eq('id', msg.project_id).maybeSingle();
      subjectName = String(data?.title || '').trim();
    }

    const { data: senderProfile } = await admin.from('profiles').select('full_name').eq('id', msg.sender_id).maybeSingle();
    const lang = await recipientLang(admin, msg.receiver_id);
    const t = MESSAGE_TEXTS[lang];
    const senderName = String(senderProfile?.full_name || '').trim() || t.senderFallback;

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY manquante');

    let subject: string, title: string, intro: string, quote = '';
    if (isOffer) {
      const amount = Number((msg.metadata as Record<string, unknown> | null)?.amount);
      subject = fill(t.offerSubject, { sender: senderName });
      title = fill(t.offerTitle, { sender: esc(senderName) });
      intro = fill(t.offerIntro, { amount: Number.isFinite(amount) ? esc(formatMoney(amount, lang)) : '—' });
    } else {
      subject = subjectName ? fill(t.subject, { listing: subjectName }) : t.subjectNoListing;
      title = fill(t.title, { sender: esc(senderName) });
      intro = subjectName ? fill(t.intro, { listing: `<strong>${esc(subjectName)}</strong>` }) : t.introNoListing;
      const text = String(msg.content || '');
      const preview = text.length > PREVIEW_MAX ? text.slice(0, PREVIEW_MAX).trimEnd() + '…' : text;
      quote = `<div style="background-color:#ffffff;padding:20px;border-radius:12px;border:1px solid #e5e7eb;margin:24px 0;">
        <p style="color:#1f2937;margin:0;white-space:pre-line;">${esc(preview)}</p></div>`;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RESEND_API_KEY}` },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: receiverEmail,
        subject,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background-color:#f9fafb;padding:40px;border-radius:16px;">
            <h2 style="color:#111827;margin-top:0;">${title}</h2>
            <p style="color:#4b5563;font-size:16px;">${intro}</p>
            ${quote}
            <a href="${SITE_URL}/messages" style="display:inline-block;background-color:#A855F7;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:99px;font-weight:bold;margin-top:8px;">${esc(t.cta)}</a>
            <p style="color:#9ca3af;font-size:12px;margin-top:32px;">${esc(t.footer)}
              <a href="${SITE_URL}/settings" style="color:#9ca3af;">${SITE_URL.replace(/^https?:\/\//, '')}/settings</a></p>
          </div>`,
      }),
    });
    const resData = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[notify-message] Resend', res.status, resData);
      return json({ error: 'send_failed' }, 502);
    }
    return json({ sent: true, id: resData.id });
  } catch (error) {
    console.error('[notify-message] Error', error);
    return json({ error: 'Internal server error' }, 500);
  }
});
