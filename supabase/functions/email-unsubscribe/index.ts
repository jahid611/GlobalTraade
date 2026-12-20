// Désinscription des mails, sans connexion.
//
// Appelants :
//  - les messageries (Gmail, Yahoo, Apple…) : POST « un clic » (RFC 8058) sur
//    l'adresse de l'en-tête List-Unsubscribe, corps « List-Unsubscribe=One-Click »,
//    paramètres dans l'adresse (?k=…&v=…&s=…) ;
//  - la page du site /desinscription : POST JSON { k, v, s }.
// Un simple GET ne désinscrit RIEN (les antivirus ouvrent les liens tout seuls) :
// il est renvoyé vers la page du site, qui demande confirmation.
//
// Cibles (lien signé avec EMAIL_LINK_SECRET, voir ../_shared/signedLink.ts) :
//  - k=m : membre → coupe ses mails d'activité (profiles.email_notifications) ;
//  - k=a : membre → coupe les sélections d'annonces (profiles.email_alerts) ;
//  - k=p : adresse prospectée → liste d'opposition GLOBALE (email_optouts) :
//          plus aucun mail de prospection envoyé par Globly, quel que soit le membre.
//
// À déployer SANS vérification de jeton (les messageries n'en envoient pas) :
//   supabase functions deploy email-unsubscribe --no-verify-jwt
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { emailHash, verifyUnsubscribe } from "../_shared/signedLink.ts";
import { SITE_URL } from "../_shared/email.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  if (req.method === "GET") {
    // jamais de désinscription sur un GET : page de confirmation du site
    return new Response(null, { status: 303, headers: { Location: `${SITE_URL}/desinscription?${url.searchParams}` } });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    let k = url.searchParams.get("k"), v = url.searchParams.get("v"), s = url.searchParams.get("s");
    const type = req.headers.get("content-type") || "";
    if (type.includes("application/json")) {
      const body = await req.json().catch(() => ({}));
      k = body.k ?? k; v = body.v ?? v; s = body.s ?? s;
    } else {
      await req.body?.cancel();
    }

    const target = await verifyUnsubscribe(k, v, s);
    if (!target) return json({ error: "invalid_link" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    if (target.kind === "p") {
      const { error } = await admin.from("email_optouts").upsert(
        { email_sha256: await emailHash(target.email), scope: "prospection", source: type.includes("json") ? "link" : "one_click" },
        { onConflict: "email_sha256", ignoreDuplicates: true },
      );
      if (error) throw error;
      return json({ ok: true, kind: "prospection" });
    }

    const column = target.kind === "a" ? "email_alerts" : "email_notifications";
    const { error } = await admin.from("profiles").update({ [column]: false }).eq("id", target.userId);
    if (error) throw error;
    return json({ ok: true, kind: target.kind === "a" ? "alerts" : "activity" });
  } catch (e) {
    console.error("[email-unsubscribe]", e);
    return json({ error: "internal" }, 500);
  }
});
