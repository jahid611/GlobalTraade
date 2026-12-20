// Relais Cloudflare Pages pour l'API publique « Recherche d'entreprises » (Etalab).
// Même rôle que api/recherche-entreprises.js (version Vercel) : le navigateur ne
// parle qu'au domaine de l'app, c'est le serveur qui appelle l'API gouv
// (certains réseaux d'entreprise cassent le TLS vers *.gouv.fr).
//
// Aucun secret ici : l'adresse du projet Supabase est fixe, et la clé publique
// (anon) arrive du navigateur dans l'en-tête `apikey`. Seul un membre connecté
// (jeton accepté par Supabase) peut se servir du relais.
//
// Verrou du code APE (revue B11) : en dessous de Business (et hors admin), une
// recherche de prospection est toujours limitée au code APE du membre
// (profiles.ape_code), quel que soit le paramètre envoyé. Seule la recherche
// d'une entreprise par son SIREN / SIRET (formulaire d'annonce) reste libre.
// La base applique la même règle au CRM (supabase/migrations_revue/23_code_ape_serveur.sql).

const UPSTREAM = "https://recherche-entreprises.api.gouv.fr/search";
const SUPABASE_URL = "https://uspqseorjkaqxcmliamg.supabase.co";

// On ne relaie que les paramètres attendus, et seulement sous la forme attendue.
const RULES = {
  activite_principale: /^[\dA-Z.,]{1,200}$/,
  departement: /^[\dAB,]{1,60}$/,
  region: /^[\d,]{1,40}$/,
  etat_administratif: /^[AC]$/,
  per_page: /^(?:[1-9]|1\d|2[0-5])$/,
  page: /^[1-9]\d{0,2}$/,
  q: /^[^\u0000-\u001f]{1,120}$/,
};

const json = (body, status) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/** Le membre connecté (jeton vérifié par Supabase), ou null. */
async function signedInUser(request) {
  const auth = request.headers.get("Authorization") || "";
  const apikey = request.headers.get("apikey") || "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !apikey || apikey.length > 400) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
  if (!r.ok) return null;
  const user = await r.json().catch(() => null);
  return user && typeof user.id === "string" ? { id: user.id, auth, apikey } : null;
}

/** Formule, rôle et code APE du membre, lus avec SON jeton (règles RLS : sa propre ligne). */
async function prospectingRights(user) {
  const url = `${SUPABASE_URL}/rest/v1/profiles?select=plan_type,is_admin,ape_code&id=eq.${encodeURIComponent(user.id)}`;
  const r = await fetch(url, { headers: { Authorization: user.auth, apikey: user.apikey, Accept: "application/json" } });
  if (!r.ok) throw new Error(`profil ${r.status}`);
  const rows = await r.json();
  const p = (Array.isArray(rows) && rows[0]) || {};
  return { free: p.plan_type === "business" || p.is_admin === true, ape: p.ape_code || null };
}

// Même écriture que le site (src/services/sireneService.ts) : « 1071C » → « 10.71C ».
function normalizeApe(code) {
  const c = String(code).trim().toUpperCase().replace(/\s/g, "");
  if (c.includes(".")) return c;
  return c.length >= 4 ? `${c.slice(0, 2)}.${c.slice(2)}` : c;
}

// Recherche d'UNE entreprise par son numéro (SIREN 9 chiffres, SIRET 14) : libre.
const isIdentifierLookup = (params) =>
  /^\d{9}(\d{5})?$/.test(params.get("q") || "")
  && !params.has("activite_principale") && !params.has("departement") && !params.has("region");

export async function onRequest({ request }) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  try {
    const user = await signedInUser(request);
    if (!user) return json({ error: "unauthenticated" }, 401);

    const incoming = new URL(request.url).searchParams;
    const params = new URLSearchParams();
    for (const key of Object.keys(RULES).sort()) {
      const value = incoming.get(key);
      if (value != null && RULES[key].test(value)) params.set(key, value);
    }

    if (!isIdentifierLookup(params)) {
      const rights = await prospectingRights(user);
      if (!rights.free) {
        if (!rights.ape) return json({ error: "ape_required" }, 403);
        params.set("activite_principale", normalizeApe(rights.ape));
      }
    }

    const r = await fetch(`${UPSTREAM}?${params.toString()}`, { headers: { Accept: "application/json" } });
    return new Response(await r.text(), {
      status: r.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": r.ok ? "private, max-age=600" : "no-store",
      },
    });
  } catch (e) {
    console.error("[recherche-entreprises]", (e && e.message) || e);
    return json({ error: "proxy_failed" }, 502);
  }
}
