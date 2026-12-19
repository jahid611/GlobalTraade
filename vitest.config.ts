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
    env: {
      VITE_SUPABASE_URL: 'https://test-placeholder.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-placeholder-key',
    },
  },
});
