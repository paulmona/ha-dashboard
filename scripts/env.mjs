// Settings from .env (overridden by the real environment), shared by the deploy scripts.
import { existsSync, readFileSync } from 'node:fs';

const file = Object.fromEntries(
  (existsSync('.env') ? readFileSync('.env', 'utf8') : '')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);

export const setting = (name) => process.env[name] ?? file[name];

// HA_FOLDERS=music:living-room serves the music dashboard from /config/www/living-room.
// A dashboard not listed keeps its own name.
const folders = Object.fromEntries(
  (setting('HA_FOLDERS') ?? '').split(',').map((p) => p.trim().split(':')).filter((p) => p.length === 2 && p[0] && p[1]),
);
export const haFolder = (dash) => folders[dash] ?? dash;
