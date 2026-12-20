// Liens signés des mails (désinscription en un clic, décision d'identité).
// Chaque lien porte ses données et une signature HMAC-SHA256 : impossible de
// le fabriquer ou de le modifier sans le secret.
//
// Un secret DÉDIÉ par usage, jamais la clé de service :
//   - EMAIL_LINK_SECRET : liens de désinscription ;
//   - KYC_LINK_SECRET   : liens « Valider / Refuser » des pièces d'identité.
// Sans secret, la fonction appelante n'émet tout simplement pas de lien.

const enc = new TextEncoder();

export function linkSecret(name: "EMAIL_LINK_SECRET" | "KYC_LINK_SECRET"): string | null {
  const s = Deno.env.get(name);
  return s && s.length >= 16 ? s : null;
}

export async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Comparaison en temps constant de deux signatures. */
export function sameSignature(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const b64url = (s: string) => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function fromB64url(s: string): string | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** Empreinte SHA-256 (hexadécimal) d'une adresse e-mail en minuscules. */
export async function emailHash(email: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(email.trim().toLowerCase())));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------
// Désinscription : « m » = membre, mails d'activité (profiles.email_notifications),
//                  « a » = membre, sélections d'annonces (profiles.email_alerts),
//                  « p » = adresse prospectée (liste d'opposition globale).
// ---------------------------------------------------------------------------
export type UnsubscribeTarget = { kind: "m" | "a"; userId: string } | { kind: "p"; email: string };

function payload(t: UnsubscribeTarget): string {
  return t.kind === "p" ? `unsub:p:${t.email.trim().toLowerCase()}` : `unsub:${t.kind}:${t.userId}`;
}

/** Paramètres d'URL du lien de désinscription, ou null si EMAIL_LINK_SECRET manque. */
export async function unsubscribeParams(t: UnsubscribeTarget): Promise<URLSearchParams | null> {
  const secret = linkSecret("EMAIL_LINK_SECRET");
  if (!secret) return null;
  const v = t.kind === "p" ? b64url(t.email.trim().toLowerCase()) : t.userId;
  return new URLSearchParams({ k: t.kind, v, s: await hmac(secret, payload(t)) });
}

/** Vérifie un lien de désinscription. */
export async function verifyUnsubscribe(k: unknown, v: unknown, s: unknown): Promise<UnsubscribeTarget | null> {
  const secret = linkSecret("EMAIL_LINK_SECRET");
  if (!secret || typeof k !== "string" || typeof v !== "string" || typeof s !== "string") return null;
  let target: UnsubscribeTarget;
  if (k === "m" || k === "a") {
    if (!/^[0-9a-f-]{36}$/i.test(v)) return null;
    target = { kind: k, userId: v };
  } else if (k === "p") {
    const email = fromB64url(v);
    if (!email || email.length > 254 || !email.includes("@")) return null;
    target = { kind: "p", email };
  } else {
    return null;
  }
  return sameSignature(await hmac(secret, payload(target)), s) ? target : null;
}

/** Adresse de la fonction de désinscription (accepte le POST « un clic » RFC 8058). */
export function unsubscribeEndpoint(): string | null {
  const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  return base ? `${base}/functions/v1/email-unsubscribe` : null;
}
