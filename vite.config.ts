import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// One dashboard per folder under dashboards/. Pick it with DASH=<name>;
// each builds to dist/<name> and is served by HA from /config/www/<name>.
const dash = process.env.DASH ?? 'hallway';
const known = readdirSync('dashboards');
if (!known.includes(dash)) throw new Error(`DASH=${dash} is not one of: ${known.join(', ')}`);

const shared = fileURLToPath(new URL('./shared', import.meta.url));
const bootHtml = readFileSync(`${shared}/boot.html`, 'utf8');

export default defineConfig({
  root: `dashboards/${dash}`,
  base: './',
  resolve: { alias: { $shared: shared } },
  plugins: [
    svelte({ configFile: fileURLToPath(new URL('./svelte.config.js', import.meta.url)) }),
    { name: 'shared-boot', transformIndexHtml: (html) => html.replace('<!-- shared/boot.html -->', bootHtml) },
  ],
  build: { target: 'es2020', assetsInlineLimit: 0, outDir: `../../dist/${dash}`, emptyOutDir: true },
  test: { root: '.', include: ['dashboards/**/*.test.ts', 'shared/**/*.test.ts'] },
});
