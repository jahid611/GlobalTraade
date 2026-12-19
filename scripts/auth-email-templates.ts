// Mails envoyés par Supabase Auth (inscription, mot de passe oublié…), aux
// couleurs de Globly. Génère supabase/templates/*.html, à coller dans
// Supabase > Authentication > Emails > Templates.
// Lancer : npx -y tsx scripts/auth-email-templates.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { buildAuthTemplates } from "./authTemplates.ts";

mkdirSync("supabase/templates", { recursive: true });
for (const [name, t] of Object.entries(buildAuthTemplates())) {
  writeFileSync(`supabase/templates/${name}.html`, t.html);
  console.log(`${name}.html  —  objet : ${t.subject}`);
}
