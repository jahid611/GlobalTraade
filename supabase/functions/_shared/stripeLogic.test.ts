// Tests des règles de paiement (sans réseau ni base).
// Lancer : deno test supabase/functions/_shared/
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  decideBoostPurchase,
  decideSubscriptionFulfill,
  decideSubscriptionPurchase,
  decideUnlockPurchase,
  deliveringEventsBySession,
  extendBoost,
  isDuplicateError,
  isPaidSession,
  profileForSubscriptionStatus,
  shrinkBoost,
  sirensFromMetadata,
  validateTargetShape,
  type SubInfo,
} from "./stripeLogic.ts";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const DAY = 864e5;
const iso = (ms: number) => new Date(ms).toISOString();
const sub = (id: string, status: string, created: number, plan?: string): SubInfo =>
  ({ id, status, created, metadata: plan ? { plan } : {} });

Deno.test("mise en avant : s'ajoute à celle qui court, repart de maintenant sinon", () => {
  assertEquals(extendBoost(null, NOW), iso(NOW + 30 * DAY));
  assertEquals(extendBoost(iso(NOW + 10 * DAY), NOW), iso(NOW + 40 * DAY));
  assertEquals(extendBoost(iso(NOW - 5 * DAY), NOW), iso(NOW + 30 * DAY));
  assertEquals(extendBoost("pas une date", NOW), iso(NOW + 30 * DAY));
});

Deno.test("mise en avant : un remboursement retire les jours payés", () => {
  assertEquals(shrinkBoost(iso(NOW + 40 * DAY), NOW), iso(NOW + 10 * DAY));
  assertEquals(shrinkBoost(iso(NOW + 20 * DAY), NOW), null);
  assertEquals(shrinkBoost(null, NOW), null);
});

Deno.test("abonnement : une session n'est appliquée que si son abonnement est actif", () => {
  assertEquals(
    decideSubscriptionFulfill({ sessionSubscriptionId: "sub_pro", previousId: null, newSub: sub("sub_pro", "canceled", 1), previousSub: null }),
    { apply: false, reason: "inactive" },
  );
  assertEquals(
    decideSubscriptionFulfill({ sessionSubscriptionId: "sub_pro", previousId: null, newSub: null, previousSub: null }),
    { apply: false, reason: "inactive" },
  );
  assertEquals(
    decideSubscriptionFulfill({ sessionSubscriptionId: null, previousId: null, newSub: null, previousSub: null }),
    { apply: false, reason: "no_subscription" },
  );
  assertEquals(
    decideSubscriptionFulfill({ sessionSubscriptionId: "sub_pro", previousId: "sub_pro", newSub: sub("sub_pro", "active", 1), previousSub: null }),
    { apply: true },
  );
});

Deno.test("abonnement : jamais par-dessus un abonnement plus récent", () => {
  // Vieille session Pro (encore active par erreur) alors que Business, plus récent, court.
  assertEquals(
    decideSubscriptionFulfill({
      sessionSubscriptionId: "sub_pro", previousId: "sub_biz",
      newSub: sub("sub_pro", "active", 100), previousSub: sub("sub_biz", "active", 200),
    }),
    { apply: false, reason: "older_than_current" },
  );
  // Passage Pro → Business : l'ancien est résilié.
  assertEquals(
    decideSubscriptionFulfill({
      sessionSubscriptionId: "sub_biz", previousId: "sub_pro",
      newSub: sub("sub_biz", "active", 200), previousSub: sub("sub_pro", "active", 100),
    }),
    { apply: true, cancelPrevious: "sub_pro" },
  );
  // Ancien déjà résilié : rien à résilier.
  assertEquals(
    decideSubscriptionFulfill({
      sessionSubscriptionId: "sub_biz", previousId: "sub_pro",
      newSub: sub("sub_biz", "active", 200), previousSub: sub("sub_pro", "canceled", 100),
    }),
    { apply: true },
  );
});

Deno.test("abonnement : l'impayé garde l'identifiant, la résiliation l'efface", () => {
  assertEquals(profileForSubscriptionStatus("active", "business"), { plan_type: "business", keepId: true });
  assertEquals(profileForSubscriptionStatus("trialing", undefined), { plan_type: "pro", keepId: true });
  assertEquals(profileForSubscriptionStatus("past_due", "pro"), { plan_type: "free", keepId: true });
  assertEquals(profileForSubscriptionStatus("unpaid", "pro"), { plan_type: "free", keepId: true });
  assertEquals(profileForSubscriptionStatus("canceled", "pro"), { plan_type: "free", keepId: false });
  assertEquals(profileForSubscriptionStatus("incomplete_expired", "pro"), { plan_type: "free", keepId: false });
});

Deno.test("caisse : pas de second abonnement pendant un impayé", () => {
  const r = decideSubscriptionPurchase({ plan: "pro", currentPlan: "free", existing: sub("sub_1", "past_due", 1, "pro") });
  assertEquals(r.ok ? null : r.code, "subscription_unpaid");
  assert(decideSubscriptionPurchase({ plan: "pro", currentPlan: "free", existing: sub("sub_1", "canceled", 1, "pro") }).ok);
  assert(decideSubscriptionPurchase({ plan: "pro", currentPlan: "free", existing: null }).ok);
  assert(decideSubscriptionPurchase({ plan: "business", currentPlan: "pro", existing: sub("sub_1", "active", 1, "pro") }).ok);
  const same = decideSubscriptionPurchase({ plan: "pro", currentPlan: "pro", existing: sub("sub_1", "active", 1, "pro") });
  assertEquals(same.ok ? null : same.code, "already_subscribed");
  const lower = decideSubscriptionPurchase({ plan: "pro", currentPlan: "business", existing: sub("sub_1", "active", 1, "business") });
  assertEquals(lower.ok ? null : lower.code, "plan_lower");
  const bad = decideSubscriptionPurchase({ plan: "gold", currentPlan: "free", existing: null });
  assertEquals(bad.ok ? null : bad.status, 400);
});

Deno.test("caisse : cible validée avant paiement", () => {
  const id = "0b6c5f0e-1234-4abc-8def-0123456789ab";
  assert(validateTargetShape({ type: "listing", id }).ok);
  assertEquals((validateTargetShape({ type: "listing", id: "1 OR 1=1" }) as any).code, "invalid_target");
  assertEquals((validateTargetShape({ type: "profiles", id }) as any).code, "invalid_target");
  assertEquals((validateTargetShape(null) as any).code, "invalid_target");
});

Deno.test("caisse : un déblocage inutile ou déjà possédé est refusé", () => {
  const target = { exists: true, ownerId: "seller", isPublic: true };
  const code = (r: { ok: boolean; code?: string }) => (r.ok ? "ok" : r.code);
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "free", target, alreadyUnlocked: false })), "ok");
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "free", target, alreadyUnlocked: true })), "already_unlocked");
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "pro", target, alreadyUnlocked: false })), "plan_includes");
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "free", isAdmin: true, target, alreadyUnlocked: false })), "plan_includes");
  assertEquals(code(decideUnlockPurchase({ userId: "seller", plan: "free", target, alreadyUnlocked: false })), "own_target");
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "free", target: { exists: false }, alreadyUnlocked: false })), "target_not_found");
  assertEquals(code(decideUnlockPurchase({ userId: "u", plan: "free", target: { ...target, isPublic: false }, alreadyUnlocked: false })), "target_unavailable");
});

Deno.test("caisse : mise en avant réservée à l'auteur d'un contenu en ligne", () => {
  const code = (r: { ok: boolean; code?: string }) => (r.ok ? "ok" : r.code);
  assertEquals(code(decideBoostPurchase({ userId: "seller", target: { exists: true, ownerId: "seller", isPublic: true } })), "ok");
  assertEquals(code(decideBoostPurchase({ userId: "u", target: { exists: true, ownerId: "seller", isPublic: true } })), "not_owner");
  assertEquals(code(decideBoostPurchase({ userId: "seller", target: { exists: true, ownerId: "seller", isPublic: false } })), "target_unavailable");
  assertEquals(code(decideBoostPurchase({ userId: "seller", target: { exists: false } })), "target_not_found");
});

Deno.test("rattrapage : seuls les événements qui ont livré comptent", () => {
  const m = deliveringEventsBySession([
    { id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_a", payment_status: "unpaid" } } },
    { id: "evt_2", type: "checkout.session.async_payment_succeeded", data: { object: { id: "cs_a", payment_status: "paid" } } },
    { id: "evt_3", type: "checkout.session.completed", data: { object: { id: "cs_b", payment_status: "paid" } } },
    { id: "evt_4", type: "invoice.paid", data: { object: { id: "in_1" } } },
  ]);
  assertEquals(m.get("cs_a"), ["evt_2"]);
  assertEquals(m.get("cs_b"), ["evt_3"]);
  assertEquals(m.size, 2);
});

Deno.test("divers : session payée, doublons, SIREN", () => {
  assert(isPaidSession({ status: "complete", payment_status: "paid", mode: "payment" }));
  assert(isPaidSession({ status: "complete", payment_status: "no_payment_required", mode: "subscription" }));
  assert(!isPaidSession({ status: "open", payment_status: "paid", mode: "payment" }));
  assert(!isPaidSession({ status: "complete", payment_status: "unpaid", mode: "payment" }));
  assert(isDuplicateError({ code: "23505" }));
  assert(!isDuplicateError({ code: "08006", message: "connection failure" }));
  assertEquals(sirensFromMetadata({ target_ids: "123456789, 123456789,abc,987654321" }), ["123456789", "987654321"]);
  assertEquals(sirensFromMetadata({ target_id: "123456789" }), ["123456789"]);
});
