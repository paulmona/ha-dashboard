import type { SceneKey } from './scene';

// Resolved relative to the built script, so photos load from wherever the app's
// assets are served: the HA www folder, or a CDN copy of the deploy branch.
// Credits: public/backgrounds/CREDITS.md. A missing photo falls back to the gradient.
export function backgroundUrl(key: SceneKey): string {
  if (import.meta.env.DEV) return `/backgrounds/${key}.jpg`;
  const rel = '../backgrounds/' + key + '.jpg'; // not a literal, so Vite leaves it to runtime
  return new URL(rel, import.meta.url).href;
}
export const fallbackGradient: Record<SceneKey, string> = {
  'sun-day': 'linear-gradient(180deg,#1d5c95 0%,#3a7fb8 45%,#7fb0d6 100%)',
  'cloudy-day': 'linear-gradient(180deg,#45566a 0%,#66788c 50%,#8a9aab 100%)',
  dusk: 'linear-gradient(180deg,#22264d 0%,#6b4a72 50%,#d98a63 100%)',
  'clear-night': 'linear-gradient(180deg,#060b1d 0%,#122045 55%,#26386b 100%)',
  'cloudy-night': 'linear-gradient(180deg,#0e131c 0%,#1f2733 55%,#323d4c 100%)',
  rain: 'linear-gradient(180deg,#26323f 0%,#3b4a5a 50%,#56677a 100%)',
  storm: 'linear-gradient(180deg,#121722 0%,#262d3d 50%,#3b4458 100%)',
  snow: 'linear-gradient(180deg,#5b6b80 0%,#8191a6 55%,#b4c0cf 100%)',
  wind: 'linear-gradient(180deg,#3f5d78 0%,#6b8aa3 50%,#a2b8c6 100%)',
  cold: 'linear-gradient(180deg,#2c4a6e 0%,#5c84ad 55%,#a9c6e0 100%)',
  heat: 'linear-gradient(180deg,#a35a2a 0%,#d08a45 50%,#f0c27a 100%)',
};
