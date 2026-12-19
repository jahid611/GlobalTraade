// Enchaînement des événements Stripe — partagé par `stripe-webhook` (temps
// réel) et `reconcile-stripe` (rattrapage nocturne).
//
// Tout ce qui parle à Stripe ou envoie un e-mail est injecté (`StripePort`,
// `Mailer`) : les tests (stripeFlow.test.ts) rejouent des suites d'événements
// avec une fausse base et un faux Stripe.
//
// Marqueurs posés dans la table `stripe_events` (clé primaire = verrou) :
//   evt_…            un événement reçu par le webhook (idempotence par événement)
//   sess_<session>   une session Checkout LIVRÉE — même clé pour le webhook et le
//                    rattrapage : une session n'est jamais livrée deux fois
//   revoke_<pi>      un achat à l'acte repris après remboursement ou litige
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { fulfillSession, revokeOneOff, type SessionLike } from "./fulfill.ts";
import {
  deliveringEventsBySession,
  isDuplicateError,
  isPaidSession,
  profileForSubscriptionStatus,
  revokeMarker,
  sessionMarker,
  type SubInfo,
} from "./stripeLogic.ts";

export type PaymentIntentInfo = {
  id: string;
  /** secondes (format Stripe) */
  created: number;
  amount?: number | null;
  customer?: string | null;
  metadata: Record<string, string>;
};

/** Ce que l'enchaînement demande à Stripe. */
export interface StripePort {
  getSubscription(id: string): Promise<SubInfo | null>;
  cancelSubscription(id: string): Promise<void>;
  getPaymentIntent(id: string): Promise<PaymentIntentInfo | null>;
}

/** E-mails envoyés au membre (jamais bloquants). */
export interface Mailer {
  checkout?(s: { metadata: Record<string, string> | null; amount_total: number | null; subscription: string | null; payment_intent: string | null }): Promise<unknown>;
  paymentFailed?(invoice: unknown): Promise<unknown>;
  subscriptionEnded?(userId: string, plan?: string): Promise<unknown>;
}

export type FlowResult = { status: number; body: Record<string, unknown> };

type Claim = "claimed" | "duplicate";

/** Pose un marqueur. Doublon = déjà fait ; toute autre erreur est levée (vraie panne). */
export async function claimMarker(admin: SupabaseClient, id: string): Promise<Claim> {
  const { error } = await admin.from("stripe_events").insert({ id });
  if (!error) return "claimed";
  if (isDuplicateError(error)) return "duplicate";
  throw new Error(`marqueur ${id}: ${(error as { message?: string }).message || "erreur base"}`);
}

async function releaseMarker(admin: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await admin.from("stripe_events").delete().eq("id", id).select("id");
  if (error) console.error("[stripe] marqueur non retiré", id, error.message);
  return !!data?.length;
}

async function markerExists(admin: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await admin.from("stripe_events").select("id").eq("id", id).maybeSingle();
  if (error) throw new Error(`lecture marqueur ${id}: ${error.message}`);
  return !!data;
}

type CheckoutSessionObj = {
  id: string;
  payment_status?: string | null;
  amount_total?: number | null;
  customer?: string | null;
  subscription?: string | null;
  payment_intent?: string | null;
  metadata?: Record<string, string> | null;
};

const toSessionLike = (s: CheckoutSessionObj): SessionLike => ({
  id: s.id,
  amount_total: s.amount_total ?? null,
  customer: (s.customer as string) || null,
  subscription: (s.subscription as string) || null,
  metadata: s.metadata || null,
});

/**
 * Livre une session payée, une seule fois (marqueur `sess_<id>`).
 * Lève une exception si la base échoue : les marqueurs posés ici sont retirés,
 * l'appelant renvoie 500 et Stripe (ou le prochain rattrapage) réessaie.
 */
export async function deliverSession(
  admin: SupabaseClient,
  stripe: StripePort,
  s: CheckoutSessionObj,
  opts: { now?: () => number } = {},
): Promise<{ delivered: boolean; duplicate?: boolean; skipped?: string; replacedSubscriptionId?: string }> {
  const marker = sessionMarker(s.id);
  if ((await claimMarker(admin, marker)) === "duplicate") return { delivered: false, duplicate: true };
  try {
    const r = await fulfillSession(admin, toSessionLike(s), { getSubscription: stripe.getSubscription, now: opts.now });
    if (!r.applied) {
      // Rien à livrer (abonnement résilié depuis, ou plus ancien que l'actuel) :
      // le marqueur reste, la session ne sera plus jamais rejouée.
      console.warn("[stripe] session non appliquée", s.id, r.skipped);
      return { delivered: false, skipped: r.skipped };
    }
    // Changement de formule : on résilie l'ancien abonnement, sinon le membre
    // paierait les deux. Un échec ici n'annule pas la livraison (le nouveau
    // plan est acquis) : on le journalise pour le traiter à la main.
    if (r.replacedSubscriptionId) {
      try {
        await stripe.cancelSubscription(r.replacedSubscriptionId);
      } catch (e) {
        console.error("[stripe] ancien abonnement non résilié", r.replacedSubscriptionId, (e as Error).message);
      }
    }
    return { delivered: true, replacedSubscriptionId: r.replacedSubscriptionId };
  } catch (e) {
    await releaseMarker(admin, marker);
    throw e;
  }
}

/** Remboursement total ou litige : reprend un achat à l'acte, une seule fois. */
async function revokePayment(admin: SupabaseClient, stripe: StripePort, piId: string | null | undefined, why: string) {
  if (!piId) return { revoked: false, skipped: "no_payment_intent" };
  const pi = await stripe.getPaymentIntent(piId);
  if (!pi) return { revoked: false, skipped: "payment_intent_not_found" };
  if (!pi.metadata?.user_id || !pi.metadata?.kind || pi.metadata.kind === "subscription") {
    // Facture d'abonnement (ses métadonnées sont sur l'abonnement, pas sur le
    // paiement) ou paiement étranger : rien à reprendre ici.
    console.warn(`[stripe] ${why} sans effet automatique`, piId);
    return { revoked: false, skipped: "not_one_off" };
  }
  const marker = revokeMarker(piId);
  if ((await claimMarker(admin, marker)) === "duplicate") return { revoked: false, skipped: "already_revoked" };
  try {
    const r = await revokeOneOff(admin, pi.metadata, pi.created * 1000);
    return { revoked: r.revoked, skipped: r.skipped };
  } catch (e) {
    await releaseMarker(admin, marker);
    throw e;
  }
}

/** Litige gagné : on rend ce qui avait été repris (si on l'avait repris). */
async function restorePayment(admin: SupabaseClient, stripe: StripePort, piId: string | null | undefined) {
  if (!piId) return { restored: false };
  const marker = revokeMarker(piId);
  if (!(await markerExists(admin, marker))) return { restored: false };
  const pi = await stripe.getPaymentIntent(piId);
  if (!pi) return { restored: false };
  await fulfillSession(admin, {
    id: piId,
    amount_total: pi.amount ?? null,
    customer: pi.customer ?? null,
    metadata: pi.metadata,
  }, { getSubscription: stripe.getSubscription });
  // Le marqueur retiré, un nouveau litige sur ce paiement pourra de nouveau reprendre l'achat.
  await releaseMarker(admin, marker);
  return { restored: true };
}

type StripeEventLike = { id: string; type: string; data: { object: any } };

const ok = (body: Record<string, unknown> = {}): FlowResult => ({ status: 200, body: { received: true, ...body } });

/**
 * Traite un événement Stripe déjà authentifié (signature vérifiée par l'appelant).
 * Renvoie le code HTTP à répondre à Stripe : 500 = « réessayez plus tard ».
 */
export async function handleStripeEvent(
  admin: SupabaseClient,
  stripe: StripePort,
  event: StripeEventLike,
  mail: Mailer = {},
  opts: { now?: () => number } = {},
): Promise<FlowResult> {
  // Idempotence : chaque événement n'est traité qu'une fois. Mais une PANNE de
  // la base n'est pas un doublon : on répond 500 pour que Stripe réessaie,
  // sinon l'événement (donc le paiement) serait perdu.
  let claim: Claim;
  try {
    claim = await claimMarker(admin, event.id);
  } catch (e) {
    console.error("[stripe-webhook] marqueur d'idempotence non écrit", event.id, (e as Error).message);
    return { status: 500, body: { error: "base indisponible, réessayer" } };
  }
  if (claim === "duplicate") return ok({ duplicate: true });

  try {
    const obj = event.data.object;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = obj as CheckoutSessionObj;
        // Session terminée mais pas encore encaissée (paiement différé) : on
        // attend async_payment_succeeded avant de livrer quoi que ce soit.
        if (s.payment_status === "unpaid") return ok({ waiting: true });
        const r = await deliverSession(admin, stripe, s, opts);
        if (r.duplicate) {
          // Déjà livrée (par un autre événement de la même session ou par le
          // rattrapage). On retire le marqueur de CET événement : seul `sess_…`
          // fait foi pour cette session.
          await releaseMarker(admin, event.id);
          return ok({ duplicate: true });
        }
        if (r.delivered && mail.checkout) {
          // Mail de confirmation (formule, mise en avant, déblocage) — jamais bloquant.
          try {
            await mail.checkout({
              metadata: s.metadata || null,
              amount_total: s.amount_total ?? null,
              subscription: s.subscription || null,
              payment_intent: s.payment_intent || null,
            });
          } catch (e) {
            console.error("[stripe-webhook] mail de confirmation", (e as Error).message);
          }
        }
        return ok({ delivered: r.delivered, skipped: r.skipped });
      }

      case "customer.subscription.deleted": {
        // On ne repasse en gratuit que si c'est bien l'abonnement EN COURS du
        // membre qui s'arrête — pas l'ancien, résilié lors d'un changement de formule.
        const sub = obj as { id: string; metadata?: Record<string, string> };
        const userId = sub.metadata?.user_id;
        if (userId) {
          const { data: ended, error } = await admin.from("profiles")
            .update({ plan_type: "free", stripe_subscription_id: null })
            .eq("id", userId).eq("stripe_subscription_id", sub.id).select("id");
          if (error) throw new Error(`fin d'abonnement: ${error.message}`);
          if (ended?.length && mail.subscriptionEnded) {
            try { await mail.subscriptionEnded(userId, sub.metadata?.plan); } catch { /* jamais bloquant */ }
          }
        }
        return ok();
      }

      case "customer.subscription.updated": {
        // Changement de formule, impayé, reprise… On aligne le plan sur l'état
        // réel de l'abonnement. Un impayé repasse en gratuit mais GARDE
        // l'identifiant : la caisse refuse alors un second abonnement.
        const sub = obj as { id: string; status: string; metadata?: Record<string, string> };
        const userId = sub.metadata?.user_id;
        if (userId) {
          const { data: prof, error: readErr } = await admin.from("profiles")
            .select("stripe_subscription_id").eq("id", userId).maybeSingle();
          if (readErr) throw new Error(`abonnement (lecture): ${readErr.message}`);
          const current = (prof?.stripe_subscription_id as string | null) || null;
          // Un événement sur un ancien abonnement ne touche pas au plan.
          if (!current || current === sub.id) {
            const next = profileForSubscriptionStatus(sub.status, sub.metadata?.plan);
            const { error } = await admin.from("profiles").update({
              plan_type: next.plan_type,
              stripe_subscription_id: next.keepId ? sub.id : null,
            }).eq("id", userId);
            if (error) throw new Error(`abonnement: ${error.message}`);
          }
        }
        return ok();
      }

      case "invoice.payment_failed": {
        if (mail.paymentFailed) {
          try { await mail.paymentFailed(obj); } catch { /* jamais bloquant */ }
        }
        return ok();
      }

      case "charge.refunded": {
        // Remboursement : on ne reprend qu'un remboursement TOTAL (un geste
        // commercial partiel laisse l'achat en place).
        const charge = obj as { refunded?: boolean; payment_intent?: string | null };
        if (!charge.refunded) return ok({ partial: true });
        return ok(await revokePayment(admin, stripe, charge.payment_intent, "remboursement"));
      }

      case "charge.dispute.created": {
        // Litige (opposition bancaire) : l'argent est retenu par la banque, on
        // reprend l'achat. Il sera rendu si le litige est gagné.
        const dispute = obj as { payment_intent?: string | null };
        return ok(await revokePayment(admin, stripe, dispute.payment_intent, "litige"));
      }

      case "charge.dispute.closed": {
        const dispute = obj as { status?: string; payment_intent?: string | null };
        if (dispute.status === "won") return ok(await restorePayment(admin, stripe, dispute.payment_intent));
        return ok({ status: dispute.status });
      }

      default:
        return ok({ ignored: event.type });
    }
  } catch (e) {
    // Le marqueur de l'événement a été posé AVANT le traitement : on le retire,
    // sinon la nouvelle tentative de Stripe répondrait « déjà traité » et le
    // paiement resterait sans effet, définitivement.
    await releaseMarker(admin, event.id);
    console.error("[stripe-webhook]", event.type, event.id, (e as Error).message);
    return { status: 500, body: { error: `traitement: ${(e as Error).message}` } };
  }
}

/** Nombre de jours maximum rattrapés : Stripe ne garde ses événements que 30 jours. */
export const RECONCILE_MAX_DAYS = 30;

type SessionForReconcile = CheckoutSessionObj & { mode?: string | null; status?: string | null };

/**
 * Rattrapage : livre les sessions payées qui ne l'ont jamais été.
 *
 * Une session est considérée comme livrée si :
 *   - son marqueur `sess_<id>` existe (webhook actuel ou rattrapage précédent) ;
 *   - OU l'un de ses événements de livraison a été traité par l'ANCIEN webhook
 *     (marqueur `evt_…`, posé avant l'arrivée des marqueurs de session). On
 *     pose alors `sess_<id>` pour ne plus avoir à le vérifier.
 * Le contenu de la base n'est plus jamais deviné (« le plan vaut déjà Pro ? ») :
 * c'est ce qui faisait rejouer une vieille session Pro par-dessus un Business.
 */
export async function reconcileSessions(
  admin: SupabaseClient,
  stripe: StripePort,
  sessions: AsyncIterable<SessionForReconcile> | Iterable<SessionForReconcile>,
  events: Parameters<typeof deliveringEventsBySession>[0],
  opts: { now?: () => number } = {},
) {
  const deliveringEvents = deliveringEventsBySession(events);
  const repaired: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  const failed: { id: string; error: string }[] = [];
  let scanned = 0;

  for await (const s of sessions as AsyncIterable<SessionForReconcile>) {
    scanned++;
    if (!isPaidSession(s) || !s.metadata?.user_id) continue;
    try {
      if (await markerExists(admin, sessionMarker(s.id))) continue;
      const legacy = deliveringEvents.get(s.id) || [];
      let deliveredByLegacy = false;
      for (const evtId of legacy) {
        if (await markerExists(admin, evtId)) { deliveredByLegacy = true; break; }
      }
      if (deliveredByLegacy) {
        await claimMarker(admin, sessionMarker(s.id));
        continue;
      }
      const r = await deliverSession(admin, stripe, s, opts);
      if (r.delivered) repaired.push(s.id);
      else if (r.skipped) skipped.push({ id: s.id, reason: r.skipped });
    } catch (e) {
      failed.push({ id: s.id, error: (e as Error).message });
    }
  }
  return { scanned, repaired, skipped, failed };
}
