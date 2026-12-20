// Liens « Valider / Refuser » du mail de vérification d'identité.
//
// Un lien porte le membre, une date d'expiration et l'empreinte du document
// déposé (sa date de dépôt dans le stockage), signés en HMAC-SHA256 avec un
// secret DÉDIÉ (KYC_LINK_SECRET, jamais la clé de service). Conséquences :
//  - impossible de fabriquer ou de modifier un lien sans le secret ;
//  - le lien ne vaut que pour LE document annoncé dans le mail : si le membre
//    dépose un autre document, l'ancien lien ne décide plus rien ;
//  - il expire au bout de 3 jours (passé ce délai : écran d'administration).
// Sans KYC_LINK_SECRET, aucun lien n'est émis ni accepté.

import { hmac, linkSecret, sameSignature } from "./signedLink.ts";

export const KYC_LINK_DAYS = 3;
const EXTS = ["jpg", "jpeg", "png", "webp", "pdf"] as const;

// deno-lint-ignore no-explicit-any
type Db = any;

/**
 * Document d'identité actuellement déposé par le membre et son empreinte
 * (date de dernière modification dans le stockage), ou null s'il n'y en a pas.
 */
export async function currentKycDocument(db: Db, userId: string): Promise<{ path: string; ext: string; stamp: string } | null> {
  const { data } = await db.storage.from("documents").list(`kyc/${userId}`, { limit: 20 });
  const files = (data || []) as { name: string; updated_at?: string; created_at?: string }[];
  for (const ext of EXTS) {
    const f = files.find((x) => x.name === `document.${ext}`);
    if (f) {
      const when = f.updated_at || f.created_at || "";
      return { path: `kyc/${userId}/document.${ext}`, ext, stamp: when ? String(new Date(when).getTime()) : "0" };
    }
  }
  return null;
}

/** Paramètres du lien vers la page de décision, ou null sans secret dédié. */
export async function kycReviewParams(userId: string, docStamp: string, days = KYC_LINK_DAYS): Promise<string | null> {
  const secret = linkSecret("KYC_LINK_SECRET");
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  const t = await hmac(secret, `kyc:${userId}:${exp}:${docStamp}`);
  return new URLSearchParams({ u: userId, e: String(exp), d: docStamp, t }).toString();
}

/** Vérifie un lien ; renvoie le membre et l'empreinte du document s'il est valide et non expiré. */
export async function verifyKycParams(u: unknown, e: unknown, d: unknown, t: unknown): Promise<{ userId: string; docStamp: string } | null> {
  const secret = linkSecret("KYC_LINK_SECRET");
  if (!secret) return null;
  if (typeof u !== "string" || typeof e !== "string" || typeof d !== "string" || typeof t !== "string") return null;
  if (!/^[0-9a-f-]{36}$/i.test(u) || !/^\d+$/.test(e) || !/^\d{1,16}$/.test(d)) return null;
  if (Number(e) < Date.now() / 1000) return null;
  const expected = await hmac(secret, `kyc:${u}:${e}:${d}`);
  return sameSignature(expected, t) ? { userId: u, docStamp: d } : null;
}
