// Publishes the built app to the `deploy` branch and writes a tiny index.html
// for Home Assistant that loads it from jsDelivr, pinned to that commit.
// Only index.html and config.json then need to live in HA's www folder, which
// suits setups that can write text files to HA but cannot copy binaries.
//
//   npm run publish:cdn            -> ha/index.html and ha/config.json to copy into /config/www/hallway
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const REPO = process.env.CDN_REPO ?? 'paulmona/ha-dashboard';
const sh = (cmd, opts = {}) => execSync(cmd, { stdio: ['ignore', 'pipe', 'inherit'], ...opts }).toString().trim();

sh('npm run build');
// config.json describes a house; it never goes to the public branch.
rmSync('dist/config.json', { force: true });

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

const base = `https://cdn.jsdelivr.net/gh/${REPO}@${sha}/`;
const html = readFileSync('dist/index.html', 'utf8').replace(/(src|href)="\.\/(assets\/[^"]+)"/g, `$1="${base}$2"`);
mkdirSync('ha', { recursive: true });
writeFileSync('ha/index.html', html);
if (existsSync('public/config.json')) cpSync('public/config.json', 'ha/config.json');
console.log(`deploy@${sha}\nCopy ha/index.html and ha/config.json to /config/www/hallway/`);
