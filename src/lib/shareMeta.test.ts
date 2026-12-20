import { describe, expect, it } from 'vitest';
import {
  STATIC_SITEMAP, escapeHtml, formatPrice, industryLabel, isListingId, jsonLdScript,
  listingShareMeta, placeLabel, renderSitemap, truncate,
} from './shareMeta';
import { industriesFr as copy } from './server/industriesFr';
import { PUBLIC_PATHS } from './seo';

const ID = '8f1c6b0e-1234-4abc-9def-001122334455';

describe('aperçus de partage des annonces', () => {
  it("n'accepte que des identifiants UUID", () => {
    expect(isListingId(ID)).toBe(true);
    expect(isListingId('1 or 1=1')).toBe(false);
    expect(isListingId(`${ID}&select=*`)).toBe(false);
    expect(isListingId(undefined)).toBe(false);
  });

  it('résume secteur, lieu et prix, sans la description confidentielle', () => {
    const meta = listingShareMeta({
      id: ID, name: 'Boulangerie du Centre', industry: 'Real Estate Agency',
      address: '12 rue de la Paix, 69001 Lyon', country: 'FR', price: 185000,
      image_urls: ['https://x.supabase.co/storage/v1/object/public/a.jpg'], status: 'active',
    });
    expect(meta.title).toBe('Boulangerie du Centre · À reprendre sur Globly');
    expect(meta.description).toContain('Agence Immobilière');
    expect(meta.description).toContain('69001 Lyon, France');
    expect(meta.description).toContain('185 000 €');
    expect(meta.url).toBe(`https://globly.fr/annonce/${ID}`);
    expect(meta.image).toBe('https://x.supabase.co/storage/v1/object/public/a.jpg');
    expect(meta.imageIsDefault).toBe(false);
    expect((meta.jsonLd.offers as Record<string, unknown>).price).toBe(185000);
  });

  it("prend l'image du site sans photo https, et n'invente pas de prix", () => {
    const meta = listingShareMeta({ id: ID, name: '', image_urls: ['http://insecure/a.jpg'], price: null });
    expect(meta.imageIsDefault).toBe(true);
    expect(meta.image).toBe('https://globly.fr/og-image.png');
    expect(meta.title).toBe('Entreprise à reprendre · À reprendre sur Globly');
    expect(meta.jsonLd.offers).toBeUndefined();
  });

  it('échappe le HTML et ne laisse pas fermer la balise des données structurées', () => {
    expect(escapeHtml('<a href="x">&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    const script = jsonLdScript({ name: '</script><script>alert(1)</script>' });
    expect(script).not.toContain('</script>');
    expect(JSON.parse(script).name).toBe('</script><script>alert(1)</script>');
  });

  it('coupe les textes longs sur un mot', () => {
    expect(truncate('un deux trois quatre cinq', 12)).toBe('un deux…');
    expect(truncate('  court  ', 20)).toBe('court');
  });

  it('formate lieu et prix', () => {
    expect(placeLabel('3 place Bellecour, 69002 Lyon, France')).toBe('69002 Lyon');
    expect(placeLabel('Madrid')).toBe('Madrid');
    expect(placeLabel(null)).toBe('');
    expect(formatPrice(1250000)).toBe('1 250 000 €');
    expect(formatPrice(0)).toBe('');
    expect(industryLabel('Pet Store')).toBe('Animalerie');
    expect(industryLabel('Animalerie')).toBe('Animalerie');
  });
});

describe('plan du site', () => {
  it('liste les pages publiques puis les annonces', () => {
    const xml = renderSitemap([...STATIC_SITEMAP, { path: `/annonce/${ID}`, lastmod: '2026-12-01T10:00:00Z' }]);
    expect(xml).toContain('<loc>https://globly.fr/</loc>');
    expect(xml).toContain(`<loc>https://globly.fr/annonce/${ID}</loc><lastmod>2026-12-01</lastmod>`);
    expect(xml.startsWith('<?xml')).toBe(true);
  });

  it('contient exactement les pages publiques de src/lib/seo.ts', () => {
    expect(STATIC_SITEMAP.map((e) => e.path).sort()).toEqual([...PUBLIC_PATHS].sort());
  });
});

describe('copie des secteurs pour les fonctions Cloudflare', () => {
  it('est identique à industriesFr (sinon : npm run gen:industries)', async () => {
    if (typeof globalThis.localStorage === 'undefined') {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear() },
      });
    }
    const { industriesFr } = await import('../i18n');
    expect(copy).toEqual(industriesFr);
  });
});
