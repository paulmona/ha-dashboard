// Builds one dashboard and copies it to Home Assistant's www folder over SSH.
//   npm run deploy -- music
// Needs the HA "Terminal & SSH" add-on with your key, and HA_SSH in .env
// (for example root@homeassistant.local). Lands in /config/www/<dashboard>, or the
// folder HA_FOLDERS maps it to (HA_FOLDERS=music:living-room).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { haFolder, setting } from './env.mjs';

const dash = process.argv[2];
if (!dash || !existsSync(`dashboards/${dash}`)) { console.error('Usage: npm run deploy -- <dashboard folder name>'); process.exit(1); }
const target = setting('HA_SSH');
if (!target) { console.error('Set HA_SSH in .env (for example root@homeassistant.local)'); process.exit(1); }
if (!existsSync(`dashboards/${dash}/public/config.json`)) {
  console.error(`dashboards/${dash}/public/config.json is missing: copy config.example.json and edit it`); process.exit(1);
}

const folder = haFolder(dash);
const path = `/config/www/${folder}`;
const run = (cmd) => { console.log(`$ ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
run(`npm run build -- ${dash}`);
run(`ssh ${target} "mkdir -p ${path}"`);
run(`scp -r dist/${dash}/. ${target}:${path}/`);
console.log(`\nDeployed. Open <your HA URL>/local/${dash}/index.html on the tablet.`);
