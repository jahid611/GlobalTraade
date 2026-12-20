// Alertes email — résumé quotidien des nouvelles annonces qui correspondent aux
// critères de reprise d'un membre (Réglages > Projet de reprise).
//
// Jusqu'ici, les correspondances n'existaient qu'en direct dans l'app
// (GlobalNotifications) : un acheteur qui ne se connectait pas passait à côté.
//
// À appeler une fois par jour (cron Supabase), avec le service role key en
// Authorization — même convention que `renewal-reminder`.
//
// Secrets requis : RESEND_API_KEY, SITE_URL,
//                  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (injectés)
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { hasZone, zoneFit } from "./geo.ts";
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
const MIN_SCORE = 55;      // en dessous, la correspondance n'est pas assez nette
const MAX_PER_MAIL = 5;    // on ne noie pas le lecteur
const LOOKBACK_HOURS = 30; // marge sur le cron quotidien

type Profile = {
  id: string;
  full_name: string | null;
  target_sectors: string | null;
  target_geo: string | null;
  target_budget: string | null;
  last_digest_sent_at: string | null;
};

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
  price: number | null;
  description: string | null;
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

const tokens = (s: string | null) =>
  (s || "").toLowerCase().split(/[,;/]+/).map((x) => x.trim()).filter((x) => x.length > 2);

/** Fourchette de budget à partir d'un libellé type « 250 – 500 k€ » ou « 1 - 3 M€ ». */
function budgetRange(str: string | null): { min: number; max: number } | null {
  if (!str) return null;
  const clean = str.toLowerCase().replace(/\s/g, "");
  const unit = (p: string) => (/m/.test(p) ? 1_000_000 : /k/.test(p) ? 1_000 : 1);
  const digits = (p: string) => parseFloat(p.replace(",", ".").replace(/[^0-9.]/g, ""));

  const parts = clean.split(/[-–—]/);
  if (parts.length === 2) {
    const nMin = digits(parts[0]);
    const nMax = digits(parts[1]);
    if (isNaN(nMin) || isNaN(nMax)) return null;
    // L'unité n'est souvent écrite que sur la borne haute (« 250 – 500 k€ ») :
    // dans ce cas elle vaut pour les deux.
    const uMax = unit(parts[1]);
    const uMin = unit(parts[0]) === 1 ? uMax : unit(parts[0]);
    return { min: nMin * uMin, max: nMax * uMax };
  }

  const n = digits(clean);
  if (isNaN(n)) return null;
  const v = n * unit(clean);
  return { min: v * 0.5, max: v };
}

/** Score 0–100, même esprit que le matching de l'app (secteur / géo / budget). */
function score(l: Listing, p: Profile): number {
  let s = 15;
  const industry = (l.industry || "").toLowerCase();
  const desc = (l.description || "").toLowerCase();

  const sectors = tokens(p.target_sectors);
  if (sectors.length) {
    if (industry && sectors.some((w) => industry.includes(w) || w.includes(industry))) s += 35;
    else if (sectors.some((w) => desc.includes(w))) s += 18;
  } else s += 20;

  // Zone : même règle que le site (pays et régions, voir ./geo.ts).
  const zone = zoneFit(l, p.target_geo);
  if (zone === "match") s += 30;
  else if (zone === "open") s += 18;

  const range = budgetRange(p.target_budget);
  const price = Number(l.price) || 0;
  if (range && price > 0) {
    if (price >= range.min && price <= range.max) s += 30;
    else {
      const diff = Math.min(Math.abs(price - range.min) / Math.max(1, range.min), Math.abs(price - range.max) / Math.max(1, range.max));
      if (diff < 0.3) s += 14;
    }
  } else s += 15;

  return Math.min(99, s);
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
      .select("id, name, owner_id, industry, address, country, region, price, description, created_at")
      .eq("status", "active")
      .gte("created_at", since);
    if (lErr) throw lErr;
    const listings = (fresh || []) as Listing[];
    if (listings.length === 0) return json({ sent: 0, listings: 0 });

    // Les membres qui ont des critères et des alertes activées
    const { data: profs, error: pErr } = await admin
      .from("profiles")
      .select("id, full_name, target_sectors, target_geo, target_budget, last_digest_sent_at")
      .eq("email_alerts", true)
      .or("target_sectors.not.is.null,target_geo.not.is.null,target_budget.not.is.null");
    if (pErr) throw pErr;

    let sent = 0;
    for (const p of (profs || []) as Profile[]) {
      if (!tokens(p.target_sectors).length && !hasZone(p.target_geo) && !p.target_budget) continue;
      // Jamais deux résumés dans la même journée (cron rejoué, retry…)
      if (p.last_digest_sent_at && Date.now() - new Date(p.last_digest_sent_at).getTime() < 20 * 3600e3) continue;

      const matches = listings
        .filter((l) => l.owner_id !== p.id)
        .filter((l) => !p.last_digest_sent_at || l.created_at > p.last_digest_sent_at)
        .map((l) => ({ l, s: score(l, p) }))
        .filter((m) => m.s >= MIN_SCORE)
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
