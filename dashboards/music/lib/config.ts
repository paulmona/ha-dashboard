import type { MusicConfig } from './types';

export async function loadConfig(): Promise<MusicConfig> {
  // Once HA's own frontend has been opened in this browser (to sign in), its service worker answers for /local too, with
  // the copy from last time. A new address each time gets past it.
  const res = await fetch(`./config.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json not found next to index.html. Copy config.example.json and edit it.');
  const raw = (await res.json()) as Partial<MusicConfig>;
  if (!raw.rooms?.length) throw new Error('config.json needs at least one entry in "rooms".');
  return { title: 'Music', presets: [], playlists: [], maxVolume: 0.7, ...raw } as MusicConfig;
}
