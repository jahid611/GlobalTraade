import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  test: {
    // On ne teste que notre code source (pas node_modules ni les libs).
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    environment: 'node',
    // Les tests unitaires ne touchent jamais le réseau, mais le client
    // Supabase exige ces variables à l'import : valeurs factices, pour que
    // `npx vitest run` passe aussi sans fichier d'environnement local (et ne
    // vise jamais la vraie base).
    // Le verre liquide (Liqui) importe sa feuille CSS : la passer par Vite
    // plutôt que par Node, qui ne sait pas lire un .css.
    server: { deps: { inline: [/@liqui-design/] } },
    env: {
      VITE_SUPABASE_URL: 'https://test-placeholder.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-placeholder-key',
    },
  },
});
