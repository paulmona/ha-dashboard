import type { MusicConfig } from './types';

export async function loadConfig(): Promise<MusicConfig> {
  const res = await fetch('./config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json not found next to index.html. Copy config.example.json and edit it.');
  const raw = (await res.json()) as Partial<MusicConfig>;
  if (!raw.musicAssistant) throw new Error('config.json needs "musicAssistant": the config entry id of the Music Assistant integration.');
  if (!raw.rooms?.length) throw new Error('config.json needs at least one entry in "rooms".');
  return { title: 'Music', presets: [], playlists: [], maxVolume: 0.7, ...raw } as MusicConfig;
}
