// Envoi commun à tous les mails de Globly.
// Le domaine globly.fr est vérifié dans Resend (voir docs/dns-globly.md).
// Les secrets EMAIL_FROM / EMAIL_REPLY_TO permettent de changer les adresses sans redéployer.
import { renderEmail, renderText, type EmailContent } from "./emailLayout.ts";

export const EMAIL_FROM = Deno.env.get("EMAIL_FROM") || "Globly <notifications@globly.fr>";
export const EMAIL_REPLY_TO = Deno.env.get("EMAIL_REPLY_TO") || "contact@globly.fr";
export const SITE_URL = (Deno.env.get("SITE_URL") || "https://globly.fr").replace(/\/$/, "");

export type SendInput = {
  to: string;
  subject: string;
  content: EmailContent;
  lang?: string;
  from?: string;
  replyTo?: string;
  /** mails d'activité / alertes : en-tête de désabonnement reconnu par Gmail et Yahoo */
  unsubscribe?: boolean;
  /** catégorie visible dans Resend */
  tag?: string;
  /** pièces jointes (contenu en base64) */
  attachments?: { filename: string; content: string; contentType?: string }[];
};

export type SendResult = { ok: boolean; id?: string; error?: string };

/** Envoie un mail aux couleurs de Globly (HTML + version texte) via Resend. */
export async function sendEmail(input: SendInput): Promise<SendResult> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY manquante" };

  const opts = { siteUrl: SITE_URL, lang: input.lang };
  const headers: Record<string, string> = {};
  if (input.unsubscribe) {
    headers["List-Unsubscribe"] = `<mailto:${EMAIL_REPLY_TO}?subject=unsubscribe>, <${SITE_URL}/settings#notifications>`;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: input.from || EMAIL_FROM,
      to: [input.to],
      reply_to: input.replyTo || EMAIL_REPLY_TO,
      subject: input.subject,
      html: renderEmail(input.content, opts),
      text: renderText(input.content, opts),
      headers,
      tags: input.tag ? [{ name: "type", value: input.tag.replace(/[^a-zA-Z0-9_-]/g, "_") }] : undefined,
      attachments: input.attachments?.map((a) => ({ filename: a.filename, content: a.content, content_type: a.contentType })),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: String(data?.message || res.status) };
  return { ok: true, id: data?.id };
}
