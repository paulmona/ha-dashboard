// Builds and copies the dashboard to Home Assistant's www folder over SSH.
// Needs the HA "Terminal & SSH" add-on with your key, and a .env file:
//   HA_SSH=root@homeassistant.local
//   HA_PATH=/config/www/hallway
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const env = Object.fromEntries(
  (existsSync('.env') ? readFileSync('.env', 'utf8') : '')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const target = process.env.HA_SSH ?? env.HA_SSH;
const path = process.env.HA_PATH ?? env.HA_PATH ?? '/config/www/hallway';
if (!target) { console.error('Set HA_SSH in .env (for example root@homeassistant.local)'); process.exit(1); }
if (!existsSync('public/config.json')) { console.error('public/config.json is missing: copy config.example.json and edit it'); process.exit(1); }

const run = (cmd) => { console.log(`$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
run('npm run build');
run(`ssh ${target} "mkdir -p ${path}"`);
run(`scp -r dist/. ${target}:${path}/`);
console.log(`\nDeployed. Open <your HA URL>/local/hallway/index.html on the tablet.`);
