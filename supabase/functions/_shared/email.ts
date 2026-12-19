// Adresse d'envoi commune à tous les mails de Globly.
// Le domaine globly.fr est vérifié dans Resend (voir docs/dns-globly.md).
// Le secret EMAIL_FROM permet de la changer sans redéployer.
export const EMAIL_FROM = Deno.env.get("EMAIL_FROM") || "Globly <notifications@globly.fr>";
