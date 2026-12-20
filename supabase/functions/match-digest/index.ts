// Alertes email — résumé quotidien des nouvelles annonces qui correspondent aux
// critères de reprise d'un membre (Réglages > Projet de reprise).
//
// Jusqu'ici, les correspondances n'existaient qu'en direct dans l'app
// (GlobalNotifications) : un acheteur qui ne se connectait pas passait à côté.
//
// À appeler une fois par jour (cron Supabase), avec le service role key en
// Authorization — même convention que `renewal-reminder`.
//
// La correspondance est calculée par LE MÊME moteur que le site et que Globi
// (src/lib/matching.ts, empaqueté dans ../_shared/match.bundle.js) : secteurs
// exclus, zone, budget, apport, chiffre d'affaires, équipe et rôle comptent
// comme sur la marketplace. Seules les annonces notées « correspond » ou
// « correspond en partie » avec une note d'au moins MIN_SCORE sont envoyées.
//
// Secrets requis : RESEND_API_KEY, SITE_URL,
//                  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (injectés)
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { hasCriteria, matchListing, parseBuyerProject, toBuyerCriteria } from "../_shared/match.bundle.js";
import { sendEmail } from "../_shared/email.ts";
import { EMAIL_UI, hello } from "../_shared/emailTexts.ts";
import type { EmailContent } from "../_shared/emailLayout.ts";
import { isServiceCaller } from "../_shared/auth.ts";
import {
  DIGEST_TEXTS, LANGS, countryName as countryLabel, fill, firstNameOf, formatMoney, recipientLang, type Lang,
} from "../_shared/i18n.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = Deno.env.get("SITE_URL") || "https://globly.fr";
const MIN_SCORE = 55;      // note du moteur (sur 100) : en dessous, la correspondance n'est pas assez nette
const MAX_PER_MAIL = 5;    // on ne noie pas le lecteur
const LOOKBACK_HOURS = 30; // marge sur le cron quotidien

// Colonnes du projet de reprise lues par parseBuyerProject (src/lib/buyerProject.ts).
const PROJECT_COLUMNS =
  "buyer_type, target_sectors, target_geo, target_budget, target_revenue, apport, experience, ambitions, target_excluded_sectors, target_team_size, buyer_role";

type Profile = {
  id: string;
  full_name: string | null;
  plan_type: string | null;
  last_digest_sent_at: string | null;
} & Record<string, unknown>;

type Listing = {
  id: string;
  name: string;
  owner_id: string;
  industry: string | null;
  address: string | null;
  /** pays de l'entreprise (code ISO) ; absent = France */
  country: string | null;
  /** région (code ISO 3166-2), quand elle est connue */
  region: string | null;
  city: string | null;
  price: number | null;
  share_financials: boolean | null;
  revenue_n1: number | null;
  revenue_n2: number | null;
  ebitda: number | null;
  employees: number | null;
  management_type: string | null;
  created_at: string;
};

// Le message est écrit dans la langue du membre (profiles.language, vide =
// français) : les montants et les noms de pays suivent la langue du message,
// pas le pays de l'annonce. Textes et formats : ../_shared/i18n.ts.
const money = (n: number | null, lang: Lang) => formatMoney(n, lang) || DIGEST_TEXTS[lang].priceUnknown;

/** Nom du pays d'une annonce, écrit seulement quand ce n'est pas la France. */
function countryName(code: string | null, lang: Lang): string {
  const c = (code || "").trim().toUpperCase();
  if (!c || c === "FR") return "";
  return countryLabel(c, lang);
}

const PAID_PLANS = ["pro", "premium", "business"];

/**
 * Note du moteur partagé. Les chiffres (CA, EBE) n'entrent dans le calcul que si
 * le membre y a accès, comme sur la marketplace (vue listings_secure) : formule
 * payante et vendeur qui accepte de les partager.
 */
function score(l: Listing, criteria: unknown, paid: boolean): number | null {
  const figures = paid && l.share_financials !== false;
  const forMatch = figures ? l : { ...l, revenue_n1: null, revenue_n2: null, ebitda: null };
  const match = matchListing(forMatch as never, criteria as never) as { verdict: string; score: number | null };
  return match.verdict !== "none" && match.score != null ? match.score : null;
}

/** « Secteur · adresse · pays » : le pays n'est ajouté que s'il n'est pas déjà dans l'adresse (dans l'une des six langues). */
function placeLine(l: Listing, lang: Lang): string {
  const country = countryName(l.country, lang);
  const address = (l.address || "").toLowerCase();
  const known = !!country && LANGS.some((x) => {
    const name = countryName(l.country, x).toLowerCase();
    return !!name && address.includes(name);
  });
  return [l.industry, l.address, known ? "" : country].filter(Boolean).join(" · ");
}

function subject(count: number, lang: Lang): string {
  const t = DIGEST_TEXTS[lang];
  return count === 1 ? t.subjectOne : fill(t.subjectMany, { count });
}

function digestContent(firstName: string, matches: { l: Listing; s: number }[], lang: Lang): EmailContent {
  const t = DIGEST_TEXTS[lang];
  const ui = EMAIL_UI[lang];
  const count = matches.length;
  const title = fill(count === 1 ? t.titleOneNoName : t.titleManyNoName, { count }).replace(/^[^,]+,\s*/, "");
  return {
    preheader: matches.map(({ l }) => String(l.name || "").trim()).filter(Boolean).slice(0, 3).join(" · "),
    eyebrow: ui.eyebrow.alert,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    mascot: "peche",
    greeting: hello(ui, firstName),
    blocks: [
      { type: "text", text: t.intro },
      { type: "listings", items: matches.map(({ l, s }) => ({
        title: String(l.name || "").slice(0, 160),
        meta: placeLine(l, lang).slice(0, 240) || "—",
        price: money(l.price, lang),
        badge: fill(ui.digestBadge, { score: s }),
        url: `${SITE_URL}/app?focus=${l.id}`,
      })) },
    ],
    cta: { label: t.cta, url: `${SITE_URL}/marketplace?pour-moi=1` },
    footerNote: t.footer,
    manageUrl: `${SITE_URL}/settings#notifications`,
    manageLabel: ui.digestManage,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!(await isServiceCaller(req))) throw new Error("Unauthorized caller");

    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) throw new Error("Server configuration error");

    const since = new Date(Date.now() - LOOKBACK_HOURS * 3600e3).toISOString();

    // Les annonces publiées depuis hier. Aucune donnée confidentielle n'entre
    // dans l'email : nom, secteur, ville, prix — ce que voit déjà un visiteur.
    const { data: fresh, error: lErr } = await admin
      .from("listings")
      .select("id, name, owner_id, industry, address, country, region, city, price, share_financials, revenue_n1, revenue_n2, ebitda, employees, management_type, created_at")
      .eq("status", "active")
      .gte("created_at", since);
    if (lErr) throw lErr;
    const listings = (fresh || []) as Listing[];
    if (listings.length === 0) return json({ sent: 0, listings: 0 });

    // Les membres qui ont des critères et des alertes activées
    const { data: profs, error: pErr } = await admin
      .from("profiles")
      .select(`id, full_name, plan_type, last_digest_sent_at, ${PROJECT_COLUMNS}`)
      .eq("email_alerts", true)
      .or("target_sectors.not.is.null,target_geo.not.is.null,target_budget.not.is.null");
    if (pErr) throw pErr;

    let sent = 0;
    for (const p of (profs || []) as Profile[]) {
      const criteria = toBuyerCriteria(parseBuyerProject(p as never));
      if (!hasCriteria(criteria)) continue;
      const paid = PAID_PLANS.includes(String(p.plan_type || ""));
      // Jamais deux résumés dans la même journée (cron rejoué, retry…)
      if (p.last_digest_sent_at && Date.now() - new Date(p.last_digest_sent_at).getTime() < 20 * 3600e3) continue;

      const matches = listings
        .filter((l) => l.owner_id !== p.id)
        .filter((l) => !p.last_digest_sent_at || l.created_at > p.last_digest_sent_at)
        .map((l) => ({ l, s: score(l, criteria, paid) }))
        .filter((m): m is { l: Listing; s: number } => m.s !== null && m.s >= MIN_SCORE)
        .sort((a, b) => b.s - a.s)
        .slice(0, MAX_PER_MAIL);
      if (matches.length === 0) continue;

      const { data: userData } = await admin.auth.admin.getUserById(p.id);
      const email = userData?.user?.email;
      if (!email) continue;

      const firstName = firstNameOf(p.full_name);
      // Langue du destinataire, lue seulement pour les membres à qui l'on écrit.
      const lang = await recipientLang(admin, p.id);
      const res = await sendEmail({ to: email, lang, unsubscribe: { kind: "a", userId: p.id }, tag: "digest", subject: subject(matches.length, lang), content: digestContent(firstName, matches, lang) });

      if (res.ok) {
        await admin.from("profiles").update({ last_digest_sent_at: new Date().toISOString() }).eq("id", p.id);
        sent++;
      }
    }

    return json({ sent, listings: listings.length });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status });
}
