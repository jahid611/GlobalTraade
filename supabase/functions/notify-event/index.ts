// Mails d'activité : demande de mise en relation, mise en relation acceptée,
// accord de confidentialité signé (salle de données), demande d'accès à un projet.
//
// Appelée uniquement par les déclencheurs de la base (clé de service) :
//   POST { kind, id }  — id = ligne de connections, ndas ou project_access_requests.
// Rien n'est envoyé si le destinataire a coupé ces mails
// (profiles.email_notifications = false).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { EVENT_TEXTS, fill, isEventKind, recipientLang, type EventKind } from "../_shared/i18n.ts";
import { EMAIL_FROM } from "../_shared/email.ts";
import { isServiceCaller } from "../_shared/auth.ts";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const SITE_URL = (Deno.env.get("SITE_URL") || "https://globly.fr").replace(/\/$/, "");

type Admin = ReturnType<typeof createClient>;
type Resolved = { recipientId: string; actorId: string; target: string; link: string } | null;

// Qui reçoit le mail, qui en est à l'origine, sur quoi, et où cliquer.
async function resolve(admin: Admin, kind: EventKind, id: string): Promise<Resolved> {
  if (kind === "connection_request" || kind === "connection_accepted") {
    const { data: c } = await admin.from("connections").select("requester_id, recipient_id, status").eq("id", id).maybeSingle();
    if (!c) return null;
    if (kind === "connection_request") {
      if (c.status !== "pending") return null;
      return { recipientId: c.recipient_id, actorId: c.requester_id, target: "", link: `${SITE_URL}/profile/${c.requester_id}` };
    }
    if (c.status !== "accepted") return null;
    return { recipientId: c.requester_id, actorId: c.recipient_id, target: "", link: `${SITE_URL}/messages` };
  }
  if (kind === "nda_signed") {
    const { data: n } = await admin.from("ndas").select("listing_id, buyer_id, status").eq("id", id).maybeSingle();
    if (!n || n.status !== "signed") return null;
    const { data: l } = await admin.from("listings").select("owner_id, name").eq("id", n.listing_id).maybeSingle();
    if (!l?.owner_id) return null;
    return { recipientId: l.owner_id, actorId: n.buyer_id, target: String(l.name || "").trim(), link: `${SITE_URL}/dashboard` };
  }
  // project_access_request
  const { data: r } = await admin.from("project_access_requests").select("project_id, requester_id, status").eq("id", id).maybeSingle();
  if (!r) return null;
  const { data: p } = await admin.from("projects").select("owner_id, title").eq("id", r.project_id).maybeSingle();
  if (!p?.owner_id) return null;
  return { recipientId: p.owner_id, actorId: r.requester_id, target: String(p.title || "").trim(), link: `${SITE_URL}/projects?focus=${r.project_id}` };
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

    const { data: u } = await admin.auth.admin.getUserById(ev.recipientId);
    const to = u?.user?.email;
    if (!to) return json({ skipped: "no_email" });

    const { data: actor } = await admin.from("profiles").select("full_name").eq("id", ev.actorId).maybeSingle();
    const all = EVENT_TEXTS[await recipientLang(admin, ev.recipientId)];
    const t = all[kind];
    const member = String(actor?.full_name || "").trim() || all.memberFallback;
    const target = ev.target || "—";

    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) throw new Error("RESEND_API_KEY manquante");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to,
        subject: fill(t.subject, { member, target }),
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background-color:#f9fafb;padding:40px;border-radius:16px;">
            <h2 style="color:#111827;margin-top:0;">${esc(t.title)}</h2>
            <p style="color:#4b5563;font-size:16px;">${fill(esc(t.body), { member: `<strong>${esc(member)}</strong>`, target: `<strong>${esc(target)}</strong>` })}</p>
            <a href="${ev.link}" style="display:inline-block;background-color:#A855F7;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:99px;font-weight:bold;margin-top:8px;">${esc(t.cta)}</a>
            <p style="color:#9ca3af;font-size:12px;margin-top:32px;">${esc(all.footer)}
              <a href="${SITE_URL}/settings" style="color:#9ca3af;">${SITE_URL.replace(/^https?:\/\//, "")}/settings</a></p>
          </div>`,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("[notify-event] Resend", res.status, body);
      return json({ error: "send_failed" }, 502);
    }
    return json({ sent: true, id: body.id });
  } catch (e) {
    console.error("[notify-event]", e);
    return json({ error: "internal" }, 500);
  }
});
