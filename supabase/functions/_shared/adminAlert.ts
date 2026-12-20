// Mails à l'équipe Globly (alertes internes, en français).
//
// Destinataires :
//  - ADMIN_ALERT_TO : alertes générales (signalements, contact, projets à
//    vérifier, échecs d'envoi) ; à défaut, l'adresse de contact (EMAIL_REPLY_TO) ;
//  - KYC_ALERT_TO : pièces d'identité ; à défaut ADMIN_ALERT_TO. Une boîte
//    PARTAGÉE (contact@) ne reçoit jamais de lien de décision d'identité.
import { EMAIL_REPLY_TO, SITE_URL, sendEmail, type SendResult } from "./email.ts";
import type { Block } from "./emailLayout.ts";

const clean = (s: string | undefined) => (s || "").trim() || null;

export function adminAlertTo(): string {
  return clean(Deno.env.get("ADMIN_ALERT_TO")) || EMAIL_REPLY_TO;
}

/** Adresse dédiée aux pièces d'identité, ou null s'il n'y en a pas. */
export function kycAlertTo(): string | null {
  return clean(Deno.env.get("KYC_ALERT_TO")) || clean(Deno.env.get("ADMIN_ALERT_TO"));
}

export type AdminAlert = {
  subject: string;
  eyebrow: string;
  title: string;
  facts?: { label: string; value: string }[];
  text?: string;
  quote?: { author: string; text: string };
  /** section de l'administration à ouvrir (?section=…) */
  section: string;
  ctaLabel?: string;
  tag: string;
};

export async function sendAdminAlert(a: AdminAlert): Promise<SendResult> {
  const blocks: Block[] = [];
  if (a.facts?.length) blocks.push({ type: "facts", rows: a.facts });
  if (a.text) blocks.push({ type: "text", text: a.text });
  if (a.quote) blocks.push({ type: "quote", author: a.quote.author, text: a.quote.text });
  return await sendEmail({
    to: adminAlertTo(),
    subject: a.subject,
    tag: a.tag,
    lang: "fr",
    content: {
      preheader: a.title,
      eyebrow: a.eyebrow,
      title: a.title,
      mascot: "loupe",
      blocks,
      cta: { label: a.ctaLabel || "Ouvrir l'administration", url: `${SITE_URL}/admin?section=${encodeURIComponent(a.section)}` },
      reassurance: "Mail interne à l'équipe Globly. Rien n'est décidé tant que vous n'agissez pas depuis l'administration.",
    },
  });
}
