// Mails du workflow : chaque changement d'état prévient l'autre personne de la
// conversation.
//
// Appelée uniquement par les déclencheurs de la base (clé de service) :
//   POST { kind: "update",   message_id }  — message « système » du workflow
//        (tâche passée en cours / terminée, checklist créée…) ;
//   POST { kind: "decision", message_id }  — offre ou proposition de collaboration
//        acceptée ou déclinée : le mail va à son auteur ;
//   POST { kind: "success",  task_id } — toutes les tâches sont terminées :
//        le mail va aux deux personnes.
// Rien n'est envoyé si le destinataire a coupé ces mails
// (profiles.email_notifications = false).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { fill, firstNameOf, recipientLang } from "../_shared/i18n.ts";
import { SITE_URL, sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { Block, EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";
import { WORKFLOW_TEXTS } from "../_shared/workflowTexts.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Plusieurs tâches déplacées d'affilée : un seul mail par rafale.
const UPDATE_THROTTLE_MINUTES = 3;

// deno-lint-ignore no-explicit-any
type Admin = any;

type Mail = {
  recipientId: string;
  actorId: string;
  listingId: string | null;
  projectId: string | null;
  build: (ctx: { lang: keyof typeof WORKFLOW_TEXTS; member: string; target: string }) => {
    subject: string; title: string; blocks: Block[]; cta: string; workflow: boolean;
    mascot: EmailContent["mascot"]; tone: EmailContent["tone"];
  };
};

async function targetName(admin: Admin, listingId: string | null, projectId: string | null): Promise<string> {
  if (projectId) {
    const { data } = await admin.from("projects").select("title").eq("id", projectId).maybeSingle();
    return String(data?.title || "").trim();
  }
  if (listingId) {
    const { data } = await admin.from("listings").select("name").eq("id", listingId).maybeSingle();
    return String(data?.name || "").trim();
  }
  return "";
}

async function send(admin: Admin, m: Mail, tag: string): Promise<{ sent?: boolean; skipped?: string; error?: string }> {
  if (!m.recipientId || m.recipientId === m.actorId) return { skipped: "not_notifiable" };

  const { data: prefs } = await admin.from("profiles").select("email_notifications, full_name").eq("id", m.recipientId).maybeSingle();
  if (prefs?.email_notifications === false) return { skipped: "opted_out" };

  const { data: u } = await admin.auth.admin.getUserById(m.recipientId);
  const to = u?.user?.email;
  if (!to) return { skipped: "no_email" };

  const { data: actor } = await admin.from("profiles").select("full_name").eq("id", m.actorId).maybeSingle();
  const lang = await recipientLang(admin, m.recipientId);
  const tx = WORKFLOW_TEXTS[lang];
  const ui = EMAIL_UI[lang];
  const member = String(actor?.full_name || "").trim() || tx.memberFallback;
  const target = (await targetName(admin, m.listingId, m.projectId)) || "—";
  const mail = m.build({ lang, member, target });

  // La conversation telle que la messagerie la nomme, vue par le destinataire.
  const convId = m.projectId ? `project_${m.projectId}_${m.actorId}` : `${m.listingId}_${m.actorId}`;
  const url = `${SITE_URL}/messages?c=${encodeURIComponent(convId)}${mail.workflow ? "&onglet=workflow" : ""}`;

  const sent = await sendEmail({
    to, lang, unsubscribe: { kind: "m", userId: m.recipientId }, tag,
    subject: mail.subject,
    content: {
      preheader: mail.subject.slice(0, 120),
      eyebrow: tx.eyebrow, title: mail.title, mascot: mail.mascot, tone: mail.tone,
      greeting: hello(ui, firstNameOf(prefs?.full_name)),
      blocks: mail.blocks,
      cta: { label: mail.cta, url },
      footerNote: ui.activityFooter, manageUrl: `${SITE_URL}/settings#notifications`, manageLabel: ui.activityManage,
    },
  });
  if (!sent.ok) {
    console.error("[notify-workflow] Resend", sent.error);
    return { error: "send_failed" };
  }
  return { sent: true };
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!(await isServiceCaller(req))) return json({ error: "unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const kind = body?.kind;
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    if (kind === "update" || kind === "decision") {
      if (typeof body.message_id !== "string") return json({ error: "bad_request" }, 400);
      const { data: msg } = await admin.from("messages")
        .select("id, content, sender_id, receiver_id, listing_id, project_id, type, metadata, created_at")
        .eq("id", body.message_id).maybeSingle();
      if (!msg) return json({ skipped: "not_found" });

      if (kind === "update") {
        if (msg.type !== "system" || !msg.receiver_id) return json({ skipped: "not_notifiable" });
        // Anti-rafale : un autre changement envoyé juste avant a déjà prévenu.
        const since = new Date(new Date(msg.created_at).getTime() - UPDATE_THROTTLE_MINUTES * 60_000).toISOString();
        const { count } = await admin.from("messages").select("id", { count: "exact", head: true })
          .eq("type", "system").eq("sender_id", msg.sender_id).eq("receiver_id", msg.receiver_id)
          .neq("id", msg.id).gte("created_at", since).lte("created_at", msg.created_at);
        if ((count ?? 0) > 0) return json({ skipped: "throttled" });

        const r = await send(admin, {
          recipientId: msg.receiver_id, actorId: msg.sender_id, listingId: msg.listing_id, projectId: msg.project_id,
          build: ({ lang, member, target }) => {
            const tx = WORKFLOW_TEXTS[lang];
            return {
              subject: fill(tx.updateSubject, { member, target }),
              title: tx.updateTitle,
              blocks: [
                { type: "text", text: fill(tx.updateIntro, { member: `**${member}**`, target }) },
                { type: "quote", author: member, text: String(msg.content || "").slice(0, 400) },
              ],
              cta: tx.updateCta, workflow: true, mascot: "guide", tone: "brand",
            };
          },
        }, "workflow_update");
        return json(r, r.error ? 502 : 200);
      }

      // decision : l'auteur de la proposition apprend la réponse.
      const status = msg.metadata?.status;
      if (status !== "accepted" && status !== "declined") return json({ skipped: "no_decision" });
      const accepted = status === "accepted";
      const isProject = !!msg.project_id;
      const r = await send(admin, {
        recipientId: msg.sender_id, actorId: msg.receiver_id, listingId: msg.listing_id, projectId: msg.project_id,
        build: ({ lang, member, target }) => {
          const tx = WORKFLOW_TEXTS[lang];
          const stage = accepted ? (isProject ? tx.stages.validated : tx.stages.accepted) : tx.stages.declined;
          return {
            subject: fill(accepted ? tx.acceptedSubject : tx.declinedSubject, { member, target }),
            title: accepted ? tx.acceptedTitle : tx.declinedTitle,
            blocks: [
              { type: "text", text: fill(accepted ? tx.acceptedIntro : tx.declinedIntro, { member: `**${member}**`, target }) },
              { type: "facts", rows: [{ label: tx.stageLabel, value: stage }] },
              { type: "text", text: accepted ? tx.acceptedNext : tx.declinedNext },
            ],
            cta: accepted ? tx.openWorkflow : tx.openConversation, workflow: accepted,
            mascot: accepted ? "bravo" : "reflexion", tone: accepted ? "success" : "brand",
          };
        },
      }, accepted ? "workflow_accepted" : "workflow_declined");
      return json(r, r.error ? 502 : 200);
    }

    if (kind === "success") {
      if (typeof body.task_id !== "string") return json({ error: "bad_request" }, 400);
      const { data: task } = await admin.from("due_diligence_tasks")
        .select("buyer_id, seller_id, listing_id, project_id").eq("id", body.task_id).maybeSingle();
      if (!task) return json({ skipped: "not_found" });
      const results = [];
      // Les deux personnes reçoivent le mail ; « l'autre » est leur interlocuteur.
      for (const [me, other] of [[task.buyer_id, task.seller_id], [task.seller_id, task.buyer_id]]) {
        results.push(await send(admin, {
          recipientId: me, actorId: other, listingId: task.listing_id, projectId: task.project_id,
          build: ({ lang, member, target }) => {
            const tx = WORKFLOW_TEXTS[lang];
            return {
              subject: fill(tx.successSubject, { target }),
              title: tx.successTitle,
              blocks: [
                { type: "text", text: fill(tx.successIntro, { member: `**${member}**`, target }) },
                { type: "facts", rows: [{ label: tx.stageLabel, value: tx.stages.success }] },
                { type: "note", text: tx.successNext, tone: "success" },
              ],
              cta: tx.openWorkflow, workflow: true, mascot: "bravo", tone: "success",
            };
          },
        }, "workflow_success"));
      }
      return json({ results });
    }

    return json({ error: "bad_request" }, 400);
  } catch (e) {
    console.error("[notify-workflow]", e);
    return json({ error: "internal" }, 500);
  }
});
