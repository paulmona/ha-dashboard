// Builds every dashboard, or only the ones named: npm run build -- living-room
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('dashboards');
for (const name of names) {
  console.log(`\n== ${name}`);
  execSync('vite build', { stdio: 'inherit', env: { ...process.env, DASH: name } });
}
