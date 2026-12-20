// Export des données personnelles (droit d'accès et de portabilité, RGPD
// art. 15 et 20) : Réglages > Mes données > « Exporter mes données ».
//
// Appelée par le membre connecté. Renvoie un JSON qui rassemble toutes les
// lignes rattachées au membre (fonction SQL account_data_export, voir
// supabase/migrations_revue/14_rgpd_compte.sql) et la liste de ses fichiers.
// 5 exports par jour au plus.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
type Db = any;

async function listFiles(db: Db, bucket: string, prefix: string): Promise<string[]> {
  const { data } = await db.storage.from(bucket).list(prefix, { limit: 1000 });
  return ((data || []) as { id: string | null; name: string }[]).filter((f) => f.id).map((f) => `${bucket}/${prefix}/${f.name}`);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: allowed } = await db.rpc("rate_limit_hit", { p_key: `export:${user.id}`, p_window: "1 day", p_max: 5 });
    if (allowed === false) return json({ error: "rate_limited" }, 429);

    const { data, error } = await db.rpc("account_data_export", { p_user: user.id });
    if (error) throw new Error(error.message);

    const { data: listings } = await db.from("listings").select("id").eq("owner_id", user.id);
    const files = [
      ...(await listFiles(db, "avatars", user.id)),
      ...(await listFiles(db, "listings", user.id)),
      ...(await listFiles(db, "documents", `kyc/${user.id}`)),
    ];
    for (const l of (listings || []) as { id: string }[]) files.push(...(await listFiles(db, "vdr", l.id)));

    return json({ ...(data as Record<string, unknown>), files });
  } catch (e) {
    console.error("[export-my-data]", e);
    return json({ error: "internal" }, 500);
  }
});
