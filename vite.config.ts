import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Served by Home Assistant from /config/www/hallway, which HA exposes at /local/hallway/.
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: { target: 'es2020', assetsInlineLimit: 0 },
  test: { include: ['src/**/*.test.ts'] },
});
