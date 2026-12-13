// Everything the dashboard asks Home Assistant to do with music.
import { call, callForResponse, entity } from '$shared/ha.svelte';
import { groupChanges, toItem, toSearchResults, type SearchResults } from './media';
import type { MediaItem, Preset, Room } from './types';

export function search(entry: string, query: string): Promise<SearchResults> {
  return callForResponse('music_assistant', 'search', {
    config_entry_id: entry, name: query, limit: 8, media_type: ['artist', 'track', 'album', 'playlist'],
  }).then(toSearchResults);
}

export async function libraryPlaylists(entry: string): Promise<MediaItem[]> {
  const r = await callForResponse<{ items?: unknown[] }>('music_assistant', 'get_library', {
    config_entry_id: entry, media_type: 'playlist', limit: 100, order_by: 'name',
  });
  return (r?.items ?? []).map((x) => toItem(x, 'playlist')).filter((x): x is MediaItem => x !== null);
}

export function play(player: string, uri: string, mediaType: string): Promise<unknown> {
  return call('music_assistant', 'play_media', { media_id: uri, media_type: mediaType, enqueue: 'replace' }, { entity_id: player });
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
  await setVolume(members(leader), Math.min(p.volume, maxVolume));
  if (p.shuffle !== undefined) await call('media_player', 'shuffle_set', { shuffle: p.shuffle }, { entity_id: leader });
  await play(leader, p.media, p.mediaType);
}

export const transport = (player: string, action: 'media_play_pause' | 'media_next_track' | 'media_previous_track') =>
  call('media_player', action, undefined, { entity_id: player });
