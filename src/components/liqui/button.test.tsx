// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Button } from './button';

// jsdom n'a ni l'objet CSS ni ResizeObserver, que Liqui utilise pour mesurer le verre.
vi.hoisted(() => {
  const g = globalThis as unknown as { CSS?: { supports: () => boolean }; ResizeObserver?: unknown };
  if (!g.CSS) g.CSS = { supports: () => false };
  if (!g.ResizeObserver) {
    g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});

afterEach(cleanup);

// Le bouton « verre » n'est pas un vrai <button> : clavier et accessibilité
// sont assurés à la main depuis le retrait de Base UI.
describe('Button liqui', () => {
  it('variante verre : rôle bouton, focus clavier, Entrée et Espace déclenchent le clic', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Se connecter</Button>);
    const button = screen.getByRole('button', { name: 'Se connecter' });
    expect(button.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: ' ' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it('variante verre désactivée : ni clic ni clavier', () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Envoyer</Button>);
    const button = screen.getByRole('button', { name: 'Envoyer' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('variantes pleines : un vrai <button>, qui peut envoyer un formulaire', () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault());
    render(<form onSubmit={(e) => onSubmit(e.nativeEvent)}><Button variant="accent" type="submit">Publier</Button></form>);
    const button = screen.getByRole('button', { name: 'Publier' });
    expect(button.tagName).toBe('BUTTON');
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalled();
  });
});
