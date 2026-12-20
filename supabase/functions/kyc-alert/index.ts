import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { EMAIL_REPLY_TO, SITE_URL, sendEmail } from "../_shared/email.ts";
import { KYC_LINK_DAYS, currentKycDocument, kycReviewParams } from "../_shared/kycLink.ts";
import { kycAlertTo } from "../_shared/adminAlert.ts";

// Prévient l'équipe Globly qu'un membre vient d'envoyer sa pièce d'identité.
// Appelée par la page Profil juste après l'envoi (jeton du membre).
//
// Le document n'est JAMAIS joint au mail : il reste dans le stockage privé.
// Le mail contient un bouton vers une page du site où l'on voit le document
// (adresse signée de 10 minutes) et où l'on valide ou refuse en un clic.
// Ce lien est signé avec KYC_LINK_SECRET, lié au document déposé et valable
// 3 jours (voir ../_shared/kycLink.ts).
//
// Destinataire : KYC_ALERT_TO (à défaut ADMIN_ALERT_TO). Sans adresse dédiée
// ou sans KYC_LINK_SECRET, le mail part à l'adresse de contact SANS lien de
// décision : on passe alors par l'écran d'administration (double vérification).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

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

    const doc = await currentKycDocument(db, user.id);
    if (!doc) return json({ ok: false, reason: "no_document" });

    // Un mail par document déposé ; et jamais plus d'un mail toutes les
    // 10 minutes pour un même membre, même s'il redépose en boucle.
    const { data: recent } = await db.from("kyc_alerts").select("sent_at, doc_stamp").eq("user_id", user.id).maybeSingle();
    if (recent) {
      if (recent.doc_stamp === doc.stamp) return json({ ok: true, skipped: "already_sent" });
      if (Date.now() - new Date(recent.sent_at).getTime() < 10 * 60_000) return json({ ok: true, skipped: "too_soon" });
    }

    const dedicated = kycAlertTo();
    const params = dedicated ? await kycReviewParams(user.id, doc.stamp) : null;
    const reviewUrl = params ? `${SITE_URL}/verification-identite?${params}` : null;
    const adminUrl = `${SITE_URL}/admin?section=kyc`;
    const name = p.full_name || "Membre sans nom";

    const res = await sendEmail({
      to: dedicated || EMAIL_REPLY_TO,
      subject: `Identité à vérifier : ${name}`,
      tag: "kyc_alert",
      lang: "fr",
      content: {
        preheader: `${name} a envoyé sa pièce d'identité.`,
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
          { type: "text", text: "Le document n'est pas joint à ce mail : il reste dans l'espace privé de Globly. Ouvrez-le depuis le bouton ci-dessous, vérifiez que le nom correspond au profil et que la photo est lisible." },
        ],
        cta: { label: reviewUrl ? "Voir le document et décider" : "Ouvrir l'administration", url: reviewUrl || adminUrl },
        secondary: reviewUrl ? { label: "Ouvrir l'administration", url: adminUrl } : undefined,
        reassurance: reviewUrl
          ? `Le lien est personnel, vaut pour ce document seulement et expire dans ${KYC_LINK_DAYS} jours. Ne le transférez pas.`
          : "Pour décider, connectez-vous à l'administration (double vérification).",
      },
    });
    if (!res.ok) return json({ ok: false, error: res.error }, 502);

    const row = { user_id: user.id, sent_at: new Date().toISOString(), doc_stamp: doc.stamp };
    const { error: upsertError } = await db.from("kyc_alerts").upsert(row);
    // base pas encore à jour (colonne doc_stamp absente) : on garde au moins la date
    if (upsertError) await db.from("kyc_alerts").upsert({ user_id: row.user_id, sent_at: row.sent_at });
    return json({ ok: true });
  } catch (e) {
    console.error("[kyc-alert]", e);
    return json({ error: "Erreur" }, 500);
  }
});
