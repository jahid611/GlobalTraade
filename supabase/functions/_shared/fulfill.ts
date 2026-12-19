// Fulfillment d'un paiement Stripe — partagé par `stripe-webhook` (temps réel)
// et `reconcile-stripe` (rattrapage des sessions payées dont l'événement s'est
// perdu). Écrit avec la clé service_role, donc au-delà des RLS.
//
// Règle d'or : cette fonction doit être IDEMPOTENTE pour les déblocages et les
// contacts (upserts, `ignoreDuplicates`). Les mises en avant, elles, S'AJOUTENT
// (deux achats = 60 jours) : c'est le marqueur `sess_<id>` posé par l'appelant
// (voir stripeFlow.ts) qui garantit qu'une session n'est livrée qu'une fois.
//
// Les décisions elles-mêmes (abonnement plus récent, calcul des dates…) sont
// dans stripeLogic.ts, sans accès réseau, et testées.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  BOOST_DAYS,
  TABLE_BY_TYPE,
  decideSubscriptionFulfill,
  extendBoost,
  shrinkBoost,
  sirensFromMetadata,
  yearMonthOf,
  type SubInfo,
} from "./stripeLogic.ts";

export { BOOST_DAYS };

/** supabase-js ne lève pas : il renvoie { error }. On le transforme en exception
 *  pour que l'appelant (webhook) puisse retirer ses marqueurs et laisser Stripe
 *  réessayer. */
function must<T extends { error: unknown }>(label: string) {
  return (res: T) => {
    const err = res.error as { message?: string } | null;
    if (err) throw new Error(`${label}: ${err.message || "erreur base"}`);
    return res;
  };
}

export type SessionLike = {
  id: string;
  customer?: string | null;
  subscription?: string | null;
  metadata?: Record<string, string> | null;
  /** montant réglé, en centimes (sert à vérifier le nombre de contacts payés) */
  amount_total?: number | null;
};

/** Ce dont le fulfillment a besoin de Stripe (injecté : faux Stripe dans les tests). */
export type FulfillDeps = {
  /** L'abonnement tel que Stripe le décrit aujourd'hui, ou null s'il n'existe pas. */
  getSubscription(id: string): Promise<SubInfo | null>;
  /** horloge (ms) — injectable pour les tests */
  now?: () => number;
};

export type FulfillResult = {
  /** l'effet a été appliqué en base */
  applied: boolean;
  /** pourquoi rien n'a été appliqué (abonnement résilié, plus ancien que l'actuel…) */
  skipped?: string;
  /** abonnement précédent du membre, remplacé par celui de cette session : à
   *  résilier côté Stripe pour ne pas le facturer deux fois (changement de formule) */
  replacedSubscriptionId?: string;
};

/**
 * Prolonge (ou raccourcit) une mise en avant sans perdre un achat concurrent :
 * on n'écrit que si la valeur lue n'a pas changé entre-temps (sinon on relit).
 */
async function updateBoost(
  admin: SupabaseClient,
  table: string,
  id: string,
  next: (current: string | null) => string | null,
  label: string,
): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await admin.from(table).select("boosted_until").eq("id", id).maybeSingle();
    if (error) throw new Error(`${label}: ${error.message}`);
    if (!row) return; // contenu supprimé depuis : rien à prolonger
    const current = (row.boosted_until as string | null) ?? null;
    let q = admin.from(table).update({ boosted_until: next(current) }).eq("id", id);
    q = current === null ? q.is("boosted_until", null) : q.eq("boosted_until", current);
    const { data: done } = await q.select("id").then(must(label));
    if (done && done.length) return;
  }
  throw new Error(`${label}: écriture concurrente, réessayer`);
}

/** Applique en base l'effet d'une session Checkout payée. */
export async function fulfillSession(admin: SupabaseClient, s: SessionLike, deps: FulfillDeps): Promise<FulfillResult> {
  const m = (s.metadata || {}) as Record<string, string>;
  const userId = m.user_id;
  const now = deps.now ? deps.now() : Date.now();
  if (!userId) return { applied: false, skipped: "no_user" };

  if (m.kind === "subscription") {
    if (m.plan !== "pro" && m.plan !== "business") return { applied: false, skipped: "invalid_plan" };
    const { data: before } = await admin.from("profiles").select("stripe_subscription_id").eq("id", userId)
      .maybeSingle().then(must("abonnement (lecture)"));
    const previousId = (before?.stripe_subscription_id as string | null) || null;
    const newSub = s.subscription ? await deps.getSubscription(s.subscription) : null;
    const previousSub = previousId && previousId !== s.subscription ? await deps.getSubscription(previousId) : null;
    const decision = decideSubscriptionFulfill({
      sessionSubscriptionId: s.subscription,
      previousId,
      newSub,
      previousSub,
    });
    if (!decision.apply) return { applied: false, skipped: decision.reason };

    await admin.from("profiles").update({
      plan_type: m.plan,
      stripe_customer_id: (s.customer as string) || null,
      stripe_subscription_id: s.subscription,
    }).eq("id", userId).then(must("abonnement"));
    return { applied: true, replacedSubscriptionId: decision.cancelPrevious };
  }

  if (m.kind === "unlock") {
    if (!TABLE_BY_TYPE[m.target_type]) return { applied: false, skipped: "invalid_target" };
    await admin.from("listing_unlocks").upsert(
      { user_id: userId, target_type: m.target_type, target_id: m.target_id, amount_cents: 500 },
      { onConflict: "user_id,target_type,target_id", ignoreDuplicates: true },
    ).then(must("déblocage"));
  } else if (m.kind === "boost") {
    const table = TABLE_BY_TYPE[m.target_type];
    if (!table) return { applied: false, skipped: "invalid_target" };
    // Une mise en avant achetée alors qu'une autre court encore s'y AJOUTE.
    await updateBoost(admin, table, m.target_id, (cur) => extendBoost(cur, now, BOOST_DAYS), "mise en avant");
  } else if (m.kind === "prospection") {
    // Contact de prospection au-delà du forfait (2 €) : c'est le paiement qui
    // débloque le contact, il n'est donc enregistré qu'ici (jamais par le client).
    const sirens = sirensFromMetadata(m);
    // Un contact = 2 € : on ne livre jamais plus de contacts que ce qui a été payé.
    if (s.amount_total != null && sirens.length * 200 > s.amount_total) {
      throw new Error(`contact de prospection: ${sirens.length} contacts pour ${s.amount_total} centimes`);
    }
    if (sirens.length) {
      await admin.from("prospection_contacts").upsert(
        sirens.map((siren) => ({
          user_id: userId,
          siren,
          company_name: sirens.length === 1 ? (m.target_name || null) : null,
          year_month: yearMonthOf(now),
          billed: true,
          paid: true,
          amount_cents: 200,
        })),
        { onConflict: "user_id,siren,year_month", ignoreDuplicates: false },
      ).then(must("contact de prospection"));
    }
  } else {
    return { applied: false, skipped: "unknown_kind" };
  }

  // Rattache l'identifiant client Stripe au profil pour les achats à l'acte aussi
  if (s.customer) {
    await admin.from("profiles").update({ stripe_customer_id: s.customer as string }).eq("id", userId).then(must("client Stripe"));
  }
  return { applied: true };
}

/**
 * Remboursement total ou litige sur un achat à l'acte : on reprend ce qui a été
 * livré (déblocage retiré, jours de mise en avant retirés, contacts payés retirés).
 * `metadata` = celles du PaymentIntent (copiées de la session à sa création).
 * `paidAtMs` = date du paiement (mois des contacts de prospection).
 */
export async function revokeOneOff(
  admin: SupabaseClient,
  metadata: Record<string, string>,
  paidAtMs: number,
  now = Date.now(),
): Promise<{ revoked: boolean; skipped?: string }> {
  const m = metadata || {};
  const userId = m.user_id;
  if (!userId) return { revoked: false, skipped: "no_user" };

  if (m.kind === "unlock") {
    if (!TABLE_BY_TYPE[m.target_type]) return { revoked: false, skipped: "invalid_target" };
    await admin.from("listing_unlocks").delete()
      .eq("user_id", userId).eq("target_type", m.target_type).eq("target_id", m.target_id)
      .then(must("retrait du déblocage"));
  } else if (m.kind === "boost") {
    const table = TABLE_BY_TYPE[m.target_type];
    if (!table) return { revoked: false, skipped: "invalid_target" };
    await updateBoost(admin, table, m.target_id, (cur) => shrinkBoost(cur, now, BOOST_DAYS), "retrait de la mise en avant");
  } else if (m.kind === "prospection") {
    const sirens = sirensFromMetadata(m);
    if (sirens.length) {
      await admin.from("prospection_contacts").delete()
        .eq("user_id", userId).eq("year_month", yearMonthOf(paidAtMs)).eq("paid", true).in("siren", sirens)
        .then(must("retrait des contacts de prospection"));
    }
  } else {
    // Abonnement (ou paiement étranger à Globly) : pas d'effet ici. Un abonnement
    // remboursé se résilie dans Stripe, et customer.subscription.deleted fait le reste.
    return { revoked: false, skipped: m.kind ? `kind_${m.kind}` : "unknown_kind" };
  }
  return { revoked: true };
}
