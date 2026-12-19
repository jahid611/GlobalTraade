// Règles de paiement Stripe, sans aucun accès réseau ni base : de simples
// décisions, testables avec `deno test` (voir stripeLogic.test.ts).
//
// Utilisées par :
//   - _shared/fulfill.ts et _shared/stripeFlow.ts (webhook + rattrapage nocturne)
//   - create-checkout-session (ce que le membre a le droit d'acheter)
//
// Aucun import : ce fichier doit rester chargeable partout (Deno, tests).

/** Durée d'une mise en avant payée (10 €). */
export const BOOST_DAYS = 30;
const DAY_MS = 864e5;

/** Contenus qu'on peut débloquer ou mettre en avant, et leur table. */
export const TABLE_BY_TYPE: Record<string, "listings" | "projects" | "search_ads"> = {
  listing: "listings",
  project: "projects",
  search_ad: "search_ads",
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SIREN_RE = /^\d{9}$/;

/** Préfixes des marqueurs posés dans `stripe_events` (clé primaire texte). */
export const sessionMarker = (sessionId: string) => `sess_${sessionId}`;
export const revokeMarker = (paymentIntentId: string) => `revoke_${paymentIntentId}`;

/** Vrai si l'erreur Postgres/PostgREST est une violation d'unicité (marqueur déjà posé). */
export function isDuplicateError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { code?: string; message?: string };
  return e.code === "23505" || /duplicate key/i.test(e.message || "");
}

// ── Abonnements ─────────────────────────────────────────────────────────────

/** Statuts Stripe qui donnent accès à la formule. */
export const isLiveStatus = (status?: string | null) => status === "active" || status === "trialing";

/** L'abonnement existe encore chez Stripe (il peut être relancé, réglé, repris). */
export const isAliveStatus = (status?: string | null) =>
  !!status && status !== "canceled" && status !== "incomplete_expired";

export type SubInfo = {
  id: string;
  status: string;
  /** date de création, en secondes (format Stripe) */
  created: number;
  metadata?: Record<string, string> | null;
};

/**
 * Ce que devient le profil quand Stripe annonce un changement d'abonnement
 * (customer.subscription.updated).
 *
 *  - actif / en essai : la formule payée ;
 *  - impayé, incomplet, suspendu : retour au gratuit MAIS l'identifiant est
 *    gardé, pour que la caisse refuse un second abonnement (le membre règle
 *    l'impayé depuis « Gérer mon abonnement ») ;
 *  - résilié / expiré : gratuit, identifiant effacé.
 */
export function profileForSubscriptionStatus(status: string, metaPlan?: string | null): {
  plan_type: "free" | "pro" | "business";
  keepId: boolean;
} {
  if (isLiveStatus(status)) return { plan_type: metaPlan === "business" ? "business" : "pro", keepId: true };
  return { plan_type: "free", keepId: isAliveStatus(status) };
}

export type SubscriptionDecision =
  | { apply: true; cancelPrevious?: string }
  | { apply: false; reason: "no_subscription" | "inactive" | "older_than_current" };

/**
 * Faut-il appliquer la formule d'une session Checkout d'abonnement ?
 *
 * Une session peut être rejouée bien après coup (rattrapage nocturne, nouvel
 * envoi de Stripe). On ne l'applique que si son abonnement est TOUJOURS actif
 * chez Stripe, et jamais par-dessus un abonnement plus récent : sinon une
 * ancienne session Pro, rejouée, écraserait (et ferait résilier) le Business
 * en cours.
 *
 * `cancelPrevious` : l'ancien abonnement, remplacé par celui-ci (passage de Pro
 * à Business), à résilier chez Stripe pour ne pas le facturer deux fois.
 */
export function decideSubscriptionFulfill(input: {
  sessionSubscriptionId: string | null | undefined;
  previousId: string | null | undefined;
  newSub: SubInfo | null;
  previousSub: SubInfo | null;
}): SubscriptionDecision {
  const { sessionSubscriptionId, previousId, newSub, previousSub } = input;
  if (!sessionSubscriptionId) return { apply: false, reason: "no_subscription" };
  if (!newSub || !isLiveStatus(newSub.status)) return { apply: false, reason: "inactive" };
  if (previousId && previousId !== sessionSubscriptionId) {
    if (previousSub && isLiveStatus(previousSub.status) && previousSub.created > newSub.created) {
      return { apply: false, reason: "older_than_current" };
    }
    return previousSub && isAliveStatus(previousSub.status)
      ? { apply: true, cancelPrevious: previousId }
      : { apply: true };
  }
  return { apply: true };
}

// ── Mises en avant ──────────────────────────────────────────────────────────

/** Une mise en avant achetée s'AJOUTE à celle qui court encore. */
export function extendBoost(currentIso: string | null | undefined, now: number, days = BOOST_DAYS): string {
  const current = currentIso ? new Date(currentIso).getTime() : NaN;
  const from = Number.isFinite(current) ? Math.max(now, current) : now;
  return new Date(from + days * DAY_MS).toISOString();
}

/** Remboursement / litige : on retire les jours payés ; plus rien à courir → null. */
export function shrinkBoost(currentIso: string | null | undefined, now: number, days = BOOST_DAYS): string | null {
  const current = currentIso ? new Date(currentIso).getTime() : NaN;
  if (!Number.isFinite(current)) return null;
  const next = current - days * DAY_MS;
  return next > now ? new Date(next).toISOString() : null;
}

// ── Prospection ────────────────────────────────────────────────────────────

/** SIREN réglés par une session (`target_ids` « a,b,c » ou `target_id`), dédoublonnés et valides. */
export function sirensFromMetadata(m: Record<string, string>): string[] {
  const raw = m.target_ids ? m.target_ids.split(",") : [m.target_id];
  return [...new Set(raw.map((x) => (x || "").trim()))].filter((x) => SIREN_RE.test(x));
}

export const yearMonthOf = (epochMs: number) => new Date(epochMs).toISOString().slice(0, 7);

// ── Rattrapage nocturne ─────────────────────────────────────────────────────

type EventLike = { id: string; type: string; data: { object: { id?: string; payment_status?: string | null } } };

/**
 * Événements Stripe qui ont réellement LIVRÉ une session (hors « session
 * terminée mais paiement encore en attente »), regroupés par session.
 * Sert au rattrapage : une session dont un de ces événements a été traité par
 * l'ancien webhook (qui ne posait pas encore de marqueur `sess_…`) est déjà livrée.
 */
export function deliveringEventsBySession(events: EventLike[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of events) {
    if (e.type !== "checkout.session.completed" && e.type !== "checkout.session.async_payment_succeeded") continue;
    const s = e.data?.object;
    if (!s?.id || s.payment_status === "unpaid") continue;
    out.set(s.id, [...(out.get(s.id) || []), e.id]);
  }
  return out;
}

/** Une session Checkout est-elle payée (donc à livrer) ? */
export function isPaidSession(s: { payment_status?: string | null; mode?: string | null; status?: string | null }): boolean {
  if (s.status !== "complete") return false;
  // Abonnement : `payment_status` reste `no_payment_required` sur certains flux.
  return s.payment_status === "paid" || s.mode === "subscription";
}

// ── Caisse : ce que le membre a le droit d'acheter ─────────────────────────

export type PurchaseRefusal = { ok: false; status: number; code: string; error: string };
export type PurchaseOk = { ok: true };
const refuse = (status: number, code: string, error: string): PurchaseRefusal => ({ ok: false, status, code, error });

const PLAN_RANK: Record<string, number> = { free: 0, pro: 1, business: 2 };

/**
 * Nouvel abonnement. `existing` = l'abonnement rattaché au profil, tel que
 * Stripe le décrit (null s'il n'existe plus).
 */
export function decideSubscriptionPurchase(input: {
  plan: unknown;
  currentPlan: string | null | undefined;
  existing: SubInfo | null;
}): PurchaseOk | PurchaseRefusal {
  const { plan, existing } = input;
  if (plan !== "pro" && plan !== "business") return refuse(400, "invalid_plan", "Formule invalide.");
  if (!existing || !isAliveStatus(existing.status)) return { ok: true };
  // Impayé, incomplet, suspendu : on règle l'abonnement existant, on n'en
  // ouvre pas un second (il serait facturé en double à la reprise).
  if (!isLiveStatus(existing.status)) {
    return refuse(409, "subscription_unpaid",
      "Votre abonnement a un paiement en attente. Mettez à jour votre moyen de paiement dans « Gérer mon abonnement ».");
  }
  const current = existing.metadata?.plan || input.currentPlan || "free";
  // Même formule ou formule inférieure : refus. Monter en gamme reste permis
  // (l'ancien abonnement est résilié par le webhook après paiement).
  if ((PLAN_RANK[plan] ?? 0) <= (PLAN_RANK[current] ?? 0)) {
    return plan === current
      ? refuse(409, "already_subscribed", "Vous avez déjà cette formule.")
      : refuse(409, "plan_lower", "Votre formule actuelle inclut déjà celle-ci. Pour en changer, gérez votre abonnement.");
  }
  return { ok: true };
}

/** Cible d'un déblocage ou d'une mise en avant, lue en base par la caisse. */
export type TargetState = {
  exists: boolean;
  ownerId?: string | null;
  /** en ligne : annonce non en pause, recherche active (un projet est toujours visible) */
  isPublic?: boolean;
};

/** Forme de la cible envoyée par le navigateur : type connu + identifiant UUID. */
export function validateTargetShape(target: unknown): { ok: true; type: string; id: string } | PurchaseRefusal {
  const t = (target || {}) as { type?: unknown; id?: unknown };
  const type = typeof t.type === "string" ? t.type : "";
  const id = typeof t.id === "string" ? t.id.trim() : "";
  if (!TABLE_BY_TYPE[type] || !UUID_RE.test(id)) {
    return refuse(400, "invalid_target", "Élément à payer invalide.");
  }
  return { ok: true, type, id };
}

/** Déblocage à 5 € : seulement s'il apporte quelque chose au membre. */
export function decideUnlockPurchase(input: {
  userId: string;
  plan: string | null | undefined;
  isAdmin?: boolean | null;
  target: TargetState;
  alreadyUnlocked: boolean;
}): PurchaseOk | PurchaseRefusal {
  const { target } = input;
  if (!target.exists) return refuse(404, "target_not_found", "Cette annonce n'existe plus.");
  if (target.ownerId && target.ownerId === input.userId) {
    return refuse(409, "own_target", "C'est votre propre annonce : vous y avez déjà accès.");
  }
  if (!target.isPublic) return refuse(409, "target_unavailable", "Cette annonce n'est pas en ligne en ce moment.");
  if (input.plan === "pro" || input.plan === "business" || input.isAdmin) {
    return refuse(409, "plan_includes", "Votre formule donne déjà accès à tout le contenu : ce déblocage serait inutile.");
  }
  if (input.alreadyUnlocked) return refuse(409, "already_unlocked", "Vous avez déjà débloqué cette annonce.");
  return { ok: true };
}

/** Mise en avant à 10 € : réservée à l'auteur, sur un contenu en ligne. */
export function decideBoostPurchase(input: { userId: string; target: TargetState }): PurchaseOk | PurchaseRefusal {
  const { target } = input;
  if (!target.exists) return refuse(404, "target_not_found", "Cette annonce n'existe plus.");
  if (target.ownerId !== input.userId) {
    return refuse(403, "not_owner", "Seul l'auteur de l'annonce peut la mettre en avant.");
  }
  if (!target.isPublic) return refuse(409, "target_unavailable", "Cette annonce n'est pas en ligne en ce moment.");
  return { ok: true };
}
