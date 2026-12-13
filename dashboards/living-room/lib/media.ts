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

/** Orders playlists to match the pinned URIs; with no pins, returns them as is. */
export function pickPlaylists(all: MediaItem[], pinned: string[]): MediaItem[] {
  if (!pinned.length) return all;
  const byUri = new Map(all.map((p) => [p.uri, p]));
  return pinned.map((uri) => byUri.get(uri)).filter((p): p is MediaItem => p !== undefined);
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
