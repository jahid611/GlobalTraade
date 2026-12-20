// Webhook Stripe — SOURCE DE VÉRITÉ des paiements. Après un paiement confirmé,
// Stripe appelle cette fonction qui met à jour la base (via la clé service_role,
// donc au-delà des RLS). Idempotent : voir _shared/stripeFlow.ts (marqueurs de
// la table stripe_events, partagés avec reconcile-stripe).
//
// Secrets requis (Supabase > Edge Functions > Secrets) :
//   STRIPE_SECRET_KEY
//   STRIPE_WEBHOOK_SECRET   (whsec_… donné par Stripe à la création du webhook)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (injectés automatiquement par Supabase)
//
// Événements à cocher dans Stripe (Developers > Webhooks > ce point d'accès) :
//   checkout.session.completed, checkout.session.async_payment_succeeded,
//   customer.subscription.updated, customer.subscription.deleted,
//   invoice.payment_failed, charge.refunded, charge.dispute.created,
//   charge.dispute.closed
//
// ⚠️ Déployer SANS vérification JWT : supabase functions deploy stripe-webhook --no-verify-jwt
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleStripeEvent } from "../_shared/stripeFlow.ts";
import { makeStripePort } from "../_shared/stripePort.ts";
import { sendCheckoutEmail, sendPaymentFailedEmail, sendSubscriptionEndedEmail } from "../_shared/paymentEmails.ts";

serve(async (req) => {
  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  const whSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret || !whSecret) return new Response("Stripe non configuré", { status: 503 });

  const stripe = new Stripe(secret, { apiVersion: "2023-10-16", httpClient: Stripe.createFetchHttpClient() });
  const sig = req.headers.get("stripe-signature");
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig!, whSecret);
  } catch (e: any) {
    console.error("[stripe-webhook] signature invalide", e?.message);
    return new Response("Signature invalide", { status: 400 });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const result = await handleStripeEvent(admin, makeStripePort(stripe), event as any, {
    checkout: (s) => sendCheckoutEmail(admin, stripe, s),
    paymentFailed: (invoice) => sendPaymentFailedEmail(admin, stripe, invoice as Stripe.Invoice),
    subscriptionEnded: (userId, plan) => sendSubscriptionEndedEmail(admin, userId, plan),
  });

  return new Response(JSON.stringify(result.body), {
    headers: { "Content-Type": "application/json" },
    status: result.status,
  });
});
