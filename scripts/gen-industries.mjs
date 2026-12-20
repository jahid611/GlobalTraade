// Recopie la liste des secteurs (src/i18n.ts, `industriesFr`) dans
// src/lib/server/industriesFr.ts, lue par les fonctions Cloudflare
// (aperçus de partage des annonces) qui ne peuvent pas charger i18n.ts.
//
//   npm run gen:industries
//
// src/lib/shareMeta.test.ts échoue si les deux listes ne sont plus identiques.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(`${root}src/i18n.ts`, 'utf8');
const start = source.indexOf('export const industriesFr');
const body = source.slice(source.indexOf('{', start), source.indexOf('\n};', start) + 2);
const entries = {};
for (const match of body.matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/gm)) {
  entries[JSON.parse(match[1])] = JSON.parse(match[2]);
}
writeFileSync(
  `${root}src/lib/server/industriesFr.ts`,
  `// Fichier généré par scripts/gen-industries.mjs (npm run gen:industries) : ne pas modifier à la main.\n// Copie de \`industriesFr\` (src/i18n.ts) pour les fonctions Cloudflare.\n\nexport const industriesFr: Record<string, string> = ${JSON.stringify(entries, null, 2)};\n`,
);
console.log(`${Object.keys(entries).length} secteurs écrits dans src/lib/server/industriesFr.ts`);
