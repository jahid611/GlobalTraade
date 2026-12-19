// Réconciliation des paiements Stripe « orphelins ».
//
// Le webhook est la source de vérité, mais il peut échouer durablement (fonction
// indisponible, secret tourné, base en erreur au mauvais moment). Résultat : le
// client a payé et n'a rien reçu. Cette fonction repasse sur les sessions
// Checkout **payées** des N derniers jours et livre celles qui ne l'ont jamais été.
//
// Sûr à rejouer : une session livrée porte le marqueur `sess_<id>` (posé par le
// webhook comme par ce rattrapage), et un abonnement n'est appliqué que s'il est
// toujours actif chez Stripe et pas plus ancien que celui du membre. Détail et
// tests : _shared/stripeFlow.ts.
//
// Déclenchement :
//   - cron quotidien (Supabase > Database > Cron, ou n'importe quel planificateur)
//   - à la main : POST avec l'en-tête `x-reconcile-key: <RECONCILE_KEY>`
//
// Secrets requis : STRIPE_SECRET_KEY, RECONCILE_KEY,
//                  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//
// ⚠️ Déployer SANS vérification JWT : supabase functions deploy reconcile-stripe --no-verify-jwt
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { RECONCILE_MAX_DAYS, reconcileSessions } from "../_shared/stripeFlow.ts";
import { makeStripePort } from "../_shared/stripePort.ts";

const DEFAULT_DAYS = 7;

/** Comparaison en temps constant (la clé ne fuit pas par le temps de réponse). */
function sameKey(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

serve(async (req) => {
  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  const key = Deno.env.get("RECONCILE_KEY");
  if (!secret) return new Response("Stripe non configuré", { status: 503 });
  if (!key) return new Response("RECONCILE_KEY manquant", { status: 503 });
  if (!sameKey(req.headers.get("x-reconcile-key") || "", key)) return new Response("Non autorisé", { status: 401 });

  const stripe = new Stripe(secret, { apiVersion: "2023-10-16", httpClient: Stripe.createFetchHttpClient() });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const url = new URL(req.url);
  // Stripe ne garde ses événements que 30 jours : au-delà, on ne saurait plus
  // reconnaître une session livrée par l'ancien webhook.
  const days = Math.min(RECONCILE_MAX_DAYS, Math.max(1, Number(url.searchParams.get("days")) || DEFAULT_DAYS));
  const since = Math.floor(Date.now() / 1000) - days * 86400;

  try {
    // Événements de livraison de la période (un peu plus large que les sessions).
    const events: Stripe.Event[] = [];
    for await (const e of stripe.events.list({
      created: { gte: since - 86400 },
      types: ["checkout.session.completed", "checkout.session.async_payment_succeeded"],
      limit: 100,
    })) events.push(e);

    // `autoPagingEach` (for await) remonte toutes les pages sans gérer les curseurs.
    const result = await reconcileSessions(
      admin,
      makeStripePort(stripe),
      stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 }) as any,
      events as any,
    );
    return new Response(JSON.stringify({ days, ...result }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
});
