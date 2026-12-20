// Tests des migrations 20 à 23 (supabase/migrations_revue/) sur un vrai
// Postgres en mémoire (PGlite, Postgres 16 compilé en WebAssembly) : jamais la
// production. On reconstitue le strict nécessaire de la base (rôles, auth.uid(),
// tables, fonctions d'aide de _claude_sec_durcissement_2.sql), on applique les
// fichiers, puis on rejoue les gestes d'un visiteur et d'un membre.
//
// Lancer : deno test -A supabase/tests/migrations_revue_b.test.ts
import { PGlite } from "npm:@electric-sql/pglite@0.2.17";
import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";

const ROOT = new URL("../migrations_revue/", import.meta.url);
const migration = (name: string) => Deno.readTextFile(new URL(name, ROOT));

const ADMIN = "00000000-0000-4000-8000-000000000001";
const SELLER = "00000000-0000-4000-8000-000000000002";
const BUYER = "00000000-0000-4000-8000-000000000003";
const PRO = "00000000-0000-4000-8000-000000000004";
const BIZ = "00000000-0000-4000-8000-000000000005";
const L_ACTIVE = "10000000-0000-4000-8000-000000000001";
const L_PAUSED = "10000000-0000-4000-8000-000000000002";

const STUB = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY, full_name text, avatar_url text, bio text, show_email boolean DEFAULT false,
  show_phone boolean DEFAULT false, updated_at timestamptz DEFAULT now(), is_admin boolean DEFAULT false,
  kyc_status text DEFAULT 'none', plan_type text DEFAULT 'free', contact_email text, phone text,
  buyer_type text, buyer_level text, target_sectors text, target_geo text, target_budget text,
  target_revenue text, apport text, experience text, ambitions text, account_type text,
  company_name text, legal_form text, role_function text, country text, ape_code text);
CREATE TABLE public.profile_views (profile_id uuid, viewer_id uuid);
CREATE TABLE public.listings (
  id uuid PRIMARY KEY, name text, siret text, industry text, address text, lat float8, lng float8,
  location text, price numeric, rent numeric, employees int, surface numeric, created_at timestamptz DEFAULT now(),
  owner_id uuid NOT NULL, logo_url text, website_url text, hide_siret boolean, image_urls text[],
  established_year int, requires_nda boolean, management_type text, client_concentration text,
  digital_maturity text, market_trend text, is_premium boolean DEFAULT false, updated_at timestamptz DEFAULT now(),
  status text NOT NULL DEFAULT 'active', last_confirmed_at timestamptz, renewal_requested_at timestamptz,
  inactive_since timestamptz, renewal_reminder_sent_at timestamptz, boosted_until timestamptz,
  share_financials boolean DEFAULT true, revenue_n1 numeric, revenue_n2 numeric, revenue_n3 numeric,
  ebitda numeric, description text, reason_for_selling text, lease_details text,
  country text DEFAULT 'FR', region text, city text, postal_code text);
CREATE TABLE public.listing_views (listing_id uuid);
CREATE TABLE public.favorites (listing_id uuid, user_id uuid);
CREATE TABLE public.ndas (listing_id uuid, buyer_id uuid, status text);
CREATE TABLE public.listing_unlocks (user_id uuid, target_type text, target_id uuid);
CREATE TABLE public.projects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid);
CREATE TABLE public.search_ads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid, status text DEFAULT 'active');
CREATE TABLE public.messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_id uuid, receiver_id uuid,
  listing_id uuid, project_id uuid, content text);
CREATE TABLE public.conversation_initiations (initiator_id uuid, other_user_id uuid, listing_id uuid,
  year_month text, UNIQUE (initiator_id, other_user_id));
CREATE TABLE public.prospects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), created_by uuid, siren text, code_ape text);

-- Fonctions d'aide, telles qu'en production (durcissement 2, tour admin).
CREATE OR REPLACE FUNCTION public.current_user_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public AS $$ SELECT COALESCE((SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid()), false) $$;
CREATE OR REPLACE FUNCTION public.current_user_is_paid() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public AS $$ SELECT COALESCE((SELECT p.plan_type FROM public.profiles p WHERE p.id = auth.uid()), 'free') IN ('pro', 'business') $$;
CREATE OR REPLACE FUNCTION public.current_user_has_unlock(p_type text, p_id uuid) RETURNS boolean LANGUAGE sql STABLE
SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.listing_unlocks u
  WHERE u.user_id = auth.uid() AND u.target_type = p_type AND u.target_id = p_id) $$;
CREATE OR REPLACE FUNCTION public.is_trusted_writer() RETURNS boolean LANGUAGE plpgsql STABLE AS $$
DECLARE claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
BEGIN RETURN COALESCE(claims ->> 'role', 'service_role') = 'service_role'
  OR COALESCE(current_setting('globly.admin_op', true), '') = '1'; END $$;

-- Les vues existantes (versions d'octobre, simplifiées) et la règle « tout le monde ».
CREATE VIEW public.safe_profiles WITH (security_invoker = false) AS
SELECT id, full_name, avatar_url, bio, show_email, show_phone, updated_at, is_admin, kyc_status,
  plan_type AS plan, contact_email, phone, plan_type, buyer_type, buyer_level, target_sectors, target_geo,
  target_budget, target_revenue, apport, experience, ambitions,
  (SELECT count(*) FROM profile_views v WHERE v.profile_id = p.id) AS profile_views_count,
  account_type, company_name, legal_form, role_function, country FROM profiles p;
CREATE VIEW public.listings_secure WITH (security_invoker = false) AS
SELECT l.id, l.name, l.siret, l.industry, l.address, l.lat, l.lng, l.location, l.price, l.rent, l.employees,
  l.surface, l.created_at, l.owner_id, l.logo_url, l.website_url, l.hide_siret, l.image_urls, l.established_year,
  l.requires_nda, l.management_type, l.client_concentration, l.digital_maturity, l.market_trend, l.is_premium,
  l.updated_at, l.status, l.last_confirmed_at, l.renewal_requested_at, l.inactive_since, l.renewal_reminder_sent_at,
  l.boosted_until, l.share_financials, l.revenue_n1, l.revenue_n2, l.revenue_n3, l.ebitda, l.description,
  l.reason_for_selling, l.lease_details, 0::bigint AS view_count, 0::bigint AS favorites_count,
  l.country, l.region, l.city, l.postal_code FROM listings l;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Listings publics" ON public.listings FOR SELECT USING (true);
CREATE POLICY "Listings are viewable by everyone" ON public.listings FOR SELECT USING (true);
CREATE POLICY "Users can update own listings" ON public.listings FOR UPDATE USING (auth.uid() = owner_id);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile" ON public.profiles FOR ALL USING (id = auth.uid()) WITH CHECK (id = auth.uid());
ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own prospects" ON public.prospects FOR ALL USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own messages" ON public.messages FOR ALL USING (sender_id = auth.uid() OR receiver_id = auth.uid())
  WITH CHECK (sender_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;

INSERT INTO public.profiles (id, full_name, is_admin, plan_type, apport, target_budget, ape_code) VALUES
  ('${ADMIN}', 'Admin', true, 'free', NULL, NULL, NULL),
  ('${SELLER}', 'Vendeur', false, 'pro', '50000', '100-200k', '10.71C'),
  ('${BUYER}', 'Acheteur', false, 'free', '80000', '200-500k', NULL),
  ('${PRO}', 'Pro', false, 'pro', NULL, NULL, '10.71C'),
  ('${BIZ}', 'Business', false, 'business', NULL, NULL, NULL);
INSERT INTO public.listings (id, name, owner_id, status) VALUES
  ('${L_ACTIVE}', 'Boulangerie', '${SELLER}', 'active'),
  ('${L_PAUSED}', 'Garage en pause', '${SELLER}', 'inactive');
`;

async function freshDb() {
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of ["20_safe_profiles_minimal.sql", "21_quotas_verrou.sql", "22_annonces_en_pause.sql", "23_code_ape_serveur.sql"]) {
    await db.exec(await migration(f));
  }
  return db;
}

/** Exécute `sql` dans la peau d'un visiteur (uid null) ou d'un membre. */
async function as<T = Record<string, unknown>>(db: PGlite, uid: string | null, sql: string, params: unknown[] = []) {
  const role = uid ? "authenticated" : "anon";
  const claims = JSON.stringify(uid ? { sub: uid, role } : { role });
  await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '${claims}', false); SET ROLE ${role};`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', false);`);
  }
}

Deno.test("migrations 20–23 : s'appliquent deux fois de suite (idempotentes)", async () => {
  const db = await freshDb();
  for (const f of ["20_safe_profiles_minimal.sql", "21_quotas_verrou.sql", "22_annonces_en_pause.sql", "23_code_ape_serveur.sql"]) {
    await db.exec(await migration(f));
  }
  const pols = await db.query<{ policyname: string }>(
    "select policyname from pg_policies where tablename = 'listings' and cmd = 'SELECT'");
  assertEquals(pols.rows.map((r) => r.policyname), ["Listings publics"]);
});

Deno.test("B8 : un visiteur ne voit ni les admins, ni les formules, ni l'apport", async () => {
  const db = await freshDb();
  const anon = await as(db, null, "select id, is_admin, plan_type, plan, apport, target_budget from safe_profiles order by id");
  assertEquals(anon.length, 5);
  assert(anon.every((r) => r.is_admin === null && r.plan_type === null && r.plan === null && r.apport === null && r.target_budget === null));

  const member = await as(db, SELLER, "select id, is_admin, plan_type, apport, target_budget from safe_profiles order by id");
  const buyerSeen = member.find((r) => r.id === BUYER)!;
  assertEquals(buyerSeen.is_admin, null);
  assertEquals(buyerSeen.plan_type, null);
  assertEquals(buyerSeen.apport, "80000"); // un vendeur connecté lit le projet de reprise
  const self = member.find((r) => r.id === SELLER)!;
  assertEquals(self.plan_type, "pro");
  assertEquals(self.is_admin, false);

  const admin = await as(db, ADMIN, "select id, is_admin, plan_type from safe_profiles where id = $1", [SELLER]);
  assertEquals(admin[0].plan_type, "pro");
});

Deno.test("B10 : annonce en pause invisible du public, visible du vendeur et de l'admin", async () => {
  const db = await freshDb();
  for (const uid of [null, BUYER]) {
    const table = await as(db, uid, "select id from listings order by id");
    assertEquals(table.map((r) => r.id), [L_ACTIVE]);
    const view = await as(db, uid, "select id from listings_secure order by id");
    assertEquals(view.map((r) => r.id), [L_ACTIVE]);
  }
  for (const uid of [SELLER, ADMIN]) {
    assertEquals((await as(db, uid, "select id from listings")).length, 2);
    assertEquals((await as(db, uid, "select id from listings_secure")).length, 2);
  }
  // Acheteur ayant signé l'engagement : garde la fiche de base (data room).
  await db.exec(`insert into ndas values ('${L_PAUSED}', '${BUYER}', 'signed')`);
  assertEquals((await as(db, BUYER, "select id from listings")).length, 2);
  assertEquals((await as(db, BUYER, "select id from listings_secure")).length, 1);
});

Deno.test("B9 : le quota Pro (20 nouvelles conversations) tient toujours", async () => {
  const db = await freshDb();
  const ym = new Date().toISOString().slice(0, 7);
  for (let i = 0; i < 20; i++) {
    await db.exec(`insert into conversation_initiations values ('${PRO}', gen_random_uuid(), null, '${ym}')`);
  }
  await assertRejects(() => as(db, PRO, "insert into messages (sender_id, receiver_id, content) values ($1, $2, 'bonjour')", [PRO, SELLER]), Error, "Quota de nouvelles conversations");
  // Business : illimité.
  await as(db, BIZ, "insert into messages (sender_id, receiver_id, content) values ($1, $2, 'bonjour')", [BIZ, SELLER]);
});

Deno.test("B11 : le code APE ne tourne pas, le CRM reste dans son secteur", async () => {
  const db = await freshDb();
  // Premier choix : libre.
  await as(db, BUYER, "update profiles set ape_code = '47.11B' where id = $1", [BUYER]);
  // Changement immédiat : refusé en dessous de Business.
  await assertRejects(() => as(db, BUYER, "update profiles set ape_code = '56.10A' where id = $1", [BUYER]), Error, "moins de 30 jours");
  // Même code, autre écriture : pas un changement.
  await as(db, BUYER, "update profiles set ape_code = '4711B' where id = $1", [BUYER]);
  // La date ne se falsifie pas.
  await as(db, BUYER, "update profiles set ape_code_updated_at = now() - interval '1 year' where id = $1", [BUYER]);
  await assertRejects(() => as(db, BUYER, "update profiles set ape_code = '56.10A' where id = $1", [BUYER]), Error, "moins de 30 jours");
  // Business : libre.
  await as(db, BIZ, "update profiles set ape_code = '56.10A' where id = $1", [BIZ]);
  await as(db, BIZ, "update profiles set ape_code = '10.71C' where id = $1", [BIZ]);

  // CRM : un Pro n'ajoute que son secteur.
  await as(db, PRO, "insert into prospects (created_by, siren, code_ape) values ($1, '123456789', '10.71C')", [PRO]);
  await assertRejects(() => as(db, PRO, "insert into prospects (created_by, siren, code_ape) values ($1, '987654321', '56.10A')", [PRO]), Error, "propre secteur");
  await as(db, BIZ, "insert into prospects (created_by, siren, code_ape) values ($1, '987654321', '56.10A')", [BIZ]);
});
