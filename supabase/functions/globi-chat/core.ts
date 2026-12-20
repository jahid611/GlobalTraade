// Globi : les règles « pures » de la fonction globi-chat (sans réseau, sans
// base, sans Deno). Elles sont séparées d'index.ts pour être testées par vitest
// (src/lib/globiCore.test.ts) : nettoyage de la conversation, masquage des
// annonces, vérification des liens et des coordonnées dans les réponses,
// adresse IP du visiteur, mots de la question.
import { INDUSTRIES_FR, normalizeText, suggestIndustries } from "../_shared/match.bundle.js";

export type Plan = "anon" | "free" | "pro" | "business";
export type Lang = "fr" | "en" | "de" | "es" | "it" | "pt";
export type ChatTurn = { role: "user" | "assistant"; content: string };

/**
 * Questions par jour. Décision de décembre 2026 : Pro 60 et Business 120 (au
 * lieu de 150 et 300) pour qu'un abonné qui utilise tout son quota ne coûte pas
 * plus qu'il ne paie. COPIE côté site : GLOBI_DAILY_LIMIT (src/services/planService.ts).
 */
export const DAILY_LIMIT: Record<Plan, number> = { anon: 8, free: 25, pro: 60, business: 120 };
export const MAX_TURNS = 14;
export const MAX_CHARS = 2000;
/** Annonces décrites dans le catalogue (partie mise en cache). */
export const CATALOG_SIZE = 30;
/** Annonces ajoutées parce que la question cite leur secteur ou leur ville (partie non mise en cache). */
export const RELATED_SIZE = 8;

export const normalizePlan = (p: string | null | undefined): Plan =>
  p === "pro" || p === "premium" ? "pro" : p === "business" ? "business" : "free";

export const euros = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? `${Math.round(v).toLocaleString("fr-FR")} €` : null;
};
export const sector = (key: string | null | undefined) => (key ? (INDUSTRIES_FR as Record<string, string>)[key] || key : null);
export const clip = (s: unknown, n: number) => {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

// ── Coordonnées et adresses externes ─────────────────────────────────────────
// Un vendeur peut glisser son téléphone ou un lien dans sa description ; l'IA
// pourrait aussi en inventer. Ni l'un ni l'autre ne doit sortir de Globi : les
// échanges passent par la messagerie du site.
const MASK = "[…]";
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_SCHEME = /\b(?:https?:\/\/|www\.)[^\s<>()[\]]+/gi;
const BARE_DOMAIN = /\b(?:[a-z0-9-]+\.)+(?:com|fr|net|org|io|eu|be|ch|es|it|de|pt|co|uk|info|biz|shop|online|site|app|me|ly)\b(?:\/[^\s<>()[\]]*)?/gi;
const PHONE_INTL = /(?:\+|\b00)\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d{2,4}){2,5}\b/g;
const PHONE_FR = /\b0[1-9](?:[\s.-]?\d{2}){4}\b/g;
const OWN_SITE = /^(?:www\.)?globly\.fr(?:\/|$)/i;

/** Retire e-mails, téléphones et adresses web d'un texte libre (globly.fr reste permis). */
export function scrubContacts(text: string): string {
  return text
    .replace(EMAIL, MASK)
    .replace(URL_SCHEME, (m) => (OWN_SITE.test(m.replace(/^https?:\/\//i, "")) ? m : MASK))
    .replace(BARE_DOMAIN, (m) => (OWN_SITE.test(m) ? m : MASK))
    .replace(PHONE_INTL, MASK)
    .replace(PHONE_FR, MASK);
}

/**
 * Texte écrit par un membre (nom d'annonce, description, raison de la vente,
 * présentation…) : raccourci, sans coordonnées, et sans les caractères qui
 * permettraient de fermer la balise <donnees> où il est rangé dans le prompt.
 */
export function untrusted(s: unknown, n: number): string {
  return clip(scrubContacts(clip(s, n * 2)).replace(/[<>`]/g, " "), n);
}

// ── Conversation ─────────────────────────────────────────────────────────────
export function sanitizeTurns(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: ChatTurn[] = [];
  for (const m of raw.slice(-MAX_TURNS)) {
    if (!m || typeof m !== "object") continue;
    const role = (m as { role?: unknown }).role;
    const content = (m as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim()) continue;
    const text = content.trim().slice(0, MAX_CHARS);
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content += `\n\n${text}`;
    else turns.push({ role, content: text });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

// ── Accès au contenu d'une annonce ───────────────────────────────────────────
// MÊME règle que la vue listings_secure (supabase/_claude_listings_secure_view.sql) :
//   - contenu complet (description, raison de la vente) : propriétaire, formule
//     payante ou annonce débloquée ;
//   - chiffres (CA, EBE) : propriétaire, ou contenu complet ET vendeur qui
//     accepte de partager ses chiffres (share_financials, vrai par défaut).
export type ListingAccess = { full: boolean; figures: boolean; locked: "plan" | "seller" | null };

export function listingAccess(
  l: Record<string, unknown>,
  who: { mine: boolean; paid: boolean; unlocked: boolean },
): ListingAccess {
  const full = who.mine || who.paid || who.unlocked;
  const figures = who.mine || (full && l.share_financials !== false);
  return { full, figures, locked: !full ? "plan" : !figures ? "seller" : null };
}

export type ListingRow = Record<string, unknown> & { id: string; owner_id: string; name: string; industry: string | null };
type Criterion = { key: string; status: string; detail?: string };
export type Match = { verdict: string; score: number | null; criteria: Criterion[] } | null;

const MATCH_WORDS: Record<string, string> = { ok: "correspond", close: "proche", ko: "ne correspond pas" };
const CRITERION_WORDS: Record<string, string> = {
  sector: "secteur", zone: "zone", price: "prix", financing: "apport", size: "chiffre d'affaires", team: "équipe", role: "rôle",
};

/** Ce que l'IA sait d'une annonce : jamais plus que ce que le membre verrait sur la fiche. */
export function describeListing(l: ListingRow, acc: ListingAccess, match: Match, mine: boolean): string {
  const lines = [
    `- id=${l.id} · « ${untrusted(l.name, 80)} » · ${sector(l.industry) || "secteur non précisé"}`,
    `  lieu : ${[l.city, l.region, l.country].filter(Boolean).map((x) => untrusted(x, 40)).join(", ") || "non précisé"} · prix demandé : ${euros(l.price) || "non affiché"}`,
  ];
  const facts = [
    l.employees != null ? `${l.employees} salarié(s)` : null,
    l.established_year ? `créée en ${l.established_year}` : null,
    l.surface ? `${l.surface} m²` : null,
    // Le loyer est affiché à tous sur les cartes de la marketplace.
    euros(l.rent) ? `loyer ${euros(l.rent)}` : null,
    l.management_type ? `gestion : ${untrusted(l.management_type, 30)}` : null,
    l.market_trend ? `marché : ${untrusted(l.market_trend, 30)}` : null,
  ].filter(Boolean);
  if (facts.length) lines.push(`  ${facts.join(" · ")}`);
  if (acc.figures) {
    const fin = [
      euros(l.revenue_n1) && `CA dernière année ${euros(l.revenue_n1)}`,
      euros(l.revenue_n2) && `CA N-2 ${euros(l.revenue_n2)}`,
      euros(l.ebitda) && `EBE ${euros(l.ebitda)}`,
    ].filter(Boolean);
    lines.push(`  chiffres : ${fin.length ? fin.join(" · ") : "non renseignés par le vendeur"}`);
  } else {
    lines.push(acc.locked === "seller"
      ? "  chiffres : NON PARTAGÉS par le vendeur (il a choisi de ne pas montrer son chiffre d'affaires ni son EBE ; on peut les lui demander par la messagerie)"
      : "  chiffres et description : VERROUILLÉS pour ce membre (débloquer la fiche 5 € ou formule Pro/Business)");
  }
  // Description et raison de la vente : contenu complet seulement (comme listings_secure).
  if (acc.full && l.description) lines.push(`  description : ${untrusted(l.description, 300)}`);
  if (acc.full && l.reason_for_selling) lines.push(`  raison de la vente : ${untrusted(l.reason_for_selling, 160)}`);
  if (mine) lines.push("  (C'EST L'ANNONCE DU MEMBRE)");
  else if (match) {
    const verdict = match.verdict === "match" ? "CORRESPOND au projet" : match.verdict === "partial" ? "correspond EN PARTIE" : "NE correspond PAS";
    const crit = match.criteria
      .filter((c) => c.status !== "unknown")
      .map((c) =>
        `${CRITERION_WORDS[c.key] || c.key} ${MATCH_WORDS[c.status] || c.status}${c.detail === "above" ? " (au-dessus)" : c.detail === "below" ? " (en dessous)" : c.detail === "excluded" ? " (secteur exclu)" : ""}`)
      .join(", ");
    lines.push(`  correspondance : ${verdict}${match.score != null ? ` · note ${match.score}/100` : ""}${crit ? ` · ${crit}` : ""}`);
  }
  return lines.join("\n");
}

// ── Vérification de la réponse ──────────────────────────────────────────────
export const SITE_PATHS = ["/", "/app", "/marketplace", "/dashboard", "/messages", "/settings", "/profile", "/radar", "/secteur", "/projects", "/payment", "/faq", "/contact", "/login", "/partenaire"];

/** Garde les liens vers une annonce connue ou une page du site ; les autres deviennent du texte. */
export function checkLinks(text: string, knownIds: Set<string>): string {
  return text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return label;
    const listing = /[?&]listing=([0-9a-f-]{36})/i.exec(href);
    if (listing) return knownIds.has(listing[1].toLowerCase()) ? `[${label}](/app?listing=${listing[1].toLowerCase()})` : label;
    const path = href.split(/[?#]/)[0];
    return SITE_PATHS.includes(path) ? `[${label}](${href})` : label;
  });
}

/**
 * Réponse prête à afficher : liens vérifiés, puis coordonnées et adresses
 * externes masquées partout sauf dans la cible des liens internes gardés
 * (« ](/app?listing=…) », qu'un identifiant pourrait faire passer pour un numéro).
 */
export function cleanAnswer(text: string, knownIds: Set<string>): string {
  return checkLinks(text, knownIds)
    .split(/(\]\(\/[^)\s]*\))/)
    .map((part, i) => (i % 2 === 1 ? part : scrubContacts(part)))
    .join("");
}

// ── Visiteur anonyme ─────────────────────────────────────────────────────────
/**
 * Adresse IP du visiteur, pour son quota du jour. Le premier élément de
 * x-forwarded-for est écrit par le navigateur lui-même (falsifiable : un
 * visiteur changeait de quota à chaque requête). On prend d'abord l'adresse
 * posée par la plateforme : cf-connecting-ip (Cloudflare, devant Supabase),
 * puis x-real-ip ; x-forwarded-for ne sert qu'en dernier recours.
 */
export function clientIp(headers: Headers): string {
  const cf = (headers.get("cf-connecting-ip") || "").trim();
  if (cf) return cf;
  const real = (headers.get("x-real-ip") || "").trim();
  if (real) return real;
  return (headers.get("x-forwarded-for") || "").split(",")[0].trim() || "inconnu";
}

// ── Mots de la question ─────────────────────────────────────────────────────
export type QuestionHints = { sectors: string[]; cities: string[]; words: string };

/**
 * Secteurs et villes cités dans la dernière question (« une boulangerie à
 * Lyon ? ») : les annonces correspondantes sont cherchées en base, même si
 * elles ne sont pas parmi les plus récentes.
 */
export function questionHints(question: string): QuestionHints {
  const text = question.slice(0, 400);
  const sectors = text.trim() ? (suggestIndustries(text, "fr") as string[]) : [];
  // Villes : mots qui commencent par une majuscule, hors début de phrase
  // (« Aix-en-Provence » reste un seul mot).
  const cities: string[] = [];
  const tokens = text.split(/\s+/);
  for (let i = 1; i < tokens.length && cities.length < 3; i++) {
    if (/[.!?:]$/.test(tokens[i - 1])) continue;
    const name = tokens[i].replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
    if (!/^\p{Lu}[\p{L}'-]{2,}$/u.test(name) || STOP_CAPS.has(normalizeText(name)) || cities.includes(name)) continue;
    cities.push(name);
  }
  return { sectors, cities, words: ` ${normalizeText(text)} ` };
}

// Mots souvent écrits avec une majuscule qui ne sont pas des villes.
const STOP_CAPS = new Set(["globi", "globly", "pro", "business", "ebe", "ca", "nda", "sarl", "sas", "france", "je", "vous", "merci", "bonjour"]);

/** Vrai si la question cite le secteur ou la ville de l'annonce. */
export function relatesTo(l: ListingRow, hints: QuestionHints): boolean {
  if (l.industry && hints.sectors.includes(l.industry)) return true;
  const city = typeof l.city === "string" ? normalizeText(l.city) : "";
  return city.length >= 3 && hints.words.includes(` ${city} `);
}
