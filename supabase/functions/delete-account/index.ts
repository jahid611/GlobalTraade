// Suppression du compte en libre-service (Réglages > Mes données).
//
// Appelée par le membre connecté : POST { confirmEmail } — il doit retaper
// l'adresse e-mail de son compte (confirmation forte, en plus de la fenêtre
// de confirmation du site). Étapes, dans cet ordre :
//  1. abonnement Stripe en cours : résilié immédiatement (sinon on s'arrête,
//     pour ne jamais supprimer un compte qui continuerait d'être prélevé) ;
//  2. fichiers supprimés du stockage : photo de profil, photos des annonces,
//     pièce d'identité, documents des salles de données de ses annonces ;
//  3. liens sans suppression en cascade défaits (account_prepare_deletion,
//     supabase/migrations_revue/14_rgpd_compte.sql) ;
//  4. utilisateur supprimé : profil, annonces, projets, messages, favoris…
//     partent en cascade.
// Ce que la loi oblige à garder (factures) reste chez Stripe, pas chez Globly.
// Un administrateur ne peut pas supprimer son propre compte d'ici.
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

/** Supprime tous les fichiers directement rangés sous `prefix` dans `bucket`. */
async function removeFolder(db: Db, bucket: string, prefix: string): Promise<number> {
  let removed = 0;
  for (let round = 0; round < 20; round++) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 100 });
    if (error || !data?.length) break;
    // les entrées sans id sont des sous-dossiers : on les parcourt aussi
    const files = data.filter((f: { id: string | null }) => f.id).map((f: { name: string }) => `${prefix}/${f.name}`);
    const folders = data.filter((f: { id: string | null }) => !f.id).map((f: { name: string }) => `${prefix}/${f.name}`);
    for (const sub of folders) removed += await removeFolder(db, bucket, sub);
    if (!files.length) break;
    const { error: rmError } = await db.storage.from(bucket).remove(files);
    if (rmError) throw new Error(`stockage ${bucket} : ${rmError.message}`);
    removed += files.length;
    if (data.length < 100) break;
  }
  return removed;
}

async function cancelStripeSubscription(subscriptionId: string): Promise<boolean> {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) return false;
  const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${key}` },
  });
  if (res.ok) return true;
  const body = await res.json().catch(() => ({}));
  // déjà résilié ou introuvable chez Stripe : rien ne sera plus prélevé
  return res.status === 404 || body?.error?.code === "resource_missing";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "unauthorized" }, 401);

    const { confirmEmail } = await req.json().catch(() => ({}));
    if (!user.email || typeof confirmEmail !== "string" || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
      return json({ error: "confirm_mismatch" }, 400);
    }

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: profile } = await db.from("profiles").select("is_admin, stripe_subscription_id").eq("id", user.id).maybeSingle();
    if (profile?.is_admin) return json({ error: "admin_account" }, 403);

    // 1. Plus aucun prélèvement
    if (profile?.stripe_subscription_id) {
      const ok = await cancelStripeSubscription(profile.stripe_subscription_id);
      if (!ok) return json({ error: "subscription_cancel_failed" }, 502);
    }

    // 2. Fichiers
    const { data: listings } = await db.from("listings").select("id").eq("owner_id", user.id);
    let files = 0;
    files += await removeFolder(db, "avatars", user.id);
    files += await removeFolder(db, "listings", user.id);
    files += await removeFolder(db, "documents", `kyc/${user.id}`);
    for (const l of (listings || []) as { id: string }[]) files += await removeFolder(db, "vdr", l.id);

    // 3. Liens qui bloqueraient la suppression
    const { error: prepError } = await db.rpc("account_prepare_deletion", { p_user: user.id });
    if (prepError) throw new Error(`préparation : ${prepError.message}`);

    // 4. Le compte (le reste part en cascade)
    const { error: delError } = await db.auth.admin.deleteUser(user.id);
    if (delError) throw new Error(`suppression : ${delError.message}`);

    return json({ ok: true, files });
  } catch (e) {
    console.error("[delete-account]", e);
    return json({ error: "internal", detail: e instanceof Error ? e.message : String(e) }, 500);
  }
});
