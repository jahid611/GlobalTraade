import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { EMAIL_REPLY_TO, SITE_URL, sendEmail } from "../_shared/email.ts";
import { kycReviewParams } from "../_shared/kycLink.ts";

// Prévient l'équipe Globly qu'un membre vient d'envoyer sa pièce d'identité.
// Appelée par la page Profil juste après l'envoi (jeton du membre). Le mail
// contient le document en pièce jointe et un bouton vers une page du site où
// l'on valide ou refuse en un clic, sans se connecter (lien signé, 14 jours).
//
// Destinataire : KYC_ALERT_TO, sinon l'adresse de contact (EMAIL_REPLY_TO).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const EXTS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return json({ error: "Non connecté" }, 401);

    const { data: p } = await db.from("profiles")
      .select("id, full_name, company_name, kyc_status, created_at")
      .eq("id", user.id).maybeSingle();
    // seulement pour une demande réellement en attente : pas de mail à volonté
    if (!p || p.kyc_status !== "pending") return json({ ok: false, reason: "not_pending" });

    // un seul mail par demande et par heure, même si la page appelle plusieurs fois
    const { data: recent } = await db.from("kyc_alerts").select("sent_at").eq("user_id", user.id).maybeSingle();
    if (recent && Date.now() - new Date(recent.sent_at).getTime() < 3600_000) return json({ ok: true, skipped: true });

    let attachment: { filename: string; content: string; contentType: string } | undefined;
    for (const ext of Object.keys(EXTS)) {
      const { data: file } = await db.storage.from("documents").download(`kyc/${user.id}/document.${ext}`);
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // Resend accepte 40 Mo ; la page limite déjà l'envoi à 10 Mo
        attachment = { filename: `identite-${(p.full_name || "membre").replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.${ext}`, content: toBase64(bytes), contentType: EXTS[ext] };
        break;
      }
    }

    const reviewUrl = `${SITE_URL}/verification-identite?${await kycReviewParams(user.id)}`;
    const name = p.full_name || "Membre sans nom";
    const to = Deno.env.get("KYC_ALERT_TO") || EMAIL_REPLY_TO;

    const res = await sendEmail({
      to,
      subject: `Identité à vérifier : ${name}`,
      tag: "kyc_alert",
      attachments: attachment ? [attachment] : undefined,
      content: {
        preheader: `${name} a envoyé sa pièce d'identité. Validez ou refusez en un clic.`,
        eyebrow: "Vérification d'identité",
        title: "Une pièce d'identité à contrôler",
        mascot: "loupe",
        blocks: [
          { type: "facts", rows: [
            { label: "Membre", value: name },
            { label: "Email du compte", value: user.email || "non renseigné" },
            ...(p.company_name ? [{ label: "Entreprise", value: p.company_name }] : []),
            { label: "Inscrit le", value: new Date(p.created_at).toLocaleDateString("fr-FR") },
          ] },
          { type: "text", text: attachment
            ? "Le document est **en pièce jointe**. Vérifiez que le nom correspond au profil et que la photo est lisible."
            : "Le document n'a pas pu être joint : ouvrez la page de décision pour le voir." },
        ],
        cta: { label: "Valider ou refuser", url: reviewUrl },
        secondary: { label: "Ouvrir l'administration", url: `${SITE_URL}/admin?section=kyc` },
        reassurance: "Le lien est personnel et valable 14 jours. Ne le transférez pas.",
      },
    });
    if (!res.ok) return json({ ok: false, error: res.error }, 502);

    await db.from("kyc_alerts").upsert({ user_id: user.id, sent_at: new Date().toISOString() });
    return json({ ok: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur" }, 500);
  }
});
