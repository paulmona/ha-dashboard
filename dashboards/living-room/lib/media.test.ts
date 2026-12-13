import { describe, expect, it } from 'vitest';
import type { BrowseNode } from '$shared/ha.svelte';
import { findPlaylistsFolder, findSpotify, groupChanges, pickPlaylists, position, spotifyUri, toItems, toPlaylists } from './media';

const node = (title: string, id: string, extra: Partial<BrowseNode> = {}): BrowseNode =>
  ({ title, media_content_id: id, media_content_type: 'playlist', ...extra });

describe('spotifyUri', () => {
  it('pulls the Spotify URI out of an HA browser id', () => {
    expect(spotifyUri('spotify://01J9ABC/spotify:playlist:37i9dQZF1DX4xuWVBs4FgJ')).toBe('spotify:playlist:37i9dQZF1DX4xuWVBs4FgJ');
    expect(spotifyUri('spotify:album:6deiaArbeoqp1xPEGdEKp1')).toBe('spotify:album:6deiaArbeoqp1xPEGdEKp1');
  });
  it('rejects folders and junk', () => {
    expect(spotifyUri('spotify://01J9ABC/current_user_playlists')).toBeNull();
    expect(spotifyUri('')).toBeNull();
  });
});

describe('toPlaylists', () => {
  it('keeps playable Spotify items with their cover', () => {
    const folder = node('Playlists', 'x', { children: [
      node('Dinner', 'spotify://e/spotify:playlist:aaa', { thumbnail: 'https://i/1.jpg' }),
      node('Folder', 'spotify://e/something_else'),
      node('Locked', 'spotify://e/spotify:playlist:bbb', { can_play: false }),
    ] });
    expect(toPlaylists(folder)).toEqual([{ uri: 'spotify:playlist:aaa', name: 'Dinner', image: 'https://i/1.jpg' }]);
  });
});

describe('findPlaylistsFolder', () => {
  it('finds the playlists folder by id, then by title', () => {
    const a = node('Root', 'r', { children: [node('Recently played', 'spotify://e/current_user_recently_played'), node('Your playlists', 'spotify://e/current_user_playlists')] });
    expect(findPlaylistsFolder(a)?.title).toBe('Your playlists');
    const b = node('Root', 'r', { children: [node('Playlists', 'p')] });
    expect(findPlaylistsFolder(b)?.title).toBe('Playlists');
  });
});

describe('findSpotify', () => {
  it('finds the Spotify library among Sonos sources', () => {
    const root = node('Sonos', '', { children: [node('Favorites', 'favorites'), node('paulmona', 'spotify://01KKZGX73VZJ1R38QNG4XAECY1')] });
    expect(findSpotify(root)?.title).toBe('paulmona');
    expect(findSpotify(node('Sonos', '', { children: [node('Spotify', 'media-source://spotify')] }))?.title).toBe('Spotify');
    expect(findSpotify(node('Sonos', '', { children: [node('Favorites', 'favorites')] }))).toBeUndefined();
  });
});

describe('pickPlaylists', () => {
  const all = [{ uri: 'a', name: 'A' }, { uri: 'b', name: 'B' }];
  it('follows the pinned order and skips unknown pins', () => {
    expect(pickPlaylists(all, ['b', 'zzz', 'a']).map((p) => p.uri)).toEqual(['b', 'a']);
  });
  it('shows everything when nothing is pinned', () => {
    expect(pickPlaylists(all, [])).toBe(all);
  });
});

describe('groupChanges', () => {
  it('adds and removes only what differs, never the leader', () => {
    expect(groupChanges('lr', ['lr', 'bath'], ['lr', 'bed'])).toEqual({ join: ['bed'], unjoin: ['bath'] });
    expect(groupChanges('lr', ['lr'], ['lr'])).toEqual({ join: [], unjoin: [] });
  });
});

describe('position', () => {
  it('advances while playing and holds while paused', () => {
    const at = '2026-12-13T10:00:00Z';
    const attrs = { media_position: 30, media_duration: 120, media_position_updated_at: at };
    expect(position(attrs, 'playing', Date.parse(at) + 30_000)).toBe(0.5);
    expect(position(attrs, 'paused', Date.parse(at) + 30_000)).toBe(0.25);
  });
  it('is null without a duration', () => {
    expect(position({}, 'playing', 0)).toBeNull();
  });
});

describe('toItems', () => {
  it('maps SpotifyPlus tracks, artists and playlists', () => {
    const r = { result: { items: [
      { uri: 'spotify:track:1', name: 'Creep', artists: [{ name: 'Radiohead' }], album: { image_url: 'https://i/a.jpg' } },
      { uri: 'spotify:artist:2', name: 'Radiohead', image_url: 'https://i/r.jpg', artists: undefined },
      { uri: 'spotify:playlist:3', name: 'Mix', owner: { display_name: 'Paul M' }, images: [{ url: 'https://i/big.jpg' }, { url: 'https://i/mid.jpg' }] },
      { name: 'no uri' },
    ] } };
    expect(toItems(r)).toEqual([
      { uri: 'spotify:track:1', name: 'Creep', image: 'https://i/a.jpg', subtitle: 'Radiohead' },
      { uri: 'spotify:artist:2', name: 'Radiohead', image: 'https://i/r.jpg', subtitle: undefined },
      { uri: 'spotify:playlist:3', name: 'Mix', image: 'https://i/mid.jpg', subtitle: 'Paul M' },
    ]);
  });
  it('is empty for an odd response', () => {
    expect(toItems(undefined)).toEqual([]);
    expect(toItems({ result: { items: 'x' } })).toEqual([]);
  });
});
