// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(cleanup);

function Broken(): JSX.Element {
  throw new Error('panne de test');
}

describe('ErrorBoundary', () => {
  it("affiche l'écran de panne au lieu d'une page blanche", () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<ErrorBoundary><Broken /></ErrorBoundary>);
    expect(screen.getByText(/Réessayer|Retry/)).toBeTruthy();
    silence.mockRestore();
  });

  it('laisse passer une page qui fonctionne', () => {
    render(<ErrorBoundary><p>Tout va bien</p></ErrorBoundary>);
    expect(screen.getByText('Tout va bien')).toBeTruthy();
  });
});
