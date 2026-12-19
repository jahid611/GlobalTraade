import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { verifyKycParams } from "../_shared/kycLink.ts";

// Page « Vérification d'identité » ouverte depuis le mail de l'équipe :
//  - sans action : renvoie le membre et une adresse signée (10 min) du document ;
//  - avec action « verified » ou « rejected » : enregistre la décision, puis
//    déclenche le mail au membre (notify-decision).
// L'accès repose sur le lien signé du mail (voir _shared/kycLink.ts), pas sur une session.
// Un lien qui traîne dans une boîte ne peut décider qu'une demande encore en attente.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non permise" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const userId = await verifyKycParams(body.u, body.e, body.t);
    if (!userId) return json({ error: "invalid_link" }, 403);

    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, service, { auth: { persistSession: false } });

    if (body.action === "verified" || body.action === "rejected") {
      const { error } = await db.rpc("kyc_decide_from_email", {
        p_user: userId, p_status: body.action, p_reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (error) return json({ error: error.message }, 400);
      // le membre est prévenu par mail (sans attendre : la page répond tout de suite)
      fetch(`${url}/functions/v1/notify-decision`, {
        method: "POST", headers: { Authorization: `Bearer ${service}`, "Content-Type": "application/json" }, body: "{}",
      }).catch(() => undefined);
    }

    const { data: p } = await db.from("profiles")
      .select("full_name, company_name, kyc_status, created_at, avatar_url").eq("id", userId).maybeSingle();
    if (!p) return json({ error: "Membre introuvable" }, 404);
    const { data: auth } = await db.auth.admin.getUserById(userId);

    let doc: { url: string; type: "image" | "pdf" } | null = null;
    for (const ext of ["jpg", "jpeg", "png", "webp", "pdf"]) {
      const { data } = await db.storage.from("documents").createSignedUrl(`kyc/${userId}/document.${ext}`, 600);
      if (data?.signedUrl) { doc = { url: data.signedUrl, type: ext === "pdf" ? "pdf" : "image" }; break; }
    }

    return json({
      member: { name: p.full_name, company: p.company_name, email: auth?.user?.email ?? null, createdAt: p.created_at, avatar: p.avatar_url },
      status: p.kyc_status ?? "none",
      doc,
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Erreur" }, 500);
  }
});
