// Pure helpers, kept free of HA calls so they can be tested.
import type { BrowseNode } from '$shared/ha.svelte';
import type { MediaItem } from './types';

/**
 * The plain Spotify URI inside a media browser id. HA's Spotify integration
 * prefixes ids with its own scheme (spotify://<entry>/spotify:playlist:...),
 * and Sonos only understands the spotify:playlist:... part.
 */
export function spotifyUri(id: string): string | null {
  return id.match(/spotify:(?:user:[^:/]+:)?(?:playlist|album|track|artist|show|episode):[A-Za-z0-9]+/)?.[0] ?? null;
}

export function toPlaylists(node: BrowseNode): MediaItem[] {
  return (node.children ?? []).flatMap((c) => {
    const uri = c.can_play === false ? null : spotifyUri(c.media_content_id);
    return uri ? [{ uri, name: c.title, image: c.thumbnail ?? undefined }] : [];
  });
}

/** The Spotify library inside a player's media browser. */
export function findSpotify(root: BrowseNode): BrowseNode | undefined {
  return root.children?.find((c) => /^spotify:\/\//.test(c.media_content_id))
    ?? root.children?.find((c) => /spotify/i.test(c.title));
}

/** The child of the Spotify library that holds your playlists. */
export function findPlaylistsFolder(root: BrowseNode): BrowseNode | undefined {
  return root.children?.find((c) => /current_user_playlists/.test(c.media_content_id))
    ?? root.children?.find((c) => /^playlists$/i.test(c.title));
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** One SpotifyPlus search result (a Spotify Web API object) as the screen shows it. Null for junk. */
export function toItem(raw: unknown): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  const uri = str(r.uri), name = str(r.name);
  if (!uri || !name) return null;
  const album = (r.album ?? {}) as Raw;
  const images = (Array.isArray(r.images) ? r.images : Array.isArray(album.images) ? album.images : []) as Raw[];
  const image = str(r.image_url) ?? str(album.image_url) ?? str(images[1]?.url ?? images[0]?.url);
  const artists = Array.isArray(r.artists) ? (r.artists as Raw[]).map((a) => str(a?.name)).filter(Boolean).join(', ') : '';
  const owner = str(((r.owner ?? {}) as Raw).display_name);
  return { uri, name, image, subtitle: artists || owner };
}

export interface SearchResults { artists: MediaItem[]; tracks: MediaItem[]; albums: MediaItem[]; playlists: MediaItem[] }

export function toItems(response: unknown): MediaItem[] {
  const items = ((response as Raw)?.result as Raw | undefined)?.items;
  return (Array.isArray(items) ? items : []).map(toItem).filter((x): x is MediaItem => x !== null);
}

/** Orders playlists to match the pinned URIs; with no pins, returns them as is. */
export function pickPlaylists(all: MediaItem[], pinned: string[]): MediaItem[] {
  if (!pinned.length) return all;
  const byUri = new Map(all.map((p) => [p.uri, p]));
  return pinned.map((uri) => byUri.get(uri)).filter((p): p is MediaItem => p !== undefined);
}

/** How this tablet has arranged its playlists: dragged into an order, some hidden. Kept in the browser. */
export interface PlaylistLayout { order: string[]; hidden: string[] }

/** Playlists in the tablet's order, hidden ones left out. Ones it hasn't seen yet go after, in Spotify's order. */
export function arrangePlaylists(all: MediaItem[], layout: PlaylistLayout): MediaItem[] {
  const hidden = new Set(layout.hidden);
  const rank = new Map(layout.order.map((uri, i) => [uri, i]));
  return all
    .map((p, i) => ({ p, key: rank.get(p.uri) ?? layout.order.length + i }))
    .filter(({ p }) => !hidden.has(p.uri))
    .sort((a, b) => a.key - b.key)
    .map(({ p }) => p);
}

/** Which speakers to add to and remove from the leader's group to end up with exactly `wanted`. */
export function groupChanges(leader: string, current: string[], wanted: string[]): { join: string[]; unjoin: string[] } {
  const have = new Set(current.filter((e) => e !== leader));
  const want = new Set(wanted.filter((e) => e !== leader));
  return { join: [...want].filter((e) => !have.has(e)), unjoin: [...have].filter((e) => !want.has(e)) };
}

/** Where playback is right now, from the entity's position and when it was reported. */
export function position(attrs: Record<string, unknown>, state: string, now: number): number | null {
  const pos = attrs.media_position, dur = attrs.media_duration, at = attrs.media_position_updated_at;
  if (typeof pos !== 'number' || typeof dur !== 'number' || dur <= 0) return null;
  const elapsed = state === 'playing' && typeof at === 'string' ? (now - Date.parse(at)) / 1000 : 0;
  return Math.min(dur, Math.max(0, pos + elapsed)) / dur;
}
