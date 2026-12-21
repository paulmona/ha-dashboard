// Everything the dashboard asks Home Assistant to do with music: Spotify lists, Sonos plays.
import { browse, call, callForResponse, entity } from '$shared/ha.svelte';
import { findPlaylistsFolder, findSpotify, groupChanges, toItems, toPlaylists, type SearchResults } from './media';
import type { MediaItem, Preset, Room } from './types';

// Browsed through the Sonos: its media browser includes the Spotify library, while
// the Spotify entity itself hides browsing whenever nothing is playing on it.
export async function spotifyPlaylists(sonos: string): Promise<MediaItem[]> {
  const root = await browse(sonos);
  const spotify = findSpotify(root);
  if (!spotify) throw new Error('No Spotify in the Sonos media browser');
  const library = await browse(sonos, spotify.media_content_id, spotify.media_content_type);
  const folder = findPlaylistsFolder(library);
  if (!folder) throw new Error('No playlists folder in the Spotify library');
  return toPlaylists(await browse(sonos, folder.media_content_id, folder.media_content_type));
}

export async function search(spotifyPlus: string, criteria: string): Promise<SearchResults> {
  const one = (kind: string) =>
    callForResponse(`spotifyplus`, `search_${kind}`, { entity_id: spotifyPlus, criteria, limit: 6 }).then(toItems);
  const [artists, tracks, albums, playlists] = await Promise.all(['artists', 'tracks', 'albums', 'playlists'].map(one));
  return { artists, tracks, albums, playlists };
}

const kind = (uri: string) => uri.split(':').slice(-2)[0] || 'playlist';

export const setShuffle = (player: string, shuffle: boolean) =>
  call('media_player', 'shuffle_set', { shuffle }, { entity_id: player });

/** Playlists, albums and artists start shuffled; a single song just plays. */
export async function play(player: string, uri: string, shuffle = kind(uri) !== 'track'): Promise<void> {
  await call('media_player', 'play_media',
    { media_content_id: uri, media_content_type: kind(uri) === 'track' ? 'music' : kind(uri), enqueue: 'replace' },
    { entity_id: player });
  if (kind(uri) !== 'track') await setShuffle(player, shuffle);
}

export const members = (leader: string): string[] =>
  (entity(leader)?.attributes.group_members as string[] | undefined) ?? [leader];

export async function setRooms(leader: string, wanted: string[]): Promise<void> {
  const { join, unjoin } = groupChanges(leader, members(leader), wanted);
  if (join.length) await call('media_player', 'join', { group_members: join }, { entity_id: leader });
  for (const e of unjoin) await call('media_player', 'unjoin', undefined, { entity_id: e });
}

export function setVolume(entities: string[], level: number): Promise<unknown> {
  return call('media_player', 'volume_set', { volume_level: Math.round(level * 100) / 100 }, { entity_id: entities });
}

export async function startPreset(p: Preset, rooms: Room[], maxVolume: number): Promise<void> {
  const leader = rooms[0].entity;
  if (p.allRooms) await setRooms(leader, rooms.map((r) => r.entity));
  await setVolume(p.allRooms ? rooms.map((r) => r.entity) : members(leader), Math.min(p.volume, maxVolume));
  await play(leader, p.media, p.shuffle ?? true);
}

export const transport = (player: string, action: 'media_play_pause' | 'media_next_track' | 'media_previous_track') =>
  call('media_player', action, undefined, { entity_id: player });

export interface QueueItem { title: string; artist?: string; album?: string; id: string }

/** The speaker's own queue (what a playlist loaded onto it), in queue order. */
export async function queue(player: string): Promise<QueueItem[]> {
  const r = await callForResponse<Record<string, { media_title?: string; media_artist?: string; media_album_name?: string; media_content_id: string }[]>>(
    'sonos', 'get_queue', undefined, { entity_id: player });
  return (r[player] ?? []).map((q) => ({ title: q.media_title ?? 'Unknown', artist: q.media_artist, album: q.media_album_name, id: q.media_content_id }));
}

/** Jumps to a song in the queue; `index` counts from 0. */
export const playQueue = (player: string, index: number) =>
  call('sonos', 'play_queue', { queue_position: index }, { entity_id: player });
