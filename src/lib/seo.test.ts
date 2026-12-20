import { beforeAll, describe, expect, it } from 'vitest';
import { PUBLIC_PATHS, allSeoTexts, fullTitle, normalizePath, routeMeta } from './seo';

describe('référencement : pages', () => {
  it('les pages publiques sont indexables et ont une description', () => {
    for (const path of ['/', '/marketplace', '/app', '/faq', '/payment']) {
      const meta = routeMeta(path);
      expect(meta.index, path).toBe(true);
      expect(meta.description, path).toBeDefined();
    }
  });

  it('les pages privées ne sont jamais indexées', () => {
    for (const path of ['/dashboard', '/messages', '/settings', '/profile', '/admin', '/radar', '/secteur', '/login', '/profile/123', '/nimporte-quoi', '/apercu-verre']) {
      expect(routeMeta(path).index, path).toBe(false);
    }
  });

  it('une annonce a sa propre page indexable', () => {
    expect(routeMeta('/annonce/8f1c6b0e-1234-4abc-9def-001122334455').index).toBe(true);
    expect(routeMeta('/annonce/8f1c6b0e-1234-4abc-9def-001122334455').title.key).toBe('seo.listing_title');
  });

  it('ignore la barre finale et les paramètres', () => {
    expect(normalizePath('/marketplace/')).toBe('/marketplace');
    expect(normalizePath('/marketplace?q=boulangerie')).toBe('/marketplace');
    expect(normalizePath('')).toBe('/');
    expect(routeMeta('/faq/')).toBe(routeMeta('/faq'));
  });

  it('met le nom du site en premier sur l\'accueil seulement', () => {
    expect(fullTitle('Céder ou reprendre', '/')).toBe('Globly · Céder ou reprendre');
    expect(fullTitle('Questions fréquentes', '/faq')).toBe('Questions fréquentes · Globly');
  });

  it('le plan du site ne contient que des pages indexables', () => {
    expect(PUBLIC_PATHS).toContain('/');
    for (const path of PUBLIC_PATHS) expect(routeMeta(path).index).toBe(true);
  });
});

// Les titres sont lus par t(clé, texte) avec une clé calculée : le test de
// couverture des traductions ne les voit pas, on les vérifie donc ici.
describe('référencement : traductions', () => {
  const dicts: Record<string, Record<string, string>> = {};
  beforeAll(async () => {
    if (typeof globalThis.localStorage === 'undefined') {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => { store.set(key, String(value)); },
          removeItem: (key: string) => { store.delete(key); },
          clear: () => { store.clear(); },
        },
      });
    }
    const { default: i18n, industriesFr } = await import('../i18n');
    const { loadLanguageBundle } = await import('../locales');
    dicts.fr = i18n.getResourceBundle('fr', 'translation');
    dicts.en = i18n.getResourceBundle('en', 'translation');
    for (const code of ['es', 'it', 'pt', 'de'] as const) dicts[code] = await loadLanguageBundle(code, industriesFr);
  });

  it('chaque titre et description existe dans les 6 langues, identique au texte du code en français', () => {
    const missing: string[] = [];
    for (const text of allSeoTexts()) {
      for (const code of ['fr', 'en', 'es', 'it', 'pt', 'de']) {
        if (typeof dicts[code][text.key] !== 'string') missing.push(`${text.key} (${code})`);
      }
      if (dicts.fr[text.key] !== text.fr) missing.push(`${text.key} : texte français différent du code`);
    }
    expect(missing).toEqual([]);
  });
});
