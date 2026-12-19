// Liens « Valider / Refuser » du mail de vérification d'identité.
// Un lien porte le membre, l'action et une date d'expiration, signés en
// HMAC-SHA256 : impossible de le fabriquer ou de le modifier sans le secret.
// Secret : KYC_LINK_SECRET s'il existe, sinon la clé de service (jamais publique).

const enc = new TextEncoder();

function secret(): string {
  const s = Deno.env.get("KYC_LINK_SECRET") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!s) throw new Error("Secret de signature absent");
  return s;
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}


/** Lien valable 14 jours vers la page de décision du site. */
export async function kycReviewParams(userId: string, days = 14): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  const t = await hmac(`kyc:${userId}:${exp}`);
  return new URLSearchParams({ u: userId, e: String(exp), t }).toString();
}

/** Vérifie un lien ; renvoie l'id du membre s'il est valide et non expiré. */
export async function verifyKycParams(u: unknown, e: unknown, t: unknown): Promise<string | null> {
  if (typeof u !== "string" || typeof e !== "string" || typeof t !== "string") return null;
  if (!/^[0-9a-f-]{36}$/i.test(u) || !/^\d+$/.test(e)) return null;
  if (Number(e) < Date.now() / 1000) return null;
  const expected = await hmac(`kyc:${u}:${e}`);
  if (expected.length !== t.length) return null;
  let diff = 0;
  for (let i = 0; i < t.length; i++) diff |= expected.charCodeAt(i) ^ t.charCodeAt(i);
  return diff === 0 ? u : null;
}
