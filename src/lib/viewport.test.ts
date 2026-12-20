import { describe, expect, it } from 'vitest';
import { isAppleTouchDevice, viewportContent } from './viewport';

describe('viewport', () => {
  it('ne bloque jamais le zoom hors iPhone / iPad', () => {
    const content = viewportContent(false);
    expect(content).not.toMatch(/user-scalable|maximum-scale/);
  });

  it('évite seulement le zoom automatique des champs sur iPhone / iPad', () => {
    const content = viewportContent(true);
    expect(content).toContain('maximum-scale=1.0');
    expect(content).not.toContain('user-scalable');
  });

  it('reconnaît iPhone et iPadOS, pas Android ni un Mac', () => {
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false);
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', maxTouchPoints: 5 })).toBe(false);
  });
});
