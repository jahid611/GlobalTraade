// Règles de l'interface vérifiées sur tout le code.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('.', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return files(path);
  return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
});
const relative = (path: string) => path.slice(SRC.length).replace(/\\/g, '/');

// Écrans d'administration encore équipés d'un <select> natif (chantier F) :
// à remplacer par Dropdown / SearchableSelect, puis à retirer de cette liste.
const KNOWN_NATIVE_SELECTS = new Set([
  'components/admin/content/shared.tsx',
  'components/admin/members/MemberPanel.tsx',
  'components/admin/sections/AuditLog.tsx',
  'pages/AdminDashboard.tsx',
]);

describe('règles de l\'interface', () => {
  it('aucun menu déroulant natif du navigateur (<select>) : Dropdown / SearchableSelect de PickerKit', () => {
    const offenders = files(SRC)
      .filter((file) => /<select[\s>]/.test(readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')))
      .map(relative)
      .filter((file) => !KNOWN_NATIVE_SELECTS.has(file));
    expect(offenders).toEqual([]);
  });

  it('pas de « use client » (directive Next.js, sans effet dans ce projet Vite) dans App.tsx', () => {
    expect(readFileSync(join(SRC, 'App.tsx'), 'utf8')).not.toMatch(/^["']use client["']/m);
  });
});
