// Pure helpers for Music Assistant data. Kept free of HA calls so they can be tested.
import type { MediaItem, MediaType } from './types';

type Raw = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const names = (v: unknown) =>
  Array.isArray(v) ? v.map((a) => str((a as Raw)?.name)).filter(Boolean).join(', ') || undefined : undefined;

/** Turns one item from music_assistant.search or get_library into what the screen needs. Returns null for junk. */
export function toItem(raw: unknown, fallbackType: MediaType): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  const uri = str(r.uri), name = str(r.name);
  if (!uri || !name) return null;
  const mediaType = (str(r.media_type) as MediaType | undefined) ?? fallbackType;
  const subtitle = mediaType === 'playlist' ? str(r.owner) : names(r.artists);
  return { uri, name, mediaType, image: str(r.image), subtitle };
}

export interface SearchResults { artists: MediaItem[]; tracks: MediaItem[]; albums: MediaItem[]; playlists: MediaItem[] }

export function toSearchResults(raw: unknown): SearchResults {
  const r = (raw ?? {}) as Raw;
  const list = (key: string, type: MediaType) =>
    (Array.isArray(r[key]) ? (r[key] as unknown[]) : []).map((x) => toItem(x, type)).filter((x): x is MediaItem => x !== null);
  return { artists: list('artists', 'artist'), tracks: list('tracks', 'track'), albums: list('albums', 'album'), playlists: list('playlists', 'playlist') };
}

/** Orders library playlists to match the pinned URIs; with no pins, returns the library as is. */
export function pickPlaylists(library: MediaItem[], pinned: string[]): MediaItem[] {
  if (!pinned.length) return library;
  const byUri = new Map(library.map((p) => [p.uri, p]));
  return pinned.map((uri) => byUri.get(uri)).filter((p): p is MediaItem => p !== undefined);
}

/** Which speakers to add to and remove from the leader's group to end up with exactly `wanted`. */
export function groupChanges(leader: string, current: string[], wanted: string[]): { join: string[]; unjoin: string[] } {
  const have = new Set(current.filter((e) => e !== leader));
  const want = new Set(wanted.filter((e) => e !== leader));
  return { join: [...want].filter((e) => !have.has(e)), unjoin: [...have].filter((e) => !want.has(e)) };
}

/** Where playback is right now, from the entity's position and when it was reported. */
export function position(attrs: Raw, state: string, now: number): number | null {
  const pos = attrs.media_position, dur = attrs.media_duration, at = str(attrs.media_position_updated_at);
  if (typeof pos !== 'number' || typeof dur !== 'number' || dur <= 0) return null;
  const elapsed = state === 'playing' && at ? (now - Date.parse(at)) / 1000 : 0;
  return Math.min(dur, Math.max(0, pos + elapsed)) / dur;
}
