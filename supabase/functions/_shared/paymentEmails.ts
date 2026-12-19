// Mails liés aux paiements : formule activée, mise en avant, annonce débloquée,
// paiement refusé, formule terminée. Appelés par stripe-webhook APRÈS que la
// base a été mise à jour. Un échec d'envoi ne doit jamais faire échouer le
// webhook : chaque fonction attrape ses erreurs et les journalise.
import { fill, firstNameOf, formatDate, formatMoney, recipientLang, type Lang } from "./i18n.ts";
import { SITE_URL, sendEmail } from "./email.ts";
import { EMAIL_UI, PAY_TEXTS, hello } from "./emailTexts.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;
// deno-lint-ignore no-explicit-any
type StripeClient = any;

const PLAN_LABEL: Record<string, string> = { pro: "Pro", business: "Business" };

async function recipient(admin: Admin, userId: string) {
  const [{ data: u }, { data: p }] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  const email = u?.user?.email as string | undefined;
  const lang: Lang = await recipientLang(admin, userId);
  return { email, lang, firstName: firstNameOf(p?.full_name) };
}

async function safe(label: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) { console.error(`[paymentEmails] ${label}`, (e as Error).message); }
}

/** Lien du reçu Stripe d'un paiement à l'acte. */
async function receiptUrl(stripe: StripeClient, paymentIntentId?: string | null): Promise<string | undefined> {
  if (!paymentIntentId) return undefined;
  const pi = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
  return pi?.latest_charge?.receipt_url || undefined;
}

type Session = {
  metadata?: Record<string, string> | null;
  amount_total?: number | null;
  subscription?: string | null;
  payment_intent?: string | null;
};

/** Après une session Checkout payée. */
export function sendCheckoutEmail(admin: Admin, stripe: StripeClient, s: Session) {
  return safe("checkout", async () => {
    const m = s.metadata || {};
    if (!m.user_id) return;
    const r = await recipient(admin, m.user_id);
    if (!r.email) return;
    const t = PAY_TEXTS[r.lang];
    const ui = EMAIL_UI[r.lang];
    const greeting = hello(ui, r.firstName);

    if (m.kind === "subscription") {
      const plan = PLAN_LABEL[m.plan] || "Pro";
      let nextDate = "", invoice: string | undefined, price = s.amount_total != null ? formatMoney(s.amount_total / 100, r.lang) : "";
      if (s.subscription) {
        const sub = await stripe.subscriptions.retrieve(s.subscription, { expand: ["latest_invoice"] });
        if (sub?.current_period_end) nextDate = formatDate(sub.current_period_end * 1000, r.lang);
        invoice = sub?.latest_invoice?.hosted_invoice_url || undefined;
        const unit = sub?.items?.data?.[0]?.price?.unit_amount;
        if (unit) price = formatMoney(unit / 100, r.lang);
      }
      await sendEmail({
        to: r.email, lang: r.lang, tag: "subscription_on",
        subject: fill(t.subOnSubject, { plan }),
        content: {
          preheader: fill(t.subOnIntro, { plan }).replace(/\*\*/g, ""),
          eyebrow: t.eyebrowPlan, title: fill(t.subOnTitle, { plan }), mascot: "etoile", tone: "success",
          greeting,
          blocks: [
            { type: "text", text: fill(t.subOnIntro, { plan }) },
            { type: "figure", label: t.subOnLabel, value: fill(t.subOnValue, { plan, price }), sub: nextDate ? fill(t.subOnNext, { date: nextDate }) : undefined },
            { type: "checks", items: m.plan === "business" ? t.perks.business : t.perks.pro },
          ],
          cta: { label: t.subOnCta, url: `${SITE_URL}/dashboard` },
          secondary: invoice ? { label: t.invoice, url: invoice } : undefined,
          footerNote: t.subManageNote,
          manageUrl: `${SITE_URL}/settings?abonnement=1`, manageLabel: t.subManage,
        },
      });
      return;
    }

    if (m.kind !== "boost" && m.kind !== "unlock") return;
    const table = m.target_type === "project" ? "projects" : m.target_type === "listing" ? "listings" : null;
    let target = String(m.target_name || "").trim();
    if (!target && table) {
      const { data } = await admin.from(table).select(table === "projects" ? "title" : "name").eq("id", m.target_id).maybeSingle();
      target = String(data?.title || data?.name || "").trim();
    }
    target = target || "—";
    const url = m.target_type === "project" ? `${SITE_URL}/projects?focus=${m.target_id}` : `${SITE_URL}/app?focus=${m.target_id}`;
    const paid = s.amount_total != null ? formatMoney(s.amount_total / 100, r.lang) : "";
    const receipt = await receiptUrl(stripe, s.payment_intent).catch(() => undefined);

    if (m.kind === "boost") {
      const until = formatDate(Date.now() + 30 * 864e5, r.lang);
      await sendEmail({
        to: r.email, lang: r.lang, tag: "boost",
        subject: fill(t.boostSubject, { target }),
        content: {
          preheader: fill(t.boostIntro, { target }).replace(/\*\*/g, ""),
          eyebrow: t.eyebrowBoost, title: t.boostTitle, mascot: "fusee", tone: "success",
          greeting,
          blocks: [
            { type: "text", text: fill(t.boostIntro, { target }) },
            { type: "facts", rows: [{ label: t.duration, value: t.days30 }, { label: t.until, value: until }, ...(paid ? [{ label: t.paid, value: paid }] : [])] },
          ],
          cta: { label: t.boostCta, url },
          secondary: receipt ? { label: t.receipt, url: receipt } : undefined,
        },
      });
    } else {
      await sendEmail({
        to: r.email, lang: r.lang, tag: "unlock",
        subject: fill(t.unlockSubject, { target }),
        content: {
          preheader: fill(t.unlockIntro, { target }).replace(/\*\*/g, ""),
          eyebrow: t.eyebrowUnlock, title: t.unlockTitle, mascot: "loupe", tone: "success",
          greeting,
          blocks: [
            { type: "text", text: fill(t.unlockIntro, { target }) },
            { type: "facts", rows: [...(paid ? [{ label: t.paid, value: paid }] : []), { label: t.access, value: t.noLimit }] },
          ],
          cta: { label: t.unlockCta, url },
          secondary: receipt ? { label: t.receipt, url: receipt } : undefined,
        },
      });
    }
  });
}

/** Prélèvement d'abonnement refusé (un seul mail, à la première tentative). */
export function sendPaymentFailedEmail(admin: Admin, stripe: StripeClient, invoice: {
  subscription?: string | null; amount_due?: number | null; attempt_count?: number | null; next_payment_attempt?: number | null;
}) {
  return safe("payment_failed", async () => {
    if (!invoice.subscription || (invoice.attempt_count ?? 1) > 1) return;
    const sub = await stripe.subscriptions.retrieve(invoice.subscription);
    const meta = (sub?.metadata || {}) as Record<string, string>;
    if (!meta.user_id) return;
    const r = await recipient(admin, meta.user_id);
    if (!r.email) return;
    const t = PAY_TEXTS[r.lang];
    const plan = PLAN_LABEL[meta.plan] || "Pro";
    const amount = formatMoney((invoice.amount_due || 0) / 100, r.lang);
    // Stripe réessaie plusieurs fois avant d'arrêter l'abonnement : on donne
    // une date sûre (7 jours) plutôt que la prochaine tentative.
    const deadline = formatDate(Date.now() + 7 * 864e5, r.lang);
    await sendEmail({
      to: r.email, lang: r.lang, tag: "payment_failed",
      subject: t.failSubject,
      content: {
        preheader: fill(t.failIntro, { amount, plan }).replace(/\*\*/g, ""),
        eyebrow: t.eyebrowPayment, title: t.failTitle, mascot: "reflexion", tone: "warning",
        greeting: hello(EMAIL_UI[r.lang], r.firstName),
        blocks: [
          { type: "text", text: fill(t.failIntro, { amount, plan }) },
          { type: "note", title: t.failNoteTitle, text: fill(t.failNote, { date: deadline }), tone: "warning" },
        ],
        cta: { label: t.failCta, url: `${SITE_URL}/settings?abonnement=1` },
        reassurance: t.failSafe,
      },
    });
  });
}

/** Formule terminée (abonnement en cours arrêté). */
export function sendSubscriptionEndedEmail(admin: Admin, userId: string, planCode?: string) {
  return safe("subscription_off", async () => {
    const r = await recipient(admin, userId);
    if (!r.email) return;
    const t = PAY_TEXTS[r.lang];
    const plan = PLAN_LABEL[planCode || ""] || "Pro";
    await sendEmail({
      to: r.email, lang: r.lang, tag: "subscription_off",
      subject: fill(t.offSubject, { plan }),
      content: {
        preheader: t.offIntro.replace(/\*\*/g, ""),
        eyebrow: t.eyebrowPlan, title: fill(t.offTitle, { plan }), mascot: "reflexion",
        greeting: hello(EMAIL_UI[r.lang], r.firstName),
        blocks: [
          { type: "text", text: t.offIntro },
          { type: "note", text: t.offNote, tone: "brand" },
        ],
        cta: { label: t.offCta, url: `${SITE_URL}/payment?formule=${planCode === "business" ? "business" : "pro"}` },
      },
    });
  });
}
