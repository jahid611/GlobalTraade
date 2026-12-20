// /sitemap.xml — plan du site pour les moteurs de recherche : les pages
// publiques, puis chaque annonce visible (/annonce/:id), lues en direct dans la
// base avec la clé publique. Sans clé ou si la base ne répond pas, le plan ne
// contient que les pages publiques.

import { STATIC_SITEMAP, renderSitemap } from "../src/lib/shareMeta.ts";
import { readPublic } from "./_supabase.js";

export async function onRequestGet({ env }) {
  const rows = await readPublic(
    env,
    "listings_secure?select=id,updated_at,status&status=neq.inactive&order=updated_at.desc.nullslast&limit=5000",
    { timeoutMs: 5000 },
  );
  const listings = Array.isArray(rows)
    ? rows
        .filter((row) => row && typeof row.id === "string")
        .map((row) => ({ path: `/annonce/${row.id}`, lastmod: row.updated_at, priority: 0.8 }))
    : [];

  return new Response(renderSitemap([...STATIC_SITEMAP, ...listings]), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
