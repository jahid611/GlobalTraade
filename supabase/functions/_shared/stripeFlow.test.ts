// Enchaînements d'événements Stripe : webhook, rattrapage nocturne, livraison,
// remboursements et litiges — rejoués sur une fausse base et un faux Stripe.
// Lancer : deno test supabase/functions/_shared/
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { FakeDb } from "./testing/fakeDb.ts";
import { handleStripeEvent, reconcileSessions, type PaymentIntentInfo, type StripePort } from "./stripeFlow.ts";
import type { SubInfo } from "./stripeLogic.ts";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const DAY = 864e5;
const iso = (ms: number) => new Date(ms).toISOString();
const clock = { now: () => NOW };
const LISTING = "0b6c5f0e-1234-4abc-8def-0123456789ab";

class FakeStripe implements StripePort {
  subs = new Map<string, SubInfo>();
  pis = new Map<string, PaymentIntentInfo>();
  canceled: string[] = [];
  getSubscription = async (id: string) => this.subs.get(id) ?? null;
  cancelSubscription = async (id: string) => {
    this.canceled.push(id);
    const s = this.subs.get(id);
    if (s) s.status = "canceled";
  };
  getPaymentIntent = async (id: string) => this.pis.get(id) ?? null;
}

const db = (seed: Record<string, any[]> = {}) =>
  new FakeDb({
    profiles: [{ id: "u1", plan_type: "free", stripe_subscription_id: null, stripe_customer_id: null }],
    listings: [{ id: LISTING, owner_id: "seller", status: "active", boosted_until: null }],
    listing_unlocks: [],
    prospection_contacts: [],
    stripe_events: [],
    ...seed,
  });

const admin = (d: FakeDb) => d as any;

const subSession = (id: string, sub: string, plan: string) => ({
  id, mode: "subscription", status: "complete", payment_status: "paid", customer: "cus_1", subscription: sub,
  metadata: { user_id: "u1", kind: "subscription", plan },
});
const oneOffSession = (id: string, kind: string, extra: Record<string, string> = {}, pi = `pi_${id}`) => ({
  id, mode: "payment", status: "complete", payment_status: "paid", customer: "cus_1", payment_intent: pi, amount_total: 1000,
  metadata: { user_id: "u1", kind, target_type: "listing", target_id: LISTING, ...extra },
});
const completed = (evtId: string, session: any) => ({ id: evtId, type: "checkout.session.completed", data: { object: session } });
const profile = (d: FakeDb) => d.rows("profiles")[0];
const boostedUntil = (d: FakeDb) => d.rows("listings")[0].boosted_until;

Deno.test("B1 : la nuit, une vieille session Pro n'écrase pas le Business en cours", async () => {
  const d = db();
  const stripe = new FakeStripe();
  stripe.subs.set("sub_pro", { id: "sub_pro", status: "active", created: 100, metadata: { plan: "pro" } });
  stripe.subs.set("sub_biz", { id: "sub_biz", status: "active", created: 200, metadata: { plan: "business" } });
  const s1 = subSession("cs_pro", "sub_pro", "pro");
  const s2 = subSession("cs_biz", "sub_biz", "business");

  assertEquals((await handleStripeEvent(admin(d), stripe, completed("evt_1", s1), {}, clock)).status, 200);
  assertEquals(profile(d).plan_type, "pro");
  assertEquals((await handleStripeEvent(admin(d), stripe, completed("evt_2", s2), {}, clock)).status, 200);
  assertEquals(profile(d).plan_type, "business");
  assertEquals(stripe.canceled, ["sub_pro"]); // passage Pro → Business : l'ancien est résilié

  // Rattrapage nocturne sur les deux sessions : rien n'est rejoué.
  const r = await reconcileSessions(admin(d), stripe, [s1, s2], [completed("evt_1", s1), completed("evt_2", s2)], clock);
  assertEquals(r.repaired, []);
  assertEquals(profile(d).plan_type, "business");
  assertEquals(profile(d).stripe_subscription_id, "sub_biz");
  assertEquals(stripe.canceled, ["sub_pro"]); // le Business n'a jamais été résilié
});

Deno.test("B1 : sessions traitées par l'ANCIEN webhook (marqueur evt seulement) reconnues", async () => {
  const s1 = subSession("cs_pro", "sub_pro", "pro");
  const s2 = subSession("cs_biz", "sub_biz", "business");
  const d = db({
    profiles: [{ id: "u1", plan_type: "business", stripe_subscription_id: "sub_biz" }],
    stripe_events: [{ id: "evt_old_1" }, { id: "evt_old_2" }],
  });
  const stripe = new FakeStripe();
  stripe.subs.set("sub_pro", { id: "sub_pro", status: "active", created: 100 }); // résiliation ratée, encore active
  stripe.subs.set("sub_biz", { id: "sub_biz", status: "active", created: 200 });
  const r = await reconcileSessions(admin(d), stripe, [s1, s2], [completed("evt_old_1", s1), completed("evt_old_2", s2)], clock);
  assertEquals(r.repaired, []);
  assertEquals(profile(d).plan_type, "business");
  assertEquals(stripe.canceled, []);
  // Les marqueurs de session sont posés : la vérification ne se refera plus.
  assert(d.rows("stripe_events").some((e) => e.id === "sess_cs_pro"));
  assert(d.rows("stripe_events").some((e) => e.id === "sess_cs_biz"));
});

Deno.test("B1 : une session Pro dont l'abonnement est résilié n'est jamais rejouée", async () => {
  const d = db();
  const stripe = new FakeStripe();
  stripe.subs.set("sub_pro", { id: "sub_pro", status: "canceled", created: 100 });
  const r = await reconcileSessions(admin(d), stripe, [subSession("cs_pro", "sub_pro", "pro")], [], clock);
  assertEquals(r.repaired, []);
  assertEquals(r.skipped, [{ id: "cs_pro", reason: "inactive" }]);
  assertEquals(profile(d).plan_type, "free");
});

Deno.test("B1 : une session Pro plus ancienne que le Business actif est ignorée, sans rien résilier", async () => {
  const d = db({ profiles: [{ id: "u1", plan_type: "business", stripe_subscription_id: "sub_biz" }] });
  const stripe = new FakeStripe();
  stripe.subs.set("sub_pro", { id: "sub_pro", status: "active", created: 100 });
  stripe.subs.set("sub_biz", { id: "sub_biz", status: "active", created: 200 });
  const r = await reconcileSessions(admin(d), stripe, [subSession("cs_pro", "sub_pro", "pro")], [], clock);
  assertEquals(r.skipped, [{ id: "cs_pro", reason: "older_than_current" }]);
  assertEquals(profile(d).plan_type, "business");
  assertEquals(stripe.canceled, []);
});

Deno.test("rattrapage : un paiement dont l'événement s'est perdu est livré une fois", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const s = oneOffSession("cs_unlock", "unlock");
  const r1 = await reconcileSessions(admin(d), stripe, [s], [], clock);
  assertEquals(r1.repaired, ["cs_unlock"]);
  assertEquals(d.rows("listing_unlocks").length, 1);
  const r2 = await reconcileSessions(admin(d), stripe, [s], [], clock);
  assertEquals(r2.repaired, []);
  // Le webhook arrive en retard : rien n'est livré deux fois.
  const late = await handleStripeEvent(admin(d), stripe, completed("evt_late", s), {}, clock);
  assertEquals(late.body.duplicate, true);
  assertEquals(d.rows("listing_unlocks").length, 1);
  assert(!d.rows("stripe_events").some((e) => e.id === "evt_late"));
});

Deno.test("B2 : panne de la base sur le marqueur = 500 (Stripe réessaie), pas « déjà traité »", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const evt = completed("evt_1", oneOffSession("cs_1", "unlock"));
  d.failNext("stripe_events", "insert");
  const r1 = await handleStripeEvent(admin(d), stripe, evt, {}, clock);
  assertEquals(r1.status, 500);
  assertEquals(d.rows("listing_unlocks").length, 0);
  const r2 = await handleStripeEvent(admin(d), stripe, evt, {}, clock);
  assertEquals(r2.status, 200);
  assertEquals(d.rows("listing_unlocks").length, 1);
  // Vrai doublon : 200 sans effet.
  const r3 = await handleStripeEvent(admin(d), stripe, evt, {}, clock);
  assertEquals(r3.status, 200);
  assertEquals(r3.body.duplicate, true);
});

Deno.test("échec de livraison : marqueurs retirés, la nouvelle tentative livre", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const evt = completed("evt_1", oneOffSession("cs_1", "unlock"));
  d.failNext("listing_unlocks", "upsert");
  assertEquals((await handleStripeEvent(admin(d), stripe, evt, {}, clock)).status, 500);
  assertEquals(d.rows("stripe_events"), []);
  assertEquals((await handleStripeEvent(admin(d), stripe, evt, {}, clock)).status, 200);
  assertEquals(d.rows("listing_unlocks").length, 1);
});

Deno.test("B4 : deux mises en avant s'additionnent ; deux événements d'une même session, non", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const a = oneOffSession("cs_a", "boost");
  await handleStripeEvent(admin(d), stripe, completed("evt_a1", a), {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 30 * DAY));
  // Même session, second événement (async_payment_succeeded) : pas de second ajout.
  await handleStripeEvent(admin(d), stripe, { id: "evt_a2", type: "checkout.session.async_payment_succeeded", data: { object: a } }, {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 30 * DAY));
  // Second achat : 60 jours.
  await handleStripeEvent(admin(d), stripe, completed("evt_b", oneOffSession("cs_b", "boost")), {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 60 * DAY));
});

Deno.test("paiement différé : rien n'est livré avant l'encaissement", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const s = { ...oneOffSession("cs_1", "unlock"), payment_status: "unpaid" };
  const r = await handleStripeEvent(admin(d), stripe, completed("evt_1", s), {}, clock);
  assertEquals(r.body.waiting, true);
  assertEquals(d.rows("listing_unlocks").length, 0);
  await handleStripeEvent(admin(d), stripe,
    { id: "evt_2", type: "checkout.session.async_payment_succeeded", data: { object: { ...s, payment_status: "paid" } } }, {}, clock);
  assertEquals(d.rows("listing_unlocks").length, 1);
});

Deno.test("B3 : un impayé garde l'identifiant ; reprise puis résiliation", async () => {
  const d = db({ profiles: [{ id: "u1", plan_type: "pro", stripe_subscription_id: "sub_pro" }] });
  const stripe = new FakeStripe();
  const upd = (id: string, status: string) => ({
    id, type: "customer.subscription.updated",
    data: { object: { id: "sub_pro", status, metadata: { user_id: "u1", plan: "pro" } } },
  });
  await handleStripeEvent(admin(d), stripe, upd("evt_1", "past_due"), {}, clock);
  assertEquals(profile(d).plan_type, "free");
  assertEquals(profile(d).stripe_subscription_id, "sub_pro");
  await handleStripeEvent(admin(d), stripe, upd("evt_2", "active"), {}, clock);
  assertEquals(profile(d).plan_type, "pro");
  let ended = 0;
  await handleStripeEvent(admin(d), stripe, {
    id: "evt_3", type: "customer.subscription.deleted",
    data: { object: { id: "sub_pro", status: "canceled", metadata: { user_id: "u1", plan: "pro" } } },
  }, { subscriptionEnded: async () => { ended++; } }, clock);
  assertEquals(profile(d).plan_type, "free");
  assertEquals(profile(d).stripe_subscription_id, null);
  assertEquals(ended, 1);
});

Deno.test("B3 : un événement sur un ANCIEN abonnement ne touche pas au plan", async () => {
  const d = db({ profiles: [{ id: "u1", plan_type: "business", stripe_subscription_id: "sub_biz" }] });
  const stripe = new FakeStripe();
  await handleStripeEvent(admin(d), stripe, {
    id: "evt_1", type: "customer.subscription.deleted",
    data: { object: { id: "sub_pro", metadata: { user_id: "u1", plan: "pro" } } },
  }, {}, clock);
  await handleStripeEvent(admin(d), stripe, {
    id: "evt_2", type: "customer.subscription.updated",
    data: { object: { id: "sub_pro", status: "past_due", metadata: { user_id: "u1", plan: "pro" } } },
  }, {}, clock);
  assertEquals(profile(d).plan_type, "business");
  assertEquals(profile(d).stripe_subscription_id, "sub_biz");
});

Deno.test("B7 : remboursement total d'un déblocage = déblocage retiré, une seule fois", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const s = oneOffSession("cs_1", "unlock", {}, "pi_1");
  stripe.pis.set("pi_1", { id: "pi_1", created: NOW / 1000, amount: 500, metadata: s.metadata });
  await handleStripeEvent(admin(d), stripe, completed("evt_1", s), {}, clock);
  assertEquals(d.rows("listing_unlocks").length, 1);
  // Remboursement partiel : rien ne change.
  await handleStripeEvent(admin(d), stripe, { id: "evt_p", type: "charge.refunded", data: { object: { refunded: false, payment_intent: "pi_1" } } }, {}, clock);
  assertEquals(d.rows("listing_unlocks").length, 1);
  await handleStripeEvent(admin(d), stripe, { id: "evt_r", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_1" } } }, {}, clock);
  assertEquals(d.rows("listing_unlocks").length, 0);
});

Deno.test("B7 : litige sur une mise en avant = jours retirés, rendus si le litige est gagné", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const a = oneOffSession("cs_a", "boost", {}, "pi_a");
  const b = oneOffSession("cs_b", "boost", {}, "pi_b");
  stripe.pis.set("pi_a", { id: "pi_a", created: NOW / 1000, amount: 1000, metadata: a.metadata });
  await handleStripeEvent(admin(d), stripe, completed("evt_a", a), {}, clock);
  await handleStripeEvent(admin(d), stripe, completed("evt_b", b), {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 60 * DAY));

  await handleStripeEvent(admin(d), stripe, { id: "evt_d1", type: "charge.dispute.created", data: { object: { payment_intent: "pi_a" } } }, {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 30 * DAY));
  // Le remboursement qui suit souvent un litige ne retire pas une seconde fois.
  await handleStripeEvent(admin(d), stripe, { id: "evt_r", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_a" } } }, {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 30 * DAY));

  await handleStripeEvent(admin(d), stripe, { id: "evt_d2", type: "charge.dispute.closed", data: { object: { status: "won", payment_intent: "pi_a" } } }, {}, clock);
  assertEquals(boostedUntil(d), iso(NOW + 60 * DAY));
});

Deno.test("B7 : contacts de prospection payés retirés au remboursement", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const s = { ...oneOffSession("cs_p", "prospection", { target_type: "prospection", target_ids: "123456789,987654321" }, "pi_p"), amount_total: 400 };
  stripe.pis.set("pi_p", { id: "pi_p", created: NOW / 1000, amount: 400, metadata: s.metadata });
  await handleStripeEvent(admin(d), stripe, completed("evt_1", s), {}, clock);
  // Un contact inclus dans le forfait (non payé) reste en place.
  d.rows("prospection_contacts").push({ user_id: "u1", siren: "111111111", year_month: "2026-12", paid: false });
  assertEquals(d.rows("prospection_contacts").length, 3);
  await handleStripeEvent(admin(d), stripe, { id: "evt_r", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_p" } } }, {}, clock);
  assertEquals(d.rows("prospection_contacts").map((c) => c.siren), ["111111111"]);
});

Deno.test("B7 : remboursement d'une facture d'abonnement : pas d'effet automatique", async () => {
  const d = db({ profiles: [{ id: "u1", plan_type: "pro", stripe_subscription_id: "sub_pro" }] });
  const stripe = new FakeStripe();
  stripe.pis.set("pi_inv", { id: "pi_inv", created: NOW / 1000, amount: 2900, metadata: {} });
  const r = await handleStripeEvent(admin(d), stripe, { id: "evt_r", type: "charge.refunded", data: { object: { refunded: true, payment_intent: "pi_inv" } } }, {}, clock);
  assertEquals(r.status, 200);
  assertEquals(r.body.skipped, "not_one_off");
  assertEquals(profile(d).plan_type, "pro");
});

Deno.test("prospection : jamais plus de contacts livrés que ce qui a été payé", async () => {
  const d = db();
  const stripe = new FakeStripe();
  const s = { ...oneOffSession("cs_p", "prospection", { target_type: "prospection", target_ids: "123456789,987654321" }), amount_total: 200 };
  const r = await handleStripeEvent(admin(d), stripe, completed("evt_1", s), {}, clock);
  assertEquals(r.status, 500);
  assertEquals(d.rows("prospection_contacts").length, 0);
});
