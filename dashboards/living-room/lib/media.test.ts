import { describe, expect, it } from 'vitest';
import { groupChanges, pickPlaylists, position, toItem, toSearchResults } from './media';

describe('toItem', () => {
  it('maps a track with its artists', () => {
    expect(toItem({ uri: 'spotify://track/1', name: 'Song', media_type: 'track', image: 'http://i/1.jpg',
      artists: [{ name: 'A' }, { name: 'B' }] }, 'track'))
      .toEqual({ uri: 'spotify://track/1', name: 'Song', mediaType: 'track', image: 'http://i/1.jpg', subtitle: 'A, B' });
  });
  it('uses the owner for playlists and tolerates a missing image', () => {
    expect(toItem({ uri: 'spotify://playlist/9', name: 'Dinner', owner: 'Paul' }, 'playlist'))
      .toEqual({ uri: 'spotify://playlist/9', name: 'Dinner', mediaType: 'playlist', image: undefined, subtitle: 'Paul' });
  });
  it('drops items without a uri or name', () => {
    expect(toItem({ name: 'x' }, 'track')).toBeNull();
    expect(toItem(null, 'track')).toBeNull();
  });
});

describe('toSearchResults', () => {
  it('returns empty lists for a missing or odd response', () => {
    expect(toSearchResults(undefined)).toEqual({ artists: [], tracks: [], albums: [], playlists: [] });
    expect(toSearchResults({ artists: 'nope' }).artists).toEqual([]);
  });
});

describe('pickPlaylists', () => {
  const lib = [{ uri: 'a', name: 'A', mediaType: 'playlist' as const }, { uri: 'b', name: 'B', mediaType: 'playlist' as const }];
  it('follows the pinned order and skips unknown pins', () => {
    expect(pickPlaylists(lib, ['b', 'zzz', 'a']).map((p) => p.uri)).toEqual(['b', 'a']);
  });
  it('shows the whole library when nothing is pinned', () => {
    expect(pickPlaylists(lib, [])).toBe(lib);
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
