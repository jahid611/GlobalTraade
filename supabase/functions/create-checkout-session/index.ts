// Crée une session Stripe Checkout (hébergée) pour TOUS les paiements Globly :
//  - subscription : abonnement Pro (29 €/mois) ou Business (59 €/mois)
//  - unlock       : déblocage d'une annonce/projet/recherche (5 €)
//  - boost        : mise en avant d'une annonce/projet/recherche (10 €, 30 j)
//  - prospection  : contact de prospection supplémentaire (2 €)
//
// Web : Checkout EMBARQUÉ (modal du site). App mobile : Checkout HÉBERGÉ par
// Stripe, ouvert dans le navigateur du téléphone — aucun paiement n'est encaissé
// dans l'application (voir MOBILE.md, « achat sur le web »).
//
// Les MONTANTS sont fixés ici (serveur) : le client ne peut pas les falsifier.
// La clé secrète Stripe n'est jamais exposée. Le fulfillment (mise à jour de la
// base) est fait par la fonction `stripe-webhook` après paiement confirmé.
//
// Avant d'encaisser, la caisse vérifie ce qui est acheté (_shared/stripeLogic.ts) :
// cible existante et en ligne, mise en avant réservée à l'auteur, pas de
// déblocage déjà possédé ou inclus dans la formule, pas de second abonnement.
//
// Secrets requis (Supabase > Edge Functions > Secrets) :
//   STRIPE_SECRET_KEY   (sk_live_… ou sk_test_…)
//   SUPABASE_SERVICE_ROLE_KEY (injecté par Supabase) : lecture de contrôle des cibles
//   SITE_URL            (ex. https://globaltrade-six.vercel.app) — OBLIGATOIRE
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@12.0.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { makeStripePort } from "../_shared/stripePort.ts";
import {
  SIREN_RE,
  TABLE_BY_TYPE,
  decideBoostPurchase,
  decideSubscriptionPurchase,
  decideUnlockPurchase,
  validateTargetShape,
  yearMonthOf,
  type TargetState,
} from "../_shared/stripeLogic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Tarifs (centimes €) — doivent rester alignés avec src/services/planService.ts
const PRICES = {
  pro: 29_00,
  business: 59_00,
  unlock: 5_00,
  boost: 10_00,
  prospection: 2_00,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status });

/** Refus motivé : `code` permet au site d'afficher le message dans la langue du membre. */
const refusal = (r: { status: number; code: string; error: string }) =>
  json({ error: r.error, code: r.code, ...(r.code === "already_subscribed" || r.code === "plan_lower" ? { alreadySubscribed: true } : {}) }, r.status);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) return json({ error: "Stripe non configuré (STRIPE_SECRET_KEY manquant)." }, 503);

  const stripe = new Stripe(secret, { apiVersion: "2023-10-16", httpClient: Stripe.createFetchHttpClient() });

  try {
    // Utilisateur authentifié (via son JWT)
    const authHeader = req.headers.get("Authorization") || "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ error: "Non authentifié." }, 401);

    const { kind, plan, target, returnPath, platform } = await req.json();

    // STRATÉGIE DE PAIEMENT MOBILE — décidée le 22/09/2026 : **achat sur le web**.
    // Rien n'est encaissé dans l'application (ni Stripe embarqué, ni achat
    // intégré Apple/Google) : l'app ouvre la page de paiement Stripe dans le
    // navigateur du téléphone, hors de l'application. On renvoie donc une URL
    // de Checkout hébergée par Stripe au lieu d'un client_secret.
    const isNative = platform === "native";

    // L'origine de retour est toujours en https (ou localhost en dev). On ne
    // fait jamais confiance à l'origine de la requête sans la valider — et
    // depuis l'app elle vaut `capacitor://localhost`, que Stripe refuse.
    const siteUrl = (Deno.env.get("SITE_URL") || "").replace(/\/$/, "");
    const reqOrigin = req.headers.get("origin") || "";
    const originOk = (o: string) => /^https:\/\//.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o);
    const origin = siteUrl && originOk(siteUrl) ? siteUrl : (originOk(reqOrigin) ? reqOrigin : "");

    if (!origin) {
      return json({
        error: "Origine de retour invalide : configurez le secret SITE_URL (https://…) de la fonction.",
      }, 400);
    }

    // returnPath peut déjà contenir des query params -> on ajoute session_id proprement.
    // Chemin interne uniquement : un seul « / » en tête. Sans ce contrôle,
    // « @autre-site.tld/… » collé à l'origine changerait de domaine.
    const rp = typeof returnPath === "string" && /^\/(?![\/\\])[A-Za-z0-9\-._~\/?=&%:]{0,300}$/.test(returnPath)
      ? returnPath
      : "/payment?success=1";
    const sep = rp.includes("?") ? "&" : "?";
    const returnUrl = `${origin}${rp}${sep}session_id={CHECKOUT_SESSION_ID}`;

    // Web : Checkout embarqué dans un modal du site (return_url).
    // App : Checkout hébergé par Stripe, ouvert dans le navigateur du téléphone.
    // `from=app` fait afficher « revenez dans l'application » sur la page de retour.
    const completion = isNative
      ? {
          success_url: `${origin}/payment?success=1&from=app&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/payment?canceled=1&from=app`,
        }
      : { ui_mode: "embedded" as const, return_url: returnUrl };

    // Lecture de contrôle avec la clé service : les règles RLS cachent à un
    // membre gratuit une recherche ou un projet qu'il veut justement débloquer.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Réutilise le client Stripe rattaché à l'utilisateur s'il existe
    let customerId: string | undefined;
    let currentPlan = "free";
    let subscriptionId: string | null = null;
    let isAdmin = false;
    {
      const { data: prof, error: profErr } = await admin.from("profiles")
        .select("stripe_customer_id, stripe_subscription_id, plan_type, is_admin").eq("id", user.id).maybeSingle();
      if (profErr) throw new Error(`profil: ${profErr.message}`);
      customerId = prof?.stripe_customer_id || undefined;
      currentPlan = prof?.plan_type || "free";
      subscriptionId = prof?.stripe_subscription_id || null;
      isAdmin = !!prof?.is_admin;
    }

    const baseMeta: Record<string, string> = { user_id: user.id, kind: String(kind) };
    let session;

    if (kind === "subscription") {
      // L'abonnement rattaché au profil, tel que Stripe le voit AUJOURD'HUI :
      // un impayé garde son identifiant (le webhook ne l'efface plus), et on
      // refuse d'en ouvrir un second par-dessus.
      const existing = subscriptionId ? await makeStripePort(stripe).getSubscription(subscriptionId) : null;
      const verdict = decideSubscriptionPurchase({ plan, currentPlan, existing });
      if (!verdict.ok) return refusal(verdict);
      session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        customer_email: customerId ? undefined : user.email,
        client_reference_id: user.id,
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "eur",
            recurring: { interval: "month" },
            unit_amount: PRICES[plan as "pro" | "business"],
            product_data: { name: `Globly ${plan === "pro" ? "Pro" : "Business"}` },
          },
        }],
        subscription_data: { metadata: { ...baseMeta, plan } },
        metadata: { ...baseMeta, plan },
        ...completion,
        allow_promotion_codes: true,
      });
    } else if (kind === "unlock" || kind === "boost" || kind === "prospection") {
      const amount = PRICES[kind as "unlock" | "boost" | "prospection"];
      const labels: Record<string, string> = {
        unlock: "Déblocage d'une annonce",
        boost: "Mise en avant (30 jours)",
        prospection: "Contact de prospection supplémentaire",
      };
      let targetType = "";
      let targetId = "";
      let targetName = "";
      let ids: string[] = [];

      if (kind === "unlock" || kind === "boost") {
        // La cible est vérifiée AVANT d'encaisser : forme (type connu + UUID),
        // existence, statut, propriétaire. Sinon on encaisserait un paiement
        // que le webhook ne pourrait livrer à rien.
        const shape = validateTargetShape(target);
        if (!shape.ok) return refusal(shape);
        targetType = shape.type;
        targetId = shape.id;
        const table = TABLE_BY_TYPE[targetType];
        const cols = table === "projects" ? "id, owner_id, title" : table === "listings" ? "id, owner_id, status, name" : "id, owner_id, status, title";
        const { data: row, error: rowErr } = await admin.from(table).select(cols).eq("id", targetId).maybeSingle();
        if (rowErr) throw new Error(`cible: ${rowErr.message}`);
        const r = row as { owner_id?: string; status?: string; name?: string; title?: string } | null;
        const state: TargetState = {
          exists: !!r,
          ownerId: r?.owner_id ?? null,
          // Annonce : en ligne tant qu'elle n'est pas en pause. Recherche :
          // seulement active. Projet : pas de statut, toujours visible.
          isPublic: !!r && (table === "projects" || (table === "listings" ? r.status !== "inactive" : r.status === "active")),
        };
        // Le nom vient de la base, pas du navigateur (il s'affiche sur la page Stripe).
        targetName = String(r?.name || r?.title || "").slice(0, 120);

        if (kind === "unlock") {
          const { data: owned, error: ownedErr } = await admin.from("listing_unlocks").select("id")
            .eq("user_id", user.id).eq("target_type", targetType).eq("target_id", targetId).maybeSingle();
          if (ownedErr) throw new Error(`déblocage: ${ownedErr.message}`);
          const verdict = decideUnlockPurchase({ userId: user.id, plan: currentPlan, isAdmin, target: state, alreadyUnlocked: !!owned });
          if (!verdict.ok) return refusal(verdict);
        } else {
          const verdict = decideBoostPurchase({ userId: user.id, target: state });
          if (!verdict.ok) return refusal(verdict);
        }
      } else {
        // Prospection : on peut régler plusieurs contacts supplémentaires d'un coup
        // (campagne). Les SIREN concernés voyagent dans les métadonnées — Stripe
        // limite chaque valeur à 500 caractères, soit ~45 SIREN.
        // Chaque élément doit être UN SIREN : une chaîne « a,b,c » compterait
        // pour un seul contact payé, puis serait redécoupée à la livraison.
        ids = Array.isArray(target?.ids)
          ? [...new Set<string>(target.ids.map((x: unknown) => String(x).trim()))].filter((x) => SIREN_RE.test(x)).slice(0, 40)
          : [];
        if (!ids.length) {
          const one = String(target?.id || "").trim();
          if (!SIREN_RE.test(one)) return refusal({ status: 400, code: "invalid_siren", error: "Numéro SIREN invalide." });
          ids = [one];
        }
        // Un contact déjà compté ce mois-ci (inclus ou déjà payé) ne se paie pas deux fois.
        const { data: counted, error: countedErr } = await admin.from("prospection_contacts").select("siren")
          .eq("user_id", user.id).eq("year_month", yearMonthOf(Date.now())).in("siren", ids);
        if (countedErr) throw new Error(`prospection: ${countedErr.message}`);
        const already = new Set((counted || []).map((c: { siren: string }) => c.siren));
        ids = ids.filter((x) => !already.has(x));
        if (!ids.length) {
          return refusal({ status: 409, code: "already_counted", error: "Ces contacts sont déjà comptés ce mois-ci : rien à payer." });
        }
        targetType = "prospection";
        targetId = ids[0];
        targetName = ids.length === 1 && target?.name ? String(target.name).slice(0, 120) : `${ids.length} contact(s)`;
      }
      const quantity = kind === "prospection" ? ids.length : 1;

      const meta = {
        ...baseMeta,
        target_type: targetType,
        target_id: targetId,
        target_ids: ids.join(","),
        target_name: targetName,
      };
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: customerId,
        customer_email: customerId ? undefined : user.email,
        client_reference_id: user.id,
        line_items: [{
          quantity,
          price_data: {
            currency: "eur",
            unit_amount: amount,
            product_data: { name: `Globly — ${labels[kind]}${targetName ? " · " + targetName : ""}` },
          },
        }],
        // Carte uniquement : pas de moyen de paiement différé, donc rien n'est
        // livré avant l'encaissement.
        payment_method_types: ["card"],
        payment_intent_data: { metadata: meta },
        metadata: meta,
        ...completion,
      });
    } else {
      return json({ error: "Type de paiement inconnu." }, 400);
    }

    // L'app n'a que faire d'un client_secret : elle a besoin de l'URL à ouvrir.
    return isNative
      ? json({ url: session.url })
      : json({ clientSecret: session.client_secret });
  } catch (e: any) {
    console.error("[create-checkout-session]", e?.message);
    return json({ error: "Le paiement n'a pas pu être préparé. Réessayez dans un instant." }, 400);
  }
});
