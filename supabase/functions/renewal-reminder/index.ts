import { serve } from "https://deno.land/std@0.190.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'
import { RENEWAL_TEXTS, fill, firstNameOf, recipientLang } from "../_shared/i18n.ts"
import { SITE_URL as SITE, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import { isServiceCaller } from "../_shared/auth.ts";

// Relance des vendeurs dont l'annonce attend une confirmation d'activité.
// À appeler quotidiennement (cron Supabase) avec le service role key.
// Envoie un email par annonce en 'pending_renewal' pas encore relancée,
// puis marque renewal_reminder_sent_at pour ne jamais relancer deux fois.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SITE_URL = Deno.env.get('SITE_URL') || 'https://globly.fr';

// Tout texte saisi par un membre est échappé avant d'entrer dans le HTML d'un e-mail.
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    if (!(await isServiceCaller(req))) {
      throw new Error("Unauthorized caller");
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
    if (!RESEND_API_KEY) throw new Error("Server configuration error");

    const { data: listings, error } = await supabaseAdmin
      .from('listings')
      .select('id, name, owner_id, renewal_requested_at, view_count')
      .eq('status', 'pending_renewal')
      .is('renewal_reminder_sent_at', null)
      .limit(50);

    if (error) throw error;

    let sent = 0;
    for (const listing of listings || []) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(listing.owner_id);
      const email = userData?.user?.email;
      if (!email) continue;

      const { data: profile } = await supabaseAdmin
        .from('profiles').select('full_name').eq('id', listing.owner_id).single();
      const firstName = firstNameOf(profile?.full_name);
      // Le rappel est écrit dans la langue du vendeur (profiles.language, vide = français).
      const t = RENEWAL_TEXTS[await recipientLang(supabaseAdmin, listing.owner_id)];

      const lang = await recipientLang(supabaseAdmin, listing.owner_id);
      const ui = EMAIL_UI[lang];
      const [{ count: msgCount }, { count: favCount }] = await Promise.all([
        supabaseAdmin.from('messages').select('id', { count: 'exact', head: true }).eq('listing_id', listing.id).eq('receiver_id', listing.owner_id),
        supabaseAdmin.from('favorites').select('id', { count: 'exact', head: true }).eq('listing_id', listing.id),
      ]);
      const name = String(listing.name ?? '').trim();
      const res = await sendEmail({
        to: email, lang, tag: 'renewal',
        subject: fill(t.subject, { listing: name }),
        content: {
          preheader: fill(t.body, { listing: name }),
          eyebrow: ui.eyebrow.listing,
          title: firstName ? fill(t.title, { firstName }) : t.titleNoName,
          mascot: 'fusee',
          blocks: [
            { type: 'text', text: fill(t.body, { listing: `**${name}**` }) },
            { type: 'facts', rows: [
              { label: ui.renewalViews, value: String(listing.view_count ?? 0) },
              { label: ui.renewalMessages, value: String(msgCount ?? 0) },
              { label: ui.renewalFavorites, value: String(favCount ?? 0) },
            ] },
          ],
          cta: { label: t.cta, url: `${SITE}/dashboard?confirmer=${listing.id}` },
          secondary: { label: ui.renewalSold, url: `${SITE}/dashboard?vendue=${listing.id}` },
          reassurance: t.note,
          footerNote: ui.renewalFooter,
        },
      });

      if (res.ok) {
        await supabaseAdmin
          .from('listings')
          .update({ renewal_reminder_sent_at: new Date().toISOString() })
          .eq('id', listing.id);
        sent++;
      }
    }

    console.log(`[renewal-reminder] ${sent} reminder(s) sent`);
    return new Response(JSON.stringify({ sent }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error: any) {
    console.error("[renewal-reminder] Error", { error });
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
})
