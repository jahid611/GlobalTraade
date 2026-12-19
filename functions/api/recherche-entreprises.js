// Relais Cloudflare Pages pour l'API publique « Recherche d'entreprises » (Etalab).
// Même rôle que api/recherche-entreprises.js (version Vercel) : le navigateur ne
// parle qu'au domaine de l'app, c'est le serveur qui appelle l'API gouv
// (certains réseaux d'entreprise cassent le TLS vers *.gouv.fr).
//
// Aucun secret ici : l'adresse du projet Supabase est fixe, et la clé publique
// (anon) arrive du navigateur dans l'en-tête `apikey`. Seul un membre connecté
// (jeton accepté par Supabase) peut se servir du relais.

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

async function isSignedIn(request) {
  const auth = request.headers.get("Authorization") || "";
  const apikey = request.headers.get("apikey") || "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !apikey || apikey.length > 400) return false;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
  return r.ok;
}

export async function onRequest({ request }) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  try {
    if (!(await isSignedIn(request))) return json({ error: "unauthenticated" }, 401);

    const incoming = new URL(request.url).searchParams;
    const params = new URLSearchParams();
    for (const key of Object.keys(RULES).sort()) {
      const value = incoming.get(key);
      if (value != null && RULES[key].test(value)) params.set(key, value);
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
