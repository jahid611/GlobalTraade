// Purge des pièces d'identité (règle de conservation).
//
// RÈGLE : une pièce d'identité est supprimée du stockage 30 jours après la
// décision de vérification (validée ou refusée). Un nouveau dépôt remet le
// compteur à zéro. La date de décision est tenue par la base (table
// kyc_documents, supabase/migrations_revue/14_rgpd_compte.sql).
//
// Appelée chaque jour à 04:10 par un cron, avec la clé de service.
// La purge passe par l'API de stockage (la base ne peut pas supprimer un
// fichier elle-même).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { isServiceCaller } from "../_shared/auth.ts";

export const KYC_RETENTION_DAYS = 30;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

serve(async (req) => {
  try {
    if (!(await isServiceCaller(req))) return json({ error: "unauthorized" }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

    const { data: due, error } = await db.rpc("kyc_documents_due", { p_days: KYC_RETENTION_DAYS });
    if (error) throw new Error(error.message);

    let purged = 0, failed = 0;
    for (const userId of (due || []) as string[]) {
      const { data: files } = await db.storage.from("documents").list(`kyc/${userId}`, { limit: 100 });
      const paths = ((files || []) as { id: string | null; name: string }[]).filter((f) => f.id).map((f) => `kyc/${userId}/${f.name}`);
      if (paths.length) {
        const { error: rmError } = await db.storage.from("documents").remove(paths);
        if (rmError) { console.error("[kyc-purge]", userId, rmError.message); failed++; continue; }
      }
      await db.from("kyc_documents").update({ purged_at: new Date().toISOString() }).eq("user_id", userId);
      purged++;
    }
    return json({ purged, failed });
  } catch (e) {
    console.error("[kyc-purge]", e);
    return json({ error: "internal" }, 500);
  }
});
