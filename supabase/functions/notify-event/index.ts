// Mails d'activité : demande de mise en relation, mise en relation acceptée,
// accord de confidentialité signé (salle de données), demande d'accès à un projet.
//
// Appelée uniquement par les déclencheurs de la base (clé de service) :
//   POST { kind, id }  — id = ligne de connections, ndas ou project_access_requests.
// Rien n'est envoyé si le destinataire a coupé ces mails
// (profiles.email_notifications = false).
//
// Anti-boucle : une demande de mise en relation (ou d'accès à un projet) peut
// être supprimée puis recréée à volonté ; le mail, lui, ne part qu'une fois
// par semaine pour un même couple de membres (compteur rate_limits).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { EVENT_TEXTS, fill, firstNameOf, isEventKind, recipientLang, type EventKind } from "../_shared/i18n.ts";
import { SITE_URL, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { Block, EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });


// deno-lint-ignore no-explicit-any
type Admin = any;
type Resolved = { recipientId: string; actorId: string; target: string; link: string } | null;

// Qui reçoit le mail, qui en est à l'origine, sur quoi, et où cliquer.
async function resolve(admin: Admin, kind: EventKind, id: string): Promise<Resolved> {
  if (kind === "connection_request" || kind === "connection_accepted") {
    const { data: c } = await admin.from("connections").select("requester_id, recipient_id, status").eq("id", id).maybeSingle();
    if (!c) return null;
    if (kind === "connection_request") {
      if (c.status !== "pending") return null;
      return { recipientId: c.recipient_id, actorId: c.requester_id, target: "", link: `${SITE_URL}/profile/${c.requester_id}?demande=1` };
    }
    if (c.status !== "accepted") return null;
    return { recipientId: c.requester_id, actorId: c.recipient_id, target: "", link: `${SITE_URL}/profile/${c.recipient_id}?ecrire=1` };
  }
  if (kind === "nda_signed") {
    const { data: n } = await admin.from("ndas").select("listing_id, buyer_id, status").eq("id", id).maybeSingle();
    if (!n || n.status !== "signed") return null;
    const { data: l } = await admin.from("listings").select("owner_id, name").eq("id", n.listing_id).maybeSingle();
    if (!l?.owner_id) return null;
    return { recipientId: l.owner_id, actorId: n.buyer_id, target: String(l.name || "").trim(), link: `${SITE_URL}/app?focus=${n.listing_id}&section=documents` };
  }
  // project_access_request
  const { data: r } = await admin.from("project_access_requests").select("project_id, requester_id, status").eq("id", id).maybeSingle();
  if (!r) return null;
  const { data: p } = await admin.from("projects").select("owner_id, title").eq("id", r.project_id).maybeSingle();
  if (!p?.owner_id) return null;
  return { recipientId: p.owner_id, actorId: r.requester_id, target: String(p.title || "").trim(), link: `${SITE_URL}/projects?focus=${r.project_id}&demandes=1` };
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!(await isServiceCaller(req))) return json({ error: "unauthorized" }, 401);

    const { kind, id } = await req.json().catch(() => ({}));
    if (!isEventKind(kind) || typeof id !== "string") return json({ error: "bad_request" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const ev = await resolve(admin, kind, id);
    if (!ev || ev.recipientId === ev.actorId) return json({ skipped: "not_notifiable" });

    const { data: prefs } = await admin.from("profiles").select("email_notifications").eq("id", ev.recipientId).maybeSingle();
    if (prefs?.email_notifications === false) return json({ skipped: "opted_out" });

    // Une demande supprimée puis recréée ne relance pas le mail : une fois par
    // semaine et par couple de membres (et par projet pour les accès).
    if (kind === "connection_request" || kind === "project_access_request") {
      const key = `mail:${kind}:${ev.actorId}:${ev.recipientId}${kind === "project_access_request" ? `:${ev.target}` : ""}`;
      const { data: allowed, error: rlError } = await admin.rpc("rate_limit_hit", { p_key: key.slice(0, 300), p_window: "7 days", p_max: 1 });
      if (rlError) console.error("[notify-event] rate_limit_hit", rlError.message);
      else if (allowed === false) return json({ skipped: "already_notified" });
    }

    const { data: u } = await admin.auth.admin.getUserById(ev.recipientId);
    const to = u?.user?.email;
    if (!to) return json({ skipped: "no_email" });

    const [{ data: actor }, { data: me }] = await Promise.all([
      admin.from("profiles").select("full_name, kyc_status").eq("id", ev.actorId).maybeSingle(),
      admin.from("profiles").select("full_name").eq("id", ev.recipientId).maybeSingle(),
    ]);
    const lang = await recipientLang(admin, ev.recipientId);
    const all = EVENT_TEXTS[lang];
    const ui = EMAIL_UI[lang];
    const t = all[kind];
    const member = String(actor?.full_name || "").trim() || all.memberFallback;
    const memberFirst = firstNameOf(actor?.full_name) || member;
    const target = ev.target || "—";
    const body = fill(t.body, { member: `**${member}**`, target: `**${target}**` });

    const blocks: Block[] = [{ type: "text", text: body }];
    let title = t.title, eyebrow = ui.eyebrow.network, cta = t.cta;
    let mascot: EmailContent["mascot"] = "bonjour", tone: EmailContent["tone"] = "brand";
    if (kind === "connection_request") {
      title = fill(ui.connectTitle, { name: memberFirst });
      blocks.push({ type: "facts", rows: [{ label: ui.factIdentity, value: actor?.kyc_status === "verified" ? ui.factVerified : ui.factNotVerified }] });
    } else if (kind === "connection_accepted") {
      title = ui.acceptedTitle; mascot = "vente"; tone = "success"; cta = fill(ui.writeTo, { name: memberFirst });
    } else if (kind === "nda_signed") {
      eyebrow = ui.eyebrow.dataroom; mascot = "loupe"; cta = ui.ndaCta;
      blocks.push({ type: "note", text: ui.ndaNote, tone: "brand" });
    } else {
      eyebrow = ui.eyebrow.project; mascot = "guide";
    }

    const sent = await sendEmail({
      to, lang, unsubscribe: { kind: "m", userId: ev.recipientId }, tag: kind,
      subject: fill(t.subject, { member, target }),
      content: {
        preheader: fill(t.body, { member, target }).slice(0, 120),
        eyebrow, title, mascot, tone,
        greeting: hello(ui, firstNameOf(me?.full_name)),
        blocks,
        cta: { label: cta, url: ev.link },
        footerNote: ui.activityFooter, manageUrl: `${SITE_URL}/settings#notifications`, manageLabel: ui.activityManage,
      },
    });
    if (!sent.ok) {
      console.error("[notify-event] Resend", sent.error);
      return json({ error: "send_failed" }, 502);
    }
    return json({ sent: true, id: sent.id });
  } catch (e) {
    console.error("[notify-event]", e);
    return json({ error: "internal" }, 500);
  }
});
