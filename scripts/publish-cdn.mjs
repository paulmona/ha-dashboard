// Publishes every built dashboard to the `deploy` branch and writes, for each,
// a tiny index.html for Home Assistant that loads it from jsDelivr pinned to
// that commit. Only index.html and config.json then need to live in HA's www
// folder, which suits setups that can write text files to HA but cannot copy
// binaries.
//
//   npm run publish:cdn  ->  ha/<dashboard>/index.html, config.json (and manifest.webmanifest), to copy into /config/www/<dashboard>/
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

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
  const html = readFileSync(`dist/${d}/index.html`, 'utf8').replace(/(src|href)="\.\/(assets\/[^"]+)"/g, `$1="${base}$2"`);
  mkdirSync(`ha/${d}`, { recursive: true });
  writeFileSync(`ha/${d}/index.html`, html);
  if (existsSync(`dashboards/${d}/public/config.json`)) cpSync(`dashboards/${d}/public/config.json`, `ha/${d}/config.json`);
  // A web app manifest has to come from HA's own origin; its icons can stay on the CDN.
  if (existsSync(`dist/${d}/manifest.webmanifest`)) {
    writeFileSync(`ha/${d}/manifest.webmanifest`, readFileSync(`dist/${d}/manifest.webmanifest`, 'utf8').replace(/"\.\/(icon-[^"]+)"/g, `"${base}$1"`));
  }
}
console.log(`deploy@${sha}\nCopy ha/<dashboard>/index.html and config.json to /config/www/<dashboard>/`);
