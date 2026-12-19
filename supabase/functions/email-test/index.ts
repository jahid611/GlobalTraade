// Mail de test : vérifie que l'envoi depuis globly.fr fonctionne (Resend, DNS).
// Réservé à la clé service role (tâches planifiées, base) : un membre ne peut
// pas s'en servir pour écrire à qui il veut.
// Appel : POST { "to": "adresse@exemple.fr" } avec Authorization: Bearer <service role>.
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { EMAIL_FROM } from "../_shared/email.ts";
import { isServiceCaller } from "../_shared/auth.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

serve(async (req) => {
  if (!(await isServiceCaller(req))) return json({ error: "unauthorized" }, 401);

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ error: "RESEND_API_KEY manquante" }, 500);

  const { to } = await req.json().catch(() => ({}));
  if (typeof to !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return json({ error: "adresse invalide" }, 400);

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to,
      subject: "Test d'envoi Globly",
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111">
        <p>Bonjour,</p>
        <p>Ce mail confirme que Globly sait envoyer des messages depuis <strong>globly.fr</strong>.</p>
        <p>Les notifications des membres (messages, offres, alertes) partiront de cette adresse.</p>
        <p>L'équipe Globly</p></div>`,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return json({ status: res.status, from: EMAIL_FROM, resend: body }, res.ok ? 200 : 502);
});
