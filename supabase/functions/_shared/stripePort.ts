// Adaptateur : le vrai client Stripe derrière l'interface StripePort de
// stripeFlow.ts (les tests en utilisent un faux).
import type Stripe from "https://esm.sh/stripe@12.0.0?target=deno";
import type { PaymentIntentInfo, StripePort } from "./stripeFlow.ts";
import type { SubInfo } from "./stripeLogic.ts";

const isMissing = (e: unknown) => (e as { code?: string; statusCode?: number })?.code === "resource_missing"
  || (e as { statusCode?: number })?.statusCode === 404;

export function makeStripePort(stripe: Stripe): StripePort {
  return {
    async getSubscription(id: string): Promise<SubInfo | null> {
      try {
        const sub = await stripe.subscriptions.retrieve(id);
        return { id: sub.id, status: sub.status, created: sub.created, metadata: sub.metadata as Record<string, string> };
      } catch (e) {
        if (isMissing(e)) return null;
        throw e;
      }
    },
    async cancelSubscription(id: string) {
      await stripe.subscriptions.cancel(id, { prorate: true });
    },
    async getPaymentIntent(id: string): Promise<PaymentIntentInfo | null> {
      try {
        const pi = await stripe.paymentIntents.retrieve(id);
        return {
          id: pi.id,
          created: pi.created,
          amount: pi.amount_received || pi.amount,
          customer: (pi.customer as string | null) || null,
          metadata: (pi.metadata || {}) as Record<string, string>,
        };
      } catch (e) {
        if (isMissing(e)) return null;
        throw e;
      }
    },
  };
}
