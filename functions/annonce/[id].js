// /annonce/:id — la page d'une annonce, avec son propre aperçu de partage.
//
// Le site est une application d'une seule page : index.html est le même pour
// toutes les adresses, et les robots des réseaux sociaux ne lancent pas le
// JavaScript. Cette fonction sert donc index.html en y réécrivant le titre, la
// description, l'image (Open Graph, X/Twitter), l'adresse canonique et les
// données structurées de l'annonce. L'application s'affiche ensuite comme
// d'habitude dans le navigateur.
//
// En cas de problème (identifiant invalide, annonce absente ou en pause, base
// injoignable, clé absente), la page normale est servie, sans erreur.

import { LISTING_COLUMNS, escapeHtml, isListingId, jsonLdScript, listingShareMeta } from "../../src/lib/shareMeta.ts";
import { readPublic } from "../_supabase.js";

class SetContent {
  constructor(value) { this.value = value; }
  element(element) { element.setAttribute("content", this.value); }
}

class SetHref {
  constructor(value) { this.value = value; }
  element(element) { element.setAttribute("href", this.value); }
}

class SetText {
  constructor(value) { this.value = value; }
  element(element) { element.setInnerContent(this.value); }
}

class AppendToHead {
  constructor(html) { this.html = html; }
  element(element) { element.append(this.html, { html: true }); }
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const page = await env.ASSETS.fetch(new URL("/", request.url));
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  if (!isListingId(id) || !page.ok) return page;

  const rows = await readPublic(env, `listings_secure?select=${LISTING_COLUMNS}&id=eq.${id}&limit=1`);
  const listing = Array.isArray(rows) ? rows[0] : null;
  if (!listing || listing.status === "inactive") return page;

  const meta = listingShareMeta(listing);
  const extra = [
    `<script type="application/ld+json">${jsonLdScript(meta.jsonLd)}</script>`,
    meta.imageIsDefault ? "" : `<meta property="og:image:alt" content="${escapeHtml(listing.name || "")}" />`,
  ].join("");

  const rewritten = new HTMLRewriter()
    .on("title", new SetText(meta.title))
    .on('meta[name="description"]', new SetContent(meta.description))
    .on('link[rel="canonical"]', new SetHref(meta.url))
    .on('meta[property="og:type"]', new SetContent("product"))
    .on('meta[property="og:url"]', new SetContent(meta.url))
    .on('meta[property="og:title"]', new SetContent(meta.title))
    .on('meta[property="og:description"]', new SetContent(meta.description))
    .on('meta[property="og:image"]', new SetContent(meta.image))
    .on('meta[property="og:image:width"]', meta.imageIsDefault ? { element() {} } : { element(e) { e.remove(); } })
    .on('meta[property="og:image:height"]', meta.imageIsDefault ? { element() {} } : { element(e) { e.remove(); } })
    .on('meta[property="og:image:alt"]', meta.imageIsDefault ? { element() {} } : { element(e) { e.remove(); } })
    .on('meta[name="twitter:title"]', new SetContent(meta.title))
    .on('meta[name="twitter:description"]', new SetContent(meta.description))
    .on('meta[name="twitter:image"]', new SetContent(meta.image))
    .on("head", new AppendToHead(extra))
    .transform(page);

  const headers = new Headers(rewritten.headers);
  // Quelques minutes en cache : un changement de prix ou de photo apparaît vite.
  headers.set("Cache-Control", "public, max-age=300");
  return new Response(rewritten.body, { status: 200, headers });
}
