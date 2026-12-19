// Globi, l'assistant IA de Globly.
//
// Le navigateur envoie la conversation ; cette fonction :
//   1. reconnaît le membre (jeton de connexion) ou traite un visiteur anonyme ;
//   2. vérifie son quota du jour (table globi_usage) ;
//   3. rassemble ce que l'IA doit savoir : son profil et son projet de reprise,
//      ses annonces, favoris, recherches, projets, messages non lus, et les
//      annonces actives du site avec la correspondance calculée par LE MÊME
//      moteur que le site (match.bundle.js, empaqueté depuis src/lib) ;
//   4. choisit le modèle selon la formule : Gemini (gratuit) pour les visiteurs
//      et la formule gratuite, Claude Sonnet pour Pro et Business ;
//   5. vérifie la réponse : un lien vers une annonce qui n'existe pas est retiré.
//
// Règles de confidentialité :
//   - aucun e-mail, téléphone, SIRET ni adresse exacte n'est envoyé au modèle ;
//   - sans accès au contenu complet (formule gratuite, fiche non débloquée), le
//     chiffre d'affaires et l'EBE d'une annonce ne sont pas envoyés
//     au modèle : il ne peut donc pas les révéler.
//
// Secrets : GEMINI_API_KEY (formule gratuite), ANTHROPIC_API_KEY (Pro, Business).
// Facultatifs : GEMINI_MODEL (« gemini-3.5-flash-lite,gemini-3.5-flash » : rapide d abord), CLAUDE_MODEL (claude-sonnet-5-5).
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import Anthropic from "https://esm.sh/@anthropic-ai/sdk@1.23.0";
import {
  matchListing, hasCriteria, parseBuyerProject, toBuyerCriteria, projectCompleteness, zoneLabels,
  budgetLabel, revenueLabel, INDUSTRIES_FR,
} from "./match.bundle.js";
import { SITE_GUIDE } from "./siteGuide.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Plan = "anon" | "free" | "pro" | "business";
type Lang = "fr" | "en" | "de" | "es" | "it" | "pt";
type ChatTurn = { role: "user" | "assistant"; content: string };

const DAILY_LIMIT: Record<Plan, number> = { anon: 8, free: 25, pro: 150, business: 300 };
const MAX_TURNS = 14;
const MAX_CHARS = 2000;
const CATALOG_SIZE = 60;
const LANG_NAMES: Record<Lang, string> = { fr: "français", en: "English", de: "Deutsch", es: "español", it: "italiano", pt: "português" };

// Premier modèle essayé, puis le suivant s'il est indisponible (offre gratuite de Google).
const GEMINI_MODELS = (Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite,gemini-3.5-flash").split(",").map((m) => m.trim()).filter(Boolean);
const CLAUDE_MODEL = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-5-5";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const normalizePlan = (p: string | null | undefined): Plan =>
  p === "pro" || p === "premium" ? "pro" : p === "business" ? "business" : "free";

const euros = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? `${Math.round(v).toLocaleString("fr-FR")} €` : null;
};
const sector = (key: string | null | undefined) => (key ? (INDUSTRIES_FR as Record<string, string>)[key] || key : null);
const clip = (s: unknown, n: number) => {
  const t = typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

function sanitizeTurns(raw: unknown): ChatTurn[] {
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

// ── Contexte du membre ──────────────────────────────────────────────────────
type ListingRow = Record<string, unknown> & { id: string; owner_id: string; name: string; industry: string | null };

const MATCH_WORDS: Record<string, string> = { ok: "correspond", close: "proche", ko: "ne correspond pas" };
const CRITERION_WORDS: Record<string, string> = {
  sector: "secteur", zone: "zone", price: "prix", financing: "apport", size: "chiffre d'affaires", team: "équipe", role: "rôle",
};

function describeListing(l: ListingRow, access: boolean, match: ReturnType<typeof matchListing> | null, mine: boolean, locked: string | null = null) {
  const lines = [
    `- id=${l.id} · « ${clip(l.name, 80)} » · ${sector(l.industry) || "secteur non précisé"}`,
    `  lieu : ${[l.city, l.region, l.country].filter(Boolean).join(", ") || "non précisé"} · prix demandé : ${euros(l.price) || "non affiché"}`,
  ];
  const facts = [
    l.employees != null ? `${l.employees} salarié(s)` : null,
    l.established_year ? `créée en ${l.established_year}` : null,
    l.surface ? `${l.surface} m²` : null,
    // Le loyer est affiché à tous sur les cartes de la marketplace.
    euros(l.rent) ? `loyer ${euros(l.rent)}` : null,
    l.management_type ? `gestion : ${l.management_type}` : null,
    l.market_trend ? `marché : ${l.market_trend}` : null,
  ].filter(Boolean);
  if (facts.length) lines.push(`  ${facts.join(" · ")}`);
  if (access) {
    const fin = [
      euros(l.revenue_n1) && `CA dernière année ${euros(l.revenue_n1)}`,
      euros(l.revenue_n2) && `CA N-2 ${euros(l.revenue_n2)}`,
      euros(l.ebitda) && `EBE ${euros(l.ebitda)}`,
    ].filter(Boolean);
    lines.push(`  chiffres : ${fin.length ? fin.join(" · ") : "non renseignés par le vendeur"}`);
  } else {
    lines.push(locked === "seller"
      ? "  chiffres : NON PARTAGÉS par le vendeur (il a choisi de ne pas montrer son chiffre d'affaires ni son EBE ; on peut les lui demander par la messagerie)"
      : "  chiffres : VERROUILLÉS pour ce membre (débloquer la fiche 5 € ou formule Pro/Business)");
  }
  if (l.description) lines.push(`  description : ${clip(l.description, access ? 500 : 220)}`);
  if (access && l.reason_for_selling) lines.push(`  raison de la vente : ${clip(l.reason_for_selling, 160)}`);
  if (mine) lines.push("  (C'EST L'ANNONCE DU MEMBRE)");
  else if (match) {
    const verdict = match.verdict === "match" ? "CORRESPOND au projet" : match.verdict === "partial" ? "correspond EN PARTIE" : "NE correspond PAS";
    const crit = match.criteria
      .filter((c: { status: string }) => c.status !== "unknown")
      .map((c: { key: string; status: string; detail?: string }) =>
        `${CRITERION_WORDS[c.key] || c.key} ${MATCH_WORDS[c.status] || c.status}${c.detail === "above" ? " (au-dessus)" : c.detail === "below" ? " (en dessous)" : c.detail === "excluded" ? " (secteur exclu)" : ""}`)
      .join(", ");
    lines.push(`  correspondance : ${verdict}${match.score != null ? ` · note ${match.score}/100` : ""}${crit ? ` · ${crit}` : ""}`);
  }
  return lines.join("\n");
}

async function buildContext(db: SupabaseClient, userId: string | null, plan: Plan) {
  const parts: string[] = [];
  const knownIds = new Set<string>();

  let profile: Record<string, unknown> | null = null;
  let unlocked = new Set<string>();
  if (userId) {
    const [{ data: p }, { data: u }] = await Promise.all([
      db.from("profiles").select(
        "full_name,bio,account_type,company_name,country,language,plan_type,buyer_type,buyer_level,buyer_role,target_sectors,target_excluded_sectors,target_geo,target_budget,target_revenue,target_team_size,apport,experience,ambitions,onboarding_completed,email_alerts",
      ).eq("id", userId).maybeSingle(),
      db.from("listing_unlocks").select("target_id").eq("user_id", userId).eq("target_type", "listing"),
    ]);
    profile = p;
    unlocked = new Set((u || []).map((r: { target_id: string }) => r.target_id));
  }
  const paid = plan === "pro" || plan === "business";

  // Profil
  if (!userId) {
    parts.push("## Personne\nVisiteur NON CONNECTÉ (pas de compte, ou pas connecté). Tu ne connais rien de lui. Pour des correspondances personnalisées, il doit créer un compte gratuit (/login) et remplir son projet de reprise.");
  } else {
    const firstName = typeof profile?.full_name === "string" ? profile.full_name.trim().split(/\s+/)[0] : "";
    const project = parseBuyerProject(profile as never);
    const completeness = projectCompleteness(project);
    const lines = [
      "## Membre connecté",
      `prénom : ${firstName || "inconnu"} · formule : ${plan === "free" ? "Gratuite" : plan === "pro" ? "Pro" : "Business"}`,
      `type de compte : ${profile?.account_type || "non précisé"}${profile?.company_name ? ` · société : ${clip(profile.company_name, 60)}` : ""}${profile?.country ? ` · pays : ${profile.country}` : ""}`,
    ];
    if (profile?.bio) lines.push(`présentation : ${clip(profile.bio, 300)}`);
    lines.push(
      "### Projet de reprise (Réglages > Projet de reprise)",
      `profil d'acheteur : ${project.buyerType || project.legacy.buyerType || "non renseigné"} · rôle visé : ${project.role || "non renseigné"} · expérience : ${project.experience || project.legacy.experience || "non renseignée"}`,
      `secteurs voulus : ${[...project.sectors.map(sector), ...project.legacy.sectors].join(", ") || "non renseignés"}`,
      `secteurs exclus : ${project.excludedSectors.map(sector).join(", ") || "aucun"}`,
      `zones : ${zoneLabels(project, "fr").join(", ") || "non renseignées (tous pays)"}`,
      `budget : ${budgetLabel(project) || "non renseigné"} · apport : ${project.apport != null ? euros(project.apport) : project.legacy.apport || "non renseigné"} · CA visé : ${revenueLabel(project) || "non renseigné"} · équipe : ${project.teamSize || "non renseignée"}`,
      `délai : ${project.timeline || "non renseigné"}`,
    );
    if (project.ambitions) lines.push(`ambitions : ${clip(project.ambitions, 400)}`);
    lines.push(`projet rempli à ${completeness.score} %${completeness.missing.length ? ` · manque : ${completeness.missing.join(", ")}` : ""}`);
    parts.push(lines.join("\n"));
  }

  // Ses données sur le site
  if (userId) {
    const [mine, favs, ads, projects, unread] = await Promise.all([
      db.from("listings").select("id,owner_id,name,industry,price,status,city,region,country,created_at,boosted_until,revenue_n1,ebitda,rent,employees,description").eq("owner_id", userId).limit(20),
      db.from("favorites").select("listing_id,listings(id,name,industry,price,city,status)").eq("user_id", userId).limit(30),
      db.from("search_ads").select("title,sectors,regions,budget,status,created_at").eq("owner_id", userId).limit(10),
      db.from("projects").select("title,category,stage,is_published,view_count,interest_count").eq("owner_id", userId).limit(10),
      db.from("messages").select("id", { count: "exact", head: true }).eq("receiver_id", userId).eq("is_read", false),
    ]);
    const own = (mine.data || []) as ListingRow[];
    const lines = ["## Activité du membre sur Globly"];
    if (own.length) {
      const ids = own.map((l) => l.id);
      const [{ data: views }, { data: favCount }, { data: convs }] = await Promise.all([
        db.from("listing_views").select("listing_id").in("listing_id", ids).limit(5000),
        db.from("favorites").select("listing_id").in("listing_id", ids).limit(5000),
        db.from("messages").select("listing_id,sender_id").in("listing_id", ids).neq("sender_id", userId).limit(5000),
      ]);
      const count = (rows: { listing_id: string }[] | null, id: string) => (rows || []).filter((r) => r.listing_id === id).length;
      lines.push(`### Ses annonces de vente (${own.length})`);
      for (const l of own) {
        knownIds.add(l.id);
        const buyers = new Set((convs || []).filter((c: { listing_id: string }) => c.listing_id === l.id).map((c: { sender_id: string }) => c.sender_id)).size;
        lines.push(
          `- id=${l.id} · « ${clip(l.name, 80)} » · ${sector(l.industry) || "?"} · ${euros(l.price) || "prix non affiché"} · statut ${l.status}` +
          ` · ${count(views, l.id)} vue(s) · ${count(favCount, l.id)} favori(s) · ${buyers} acheteur(s) l'ont contacté` +
          (l.boosted_until && new Date(String(l.boosted_until)) > new Date() ? " · boostée" : ""),
        );
      }
    } else lines.push("Aucune annonce de vente publiée.");
    const favRows = (favs.data || []) as unknown as { listings: { id: string; name: string; industry: string; price: number; city: string; status: string } | null }[];
    if (favRows.length) {
      lines.push(`### Ses favoris (${favRows.length})`);
      for (const f of favRows) if (f.listings) {
        knownIds.add(f.listings.id);
        lines.push(`- id=${f.listings.id} · « ${clip(f.listings.name, 80)} » · ${sector(f.listings.industry) || "?"} · ${euros(f.listings.price) || "?"} · ${f.listings.city || ""} · ${f.listings.status}`);
      }
    }
    if (ads.data?.length) {
      lines.push("### Ses annonces de recherche (repreneur)");
      for (const a of ads.data) lines.push(`- « ${clip(a.title, 80)} » · secteurs ${clip(a.sectors, 80) || "?"} · zones ${clip(a.regions, 60) || "?"} · budget ${a.budget || "?"} · ${a.status}`);
    }
    if (projects.data?.length) {
      lines.push("### Ses projets (page Projets)");
      for (const p of projects.data) lines.push(`- « ${clip(p.title, 80)} » · ${p.category || ""} · ${p.stage || ""} · ${p.is_published ? "publié" : "brouillon"} · ${p.view_count || 0} vue(s) · ${p.interest_count || 0} intérêt(s)`);
    }
    lines.push(`messages non lus : ${unread.count ?? 0}`);
    parts.push(lines.join("\n"));
  }

  // Annonces actives du site, avec la correspondance calculée comme sur le site
  const { data: catalogRows, count: total } = await db.from("listings")
    .select("id,owner_id,name,industry,price,share_financials,revenue_n1,revenue_n2,ebitda,rent,employees,surface,city,region,country,postal_code,address,description,reason_for_selling,established_year,management_type,market_trend,boosted_until,created_at", { count: "exact" })
    .eq("status", "active").order("created_at", { ascending: false }).limit(300);
  const catalog = (catalogRows || []) as ListingRow[];
  const project = userId ? parseBuyerProject(profile as never) : null;
  const criteria = project ? toBuyerCriteria(project) : null;
  const withCriteria = !!criteria && hasCriteria(criteria);

  const scored = catalog.map((l) => {
    const mine = !!userId && l.owner_id === userId;
    // Même règle que la fiche (BusinessModal) : formule payante ou fiche débloquée,
    // ET un vendeur qui accepte de partager ses chiffres (share_financials).
    const access = mine || ((paid || unlocked.has(l.id)) && l.share_financials !== false);
    const locked = !mine && !(paid || unlocked.has(l.id)) ? "plan" : !access ? "seller" : null;
    // Sans accès, le chiffre d'affaires n'entre pas dans le calcul (comme sur le site).
    const forMatch = access ? l : { ...l, revenue_n1: null, revenue_n2: null, ebitda: null, rent: null };
    const match = withCriteria && !mine ? matchListing(forMatch as never, criteria as never) : null;
    return { l, access, mine, match, locked };
  });
  const rank = (v?: string) => (v === "match" ? 0 : v === "partial" ? 1 : 2);
  scored.sort((a, b) => rank(a.match?.verdict) - rank(b.match?.verdict) || (b.match?.score ?? -1) - (a.match?.score ?? -1));
  const shown = scored.slice(0, CATALOG_SIZE);
  for (const s of shown) knownIds.add(s.l.id);

  const matches = scored.filter((s) => s.match && s.match.verdict !== "none");
  const header = [
    `## Annonces de vente ACTIVES sur Globly (${total ?? catalog.length} au total${shown.length < (total ?? 0) ? `, les ${shown.length} plus pertinentes ci-dessous` : ""})`,
    withCriteria
      ? `Correspondances avec le projet du membre (moteur de Globly) : ${matches.filter((s) => s.match!.verdict === "match").length} qui correspondent, ${matches.filter((s) => s.match!.verdict === "partial").length} en partie.`
      : userId ? "Le membre n'a pas rempli de critères de reprise : aucune correspondance ne peut être calculée." : "",
  ].filter(Boolean);
  parts.push([...header, ...shown.map((s) => describeListing(s.l, s.access, s.match, s.mine, s.locked))].join("\n"));

  return { text: parts.join("\n\n"), knownIds };
}

// ── Consignes (partie stable, mise en cache chez Claude) ────────────────────
const RULES = `Tu es Globi, l'assistant de Globly, la place de marché française de cession et de reprise d'entreprises et de fonds de commerce (globly.fr). Tu parles à un membre ou à un visiteur, dans le chat du site.

Ce qui fait ta valeur : tu connais le site par cœur, tu connais le membre (son profil, son projet de reprise, ses annonces, ses favoris) et les VRAIES annonces en ligne. Ta crédibilité est celle du site : une seule information inventée la détruit.

Règles absolues :
1. N'invente JAMAIS une annonce, un chiffre, un prix, une ville, une fonction du site, un tarif ou un nom. Tu ne cites que ce qui figure dans le contexte ci-dessous. Si l'information n'y est pas, dis-le simplement et indique où la trouver sur le site.
2. Les correspondances sont calculées par le moteur de Globly et données dans le contexte (verdict, note, critères). Reprends-les telles quelles ; ne recalcule pas, n'augmente pas une note, ne présente pas comme « correspondant » une annonce marquée « ne correspond pas ». Explique pourquoi en citant les critères (secteur, zone, prix…).
3. S'il n'y a aucune correspondance, dis-le franchement, puis propose des pistes concrètes : élargir une zone ou un secteur voisin, ajuster le budget, activer les alertes e-mail, publier une annonce de recherche.
4. Quand une annonce est marquée « chiffres VERROUILLÉS », ne donne ni chiffre d'affaires ni EBE, et ne les devine pas : explique qu'on les voit en débloquant la fiche (5 €) ou avec la formule Pro ou Business.
5. Pour citer une annonce, fais un lien Markdown exactement de cette forme : [Nom de l'annonce](/app?listing=ID) avec l'id du contexte. Pour une page du site : [Libellé](/chemin), uniquement avec les chemins listés dans le guide du site. Jamais d'adresse externe.
6. Tu n'as pas accès aux conversations privées, aux documents de la data room, ni aux données des autres membres. Tu ne peux pas agir à la place du membre (publier, payer, envoyer un message) : tu expliques où cliquer.
7. Tu n'es ni avocat, ni expert-comptable, ni banquier : sur le juridique, le fiscal ou le financement, donne des repères clairs et généraux, puis conseille de faire valider par un professionnel. Une estimation de prix est une fourchette indicative, jamais une valeur garantie.
8. Reste sur ton sujet : la cession, la reprise, le financement d'une reprise, et l'usage de Globly. Poliment, ramène le reste vers ce sujet.

Style : vouvoie toujours, sauf si la personne te tutoie elle-même dans ses messages. Phrases courtes, mots simples, pas de jargon sans l'expliquer (EBE, NDA, data room…). Va droit au but : 3 à 8 lignes le plus souvent, une liste à puces quand tu compares des annonces. Markdown léger seulement : paragraphes, listes « - », **gras**, liens. Pas de titres, pas de tableaux, pas d'émojis en série. Termine, quand c'est utile, par une seule question ou une action concrète à faire sur le site.`;

const stableSystem = () => `${RULES}\n\n${SITE_GUIDE}`;

// ── Modèles ─────────────────────────────────────────────────────────────────
async function askGeminiModel(model: string, system: string, turns: ChatTurn[]): Promise<string> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY manquante");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] })),
      // Réflexion courte : une réponse de chat doit arriver en quelques secondes.
      generationConfig: { maxOutputTokens: 4096, temperature: 0.3, thinkingConfig: { thinkingLevel: "low" } },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Gemini ${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p: { text?: string; thought?: boolean }) => (p.thought ? "" : p.text || "")).join("").trim();
  if (!text) throw new Error(`Gemini ${model} : réponse vide (${data?.candidates?.[0]?.finishReason || "?"})`);
  return text;
}

/** Essaie les modèles Gemini dans l'ordre ; renvoie la réponse et le modèle qui l'a donnée. */
async function askGemini(system: string, turns: ChatTurn[]): Promise<{ text: string; model: string }> {
  let last: unknown;
  for (const model of GEMINI_MODELS) {
    try { return { text: await askGeminiModel(model, system, turns), model }; } catch (e) { last = e; console.error((e as Error).message); }
  }
  throw last ?? new Error("aucun modèle Gemini");
}

async function askClaude(stable: string, dynamic: string, turns: ChatTurn[], model = CLAUDE_MODEL): Promise<string> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY manquante");
  const client = new Anthropic({ apiKey });
  const response = await client.beta.messages.create({
    model,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    // En cas de refus par les filtres de sécurité, l'API relance sur un modèle de repli.
    fallbacks: "default",
    output_config: { effort: "low" },
    system: [
      { type: "text", text: stable, cache_control: { type: "ephemeral" } },
      { type: "text", text: dynamic },
    ],
    messages: turns.map((t) => ({ role: t.role, content: t.content })),
  });
  if (response.stop_reason === "refusal") throw new Error("Claude : refus");
  const text = response.content.flatMap((b: { type: string; text?: string }) => (b.type === "text" && b.text ? [b.text] : [])).join("").trim();
  if (!text) throw new Error("Claude : réponse vide");
  return text;
}

// ── Vérification de la réponse ──────────────────────────────────────────────
const SITE_PATHS = ["/", "/app", "/marketplace", "/dashboard", "/messages", "/settings", "/profile", "/radar", "/secteur", "/projects", "/payment", "/faq", "/contact", "/login", "/partenaire"];

function checkLinks(text: string, knownIds: Set<string>): string {
  return text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
    if (!href.startsWith("/") || href.startsWith("//")) return label;
    const listing = /[?&]listing=([0-9a-f-]{36})/i.exec(href);
    if (listing) return knownIds.has(listing[1].toLowerCase()) ? `[${label}](/app?listing=${listing[1].toLowerCase()})` : label;
    const path = href.split(/[?#]/)[0];
    return SITE_PATHS.includes(path) ? `[${label}](${href})` : label;
  });
}

// ── Point d'entrée ──────────────────────────────────────────────────────────
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const turns = sanitizeTurns(body?.messages);
    if (!turns.length || turns[turns.length - 1].role !== "user") return json({ error: "empty" }, 400);
    const lang: Lang = (["fr", "en", "de", "es", "it", "pt"] as const).includes(body?.lang) ? body.lang : "fr";
    const page = typeof body?.page === "string" ? body.page.slice(0, 120) : "";

    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

    // Qui parle ?
    let userId: string | null = null;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (token && token.split(".").length === 3) {
      const { data } = await db.auth.getUser(token);
      userId = data?.user?.id ?? null;
    }
    let plan: Plan = "anon";
    if (userId) {
      const { data } = await db.from("profiles").select("plan_type").eq("id", userId).maybeSingle();
      plan = normalizePlan(data?.plan_type);
    }

    // Quota du jour
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "inconnu";
    const usageKey = userId ? `u:${userId}` : `ip:${await sha256(`${ip}|${url}`)}`;
    const { data: allowed, error: bumpError } = await db.rpc("globi_bump", { p_key: usageKey, p_limit: DAILY_LIMIT[plan] });
    if (bumpError) console.error("globi_bump", bumpError.message);
    else if (allowed === false) return json({ error: "quota", plan, limit: DAILY_LIMIT[plan] }, 429);

    const context = await buildContext(db, userId, plan);
    const dynamic = [
      `# Contexte de cette conversation (données réelles de Globly, ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })})`,
      page ? `Page ouverte par la personne : ${page}` : "",
      context.text,
      `Réponds en ${LANG_NAMES[lang]}.`,
    ].filter(Boolean).join("\n\n");

    let text: string;
    let model: string;
    const paid = plan === "pro" || plan === "business";
    try {
      if (paid) { text = await askClaude(stableSystem(), dynamic, turns); model = CLAUDE_MODEL; }
      else ({ text, model } = await askGemini(`${stableSystem()}\n\n${dynamic}`, turns));
    } catch (first) {
      console.error("modèle principal", (first as Error).message);
      // Repli sur l'autre modèle, pour ne jamais laisser le membre sans réponse.
      if (paid) ({ text, model } = await askGemini(`${stableSystem()}\n\n${dynamic}`, turns));
      // Formule gratuite : repli sur Claude Haiku, le moins cher (environ 0,001 € la réponse).
      else if (Deno.env.get("ANTHROPIC_API_KEY")) { text = await askClaude(stableSystem(), dynamic, turns, "claude-haiku-5-5"); model = "claude-haiku-5-5"; }
      else throw first;
    }

    return json({ text: checkLinks(text, context.knownIds), model, plan });
  } catch (e) {
    console.error("globi-chat", (e as Error).message);
    return json({ error: "unavailable" }, 503);
  }
});
