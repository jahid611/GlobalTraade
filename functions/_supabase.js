// Lecture publique de la base Supabase pour les fonctions Cloudflare Pages,
// avec la clé publique (anon) : exactement ce que voit un visiteur non connecté
// (vue `listings_secure`, qui masque la description et les chiffres).
//
// Variables d'environnement du projet Cloudflare Pages (Settings → Variables) :
//   SUPABASE_ANON_KEY  clé publique du projet (obligatoire pour les aperçus)
//   SUPABASE_URL       facultatif, adresse du projet (par défaut celle de Globly)
// Sans clé, les fonctions servent la page normale, sans aperçu personnalisé.

const DEFAULT_SUPABASE_URL = "https://uspqseorjkaqxcmliamg.supabase.co";

export async function readPublic(env, pathAndQuery, { timeoutMs = 2500 } = {}) {
  const key = env && env.SUPABASE_ANON_KEY;
  if (!key) return null;
  const base = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(`${base}/rest/v1/${pathAndQuery}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: controller.signal,
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
