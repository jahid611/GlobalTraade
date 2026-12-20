// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RouteMeta } from './RouteMeta';

afterEach(cleanup);

beforeAll(async () => {
  const { default: i18n } = await import('@/i18n');
  await i18n.changeLanguage('fr');
});

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><RouteMeta /></MemoryRouter>);
const robots = () => document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? null;
const canonical = () => document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null;

describe('RouteMeta (titre et indexation de chaque page)', () => {
  it('page publique : titre traduit, canonique, indexable', async () => {
    at('/faq');
    await waitFor(() => expect(document.title).toBe('Questions fréquentes · Globly'));
    expect(canonical()).toBe('https://globly.fr/faq');
    expect(robots()).toBeNull();
    expect(document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content).toMatch(/Globly/);
  });

  it('espace membre : jamais indexé', async () => {
    at('/dashboard');
    await waitFor(() => expect(document.title).toBe('Tableau de bord · Globly'));
    expect(robots()).toBe('noindex, nofollow');
  });

  it('accueil : le nom du site en premier', async () => {
    at('/');
    await waitFor(() => expect(document.title.startsWith('Globly · ')).toBe(true));
    expect(robots()).toBeNull();
  });
});
