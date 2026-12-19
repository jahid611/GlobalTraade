// Vérifie qu'un appel vient du serveur (tâches planifiées pg_cron, base).
// La clé rangée dans le coffre de la base (vault « service_role_key ») peut
// différer de SUPABASE_SERVICE_ROLE_KEY injectée dans les fonctions (nouvelles
// clés sb_secret_…, rotation). On accepte donc :
//  1. l'égalité avec SUPABASE_SERVICE_ROLE_KEY ;
//  2. une des clés secrètes de SUPABASE_SECRET_KEYS ;
//  3. sinon, une clé que l'API d'administration d'Auth accepte comme clé de
//     service (seule une clé de service y a accès).
export async function isServiceCaller(req: Request): Promise<boolean> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;

  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;

  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (Object.values(keys).includes(token)) return true;
  } catch { /* format inattendu : on passe à la vérification suivante */ }

  const url = Deno.env.get("SUPABASE_URL");
  if (!url) return false;
  try {
    const res = await fetch(`${url}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: token, Authorization: `Bearer ${token}` },
    });
    await res.body?.cancel();
    return res.ok;
  } catch {
    return false;
  }
}
