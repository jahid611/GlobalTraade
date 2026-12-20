// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Dropdown, SearchableSelect } from './PickerKit';

afterEach(cleanup);

const COUNTRIES = [
  { value: 'FR', label: 'France' },
  { value: 'ES', label: 'Espagne' },
  { value: 'PT', label: 'Portugal' },
];

// Le menu déroulant du site remplace le <select> du navigateur (règle de
// l'interface) : il doit afficher la valeur, ouvrir la liste et choisir.
describe('Dropdown (menu déroulant du site)', () => {
  it('affiche la valeur choisie, ouvre la liste et renvoie le choix', () => {
    const onChange = vi.fn();
    render(<Dropdown value="FR" options={COUNTRIES} onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: /France/ });
    expect(document.querySelector('select')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Espagne' }));
    expect(onChange).toHaveBeenCalledWith('ES');
    // La liste se referme après le choix.
    expect(screen.queryByRole('button', { name: 'Portugal' })).toBeNull();
  });

  it('montre le texte d\'invite sans valeur', () => {
    render(<Dropdown value="" options={COUNTRIES} onChange={() => {}} placeholder="Choisir un pays" />);
    expect(screen.getByRole('button', { name: /Choisir un pays/ })).toBeTruthy();
  });
});

describe('SearchableSelect (liste avec recherche)', () => {
  it('filtre la liste avec la recherche', () => {
    const onChange = vi.fn();
    render(<SearchableSelect value="" options={COUNTRIES} onChange={onChange} placeholder="Pays" searchPlaceholder="Filtrer" />);
    fireEvent.click(screen.getByRole('button', { name: /Pays/ }));
    fireEvent.change(screen.getByPlaceholderText('Filtrer'), { target: { value: 'port' } });
    expect(screen.queryByRole('button', { name: /Espagne/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Portugal/ }));
    expect(onChange).toHaveBeenCalledWith('PT');
  });
});
