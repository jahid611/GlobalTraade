import { describe, expect, it } from 'vitest';
import { timeAgo } from './relativeTime';

const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);
const ago = (ms: number) => NOW - ms;

describe('timeAgo', () => {
  it('dit « maintenant » pour moins d\'une minute', () => {
    expect(timeAgo(ago(20_000), 'fr', NOW)).toBe('maintenant');
    expect(timeAgo(ago(20_000), 'en', NOW)).toBe('now');
  });

  it('compte en minutes, heures et jours dans la langue du site', () => {
    expect(timeAgo(ago(5 * 60_000), 'fr', NOW)).toBe('il y a 5 minutes');
    expect(timeAgo(ago(3 * 3_600_000), 'en', NOW)).toBe('3 hours ago');
    expect(timeAgo(ago(2 * 86_400_000), 'fr', NOW)).toBe('avant-hier');
    expect(timeAgo(ago(3 * 86_400_000), 'de', NOW)).toBe('vor 3 Tagen');
  });

  it('accepte une chaîne ISO et une langue régionale', () => {
    expect(timeAgo(new Date(ago(60 * 60_000)).toISOString(), 'en-GB', NOW)).toBe('1 hour ago');
  });

  it('reste vide pour une date illisible', () => {
    expect(timeAgo('pas une date', 'fr', NOW)).toBe('');
  });
});
