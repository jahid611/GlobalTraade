// Alertes à l'équipe Globly : nouveau signalement, nouveau message de
// contact, projet à vérifier.
//
// Appelée uniquement par les déclencheurs de la base (clé de service), voir
// supabase/migrations_revue/13_alertes_admin.sql : POST { kind, id }.
// Destinataire : ADMIN_ALERT_TO (à défaut l'adresse de contact).
//
// Anti-inondation : 20 mails par heure et par type au plus. Au-delà, rien ne
// part : tout reste visible dans l'administration (les pastilles « à traiter »).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isServiceCaller } from "../_shared/auth.ts";
import { sendAdminAlert, type AdminAlert } from "../_shared/adminAlert.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const KINDS = ["report", "contact", "project"] as const;
type Kind = (typeof KINDS)[number];
const TARGET: Record<string, string> = { listing: "Annonce", profile: "Membre", message: "Message", project: "Projet" };

// deno-lint-ignore no-explicit-any
type Db = any;

const cut = (s: unknown, n: number) => {
  const t = String(s ?? "").trim();
  return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t;
};

async function memberName(db: Db, id: string | null): Promise<string> {
  if (!id) return "inconnu";
  const { data } = await db.from("profiles").select("full_name").eq("id", id).maybeSingle();
  return String(data?.full_name || "").trim() || "Membre sans nom";
}

async function build(db: Db, kind: Kind, id: string): Promise<AdminAlert | null> {
  if (kind === "report") {
    const { data: r } = await db.from("reports").select("*").eq("id", id).maybeSingle();
    if (!r) return null;
    const type = String(r.target_type || "listing");
    return {
      subject: `Signalement : ${TARGET[type] || "contenu"} ${r.target_label ? `« ${cut(r.target_label, 60)} »` : ""}`.trim(),
      eyebrow: "Signalement",
      title: "Un membre signale un contenu",
      facts: [
        { label: "Visé", value: `${TARGET[type] || type}${r.target_label ? ` : ${cut(r.target_label, 80)}` : ""}` },
        { label: "Membre concerné", value: await memberName(db, r.reported_user_id) },
        { label: "Signalé par", value: await memberName(db, r.reporter_id) },
      ],
      quote: { author: "Le signalement", text: cut(r.content, 800) },
      text: r.target_excerpt ? `Message signalé : « ${cut(r.target_excerpt, 400)} »` : undefined,
      section: "reports",
      ctaLabel: "Examiner le signalement",
      tag: "admin_report",
    };
  }
  if (kind === "contact") {
    const { data: m } = await db.from("contact_messages").select("name, email, subject, message, user_id").eq("id", id).maybeSingle();
    if (!m) return null;
    return {
      subject: `Contact : ${cut(m.subject || "sans objet", 80)}`,
      eyebrow: "Formulaire de contact",
      title: "Nouveau message de contact",
      facts: [
        { label: "Nom", value: cut(m.name, 120) },
        { label: "E-mail", value: cut(m.email, 200) },
        { label: "Compte", value: m.user_id ? "membre connecté" : "visiteur sans compte" },
      ],
      quote: { author: cut(m.name, 120), text: cut(m.message, 1200) },
      section: "contact",
      ctaLabel: "Répondre depuis l'administration",
      tag: "admin_contact",
    };
  }
  const { data: p } = await db.from("projects").select("title, owner_id, verification_status").eq("id", id).maybeSingle();
  if (!p || p.verification_status !== "en_attente") return null;
  return {
    subject: `Projet à vérifier : ${cut(p.title, 80)}`,
    eyebrow: "Vérification",
    title: "Un projet attend votre vérification",
    facts: [
      { label: "Projet", value: cut(p.title, 120) },
      { label: "Porteur", value: await memberName(db, p.owner_id) },
    ],
    section: "projects",
    ctaLabel: "Vérifier le projet",
    tag: "admin_project",
  };
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!(await isServiceCaller(req))) return json({ error: "unauthorized" }, 401);
    const { kind, id } = await req.json().catch(() => ({}));
    if (!KINDS.includes(kind) || typeof id !== "string") return json({ error: "bad_request" }, 400);

    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
    const alert = await build(db, kind, id);
    if (!alert) return json({ skipped: "not_found" });

    const { data: allowed } = await db.rpc("rate_limit_hit", { p_key: `mail:admin:${kind}`, p_window: "1 hour", p_max: 20 });
    if (allowed === false) return json({ skipped: "hourly_cap" });

    const res = await sendAdminAlert(alert);
    if (!res.ok) {
      console.error("[admin-alert]", res.error);
      return json({ error: "send_failed" }, 502);
    }
    return json({ sent: true });
  } catch (e) {
    console.error("[admin-alert]", e);
    return json({ error: "internal" }, 500);
  }
});
