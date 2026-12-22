// Publishes every built dashboard to the `deploy` branch and writes, for each,
// a tiny index.html for Home Assistant that loads it from jsDelivr pinned to
// that commit. Only a few small text files then need to live in HA's www
// folder, which suits setups that can write text files to HA but cannot copy
// binaries.
//
//   npm run publish:cdn  ->  ha/<folder>/build.json, index.html, config.json (and manifest.webmanifest),
//   to copy into /config/www/<folder>/ (the dashboard's name, or its HA_FOLDERS mapping). After the first copy, a new build only needs build.json.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { haFolder } from './env.mjs';

const REPO = process.env.CDN_REPO ?? 'paulmona/ha-dashboard';
const sh = (cmd, opts = {}) => execSync(cmd, { stdio: ['ignore', 'pipe', 'inherit'], ...opts }).toString().trim();

const dashes = readdirSync('dashboards');
sh('npm run build');
// config.json describes a house; it never goes to the public branch.
for (const d of dashes) rmSync(`dist/${d}/config.json`, { force: true });

const wt = '.deploy-worktree';
rmSync(wt, { recursive: true, force: true });
const hasRemote = sh('git ls-remote --heads origin deploy') !== '';
if (hasRemote) { sh(`git fetch -q origin deploy`); sh(`git worktree add -q -B deploy ${wt} origin/deploy`); }
else { sh(`git worktree add -q --orphan -b deploy ${wt}`); }
sh(`git -C ${wt} rm -rq --ignore-unmatch .`);
cpSync('dist', wt, { recursive: true });
writeFileSync(`${wt}/README.md`, `Built output of ${REPO}@main for CDN loading. Do not edit by hand.\n`);
sh(`git -C ${wt} add -A`);
const source = sh('git rev-parse --short HEAD');
try { sh(`git -C ${wt} commit -q -m "Build of ${source}"`); } catch { /* nothing changed */ }
sh(`git -C ${wt} push -q origin deploy`);
const sha = sh(`git -C ${wt} rev-parse HEAD`);
sh(`git worktree remove --force ${wt}`);

for (const d of dashes) {
  const base = `https://cdn.jsdelivr.net/gh/${REPO}@${sha}/${d}/`;
  // HA serves /local/ with a month-long cache, and an installed web app keeps showing whatever
  // index.html it cached. So index.html never changes between builds: it reads the bundle's
  // address from build.json, fetched uncached, and loads that.
  const built = readFileSync(`dist/${d}/index.html`, 'utf8');
  const js = built.match(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/);
  const css = built.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/);
  if (!js || !css) throw new Error(`dist/${d}/index.html: bundle tags not found`);
  const loader = `<script>
    fetch('./build.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (b) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.crossOrigin = ''; l.href = b.css; document.head.appendChild(l);
      var s = document.createElement('script'); s.type = 'module'; s.crossOrigin = ''; s.src = b.js; document.head.appendChild(s);
    }).catch(function (e) { window.__bootError && window.__bootError('Could not read build.json: ' + e); });
  </script>`;
  const out = `ha/${haFolder(d)}`;
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/index.html`, built.replace(js[0], loader).replace(css[0], ''));
  writeFileSync(`${out}/build.json`, JSON.stringify({ js: base + js[1], css: base + css[1] }, null, 2) + '\n');
  if (existsSync(`dashboards/${d}/public/config.json`)) cpSync(`dashboards/${d}/public/config.json`, `${out}/config.json`);
  // A web app manifest has to come from HA's own origin; its icons can stay on the CDN.
  if (existsSync(`dist/${d}/manifest.webmanifest`)) {
    writeFileSync(`${out}/manifest.webmanifest`, readFileSync(`dist/${d}/manifest.webmanifest`, 'utf8').replace(/"\.\/(icon-[^"]+)"/g, `"${base}$1"`));
  }
}
console.log(`deploy@${sha}`);
for (const d of dashes) console.log(`Copy ha/${haFolder(d)}/build.json (and, if changed, index.html, config.json, manifest.webmanifest) to /config/www/${haFolder(d)}/`);
