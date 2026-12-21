// ?demo shows the layout with made-up music and no Home Assistant, for screenshots and tweaking styles.
import type { QueueItem } from './music';
import type { HassEntities } from 'home-assistant-js-websocket';
import type { MediaItem, MusicConfig } from './types';

const art = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/></svg>`)}`;

export const demoConfig: MusicConfig = {
  title: 'Music', assist: { entity: 'assist_satellite.demo', name: 'Assistant', agents: { 'conversation.demo_sunday': { name: 'Sunday' }, 'conversation.demo_ha': { name: 'Home Assistant', color: '#18bcf2' } } }, search: 'media_player.spotifyplus_demo', maxVolume: 0.7, playlists: [],
  rooms: [{ name: 'Living Room', entity: 'media_player.lr' }, { name: 'Master Bedroom', entity: 'media_player.bed' },
    { name: 'Master Bathroom', entity: 'media_player.bath' }, { name: 'Gym', entity: 'media_player.gym' }],
  presets: [
    { name: 'Dinner', caption: 'Quiet and mellow', icon: 'dinner', media: 'spotify:playlist:dinner', volume: 0.15 },
    { name: 'Party', caption: 'Every room, louder', icon: 'party', media: 'spotify:playlist:party', volume: 0.35, allRooms: true },
  ],
};

export const demoPlaylists: MediaItem[] = [
  ['Sunday Morning', '#f6d365', '#fda085'], ['90s Alternative', '#5f2c82', '#49a09d'], ['Dinner Jazz', '#3a1c71', '#d76d77'],
  ['Discover Weekly', '#11998e', '#38ef7d'], ['Daily Mix 1', '#2b5876', '#4e4376'], ['Road Trip', '#ee0979', '#ff6a00'],
  ['Focus', '#355c7d', '#6c5b7b'], ['Chill Hits', '#1d976c', '#93f9b9'],
].map(([name, a, b], i) => ({ uri: `spotify:playlist:demo${i}`, name, image: art(a, b) }));

export const demoEntities = (idle = false, assist = ''): HassEntities => ({
  // ?demo=processing or responding answers as Sunday; add &agent=ha for Home Assistant.
  ...Object.fromEntries(['conversation.demo_sunday', 'conversation.demo_ha'].map((id) => [id, {
    entity_id: id, context: { id: '', parent_id: null, user_id: null }, last_changed: '', last_updated: '', attributes: {},
    state: ['processing', 'responding'].includes(assist) && (id === 'conversation.demo_ha') === (new URLSearchParams(location.search).get('agent') === 'ha')
      ? new Date().toISOString() : '2026-01-01T00:00:00Z',
  }])),
  'assist_satellite.demo': {
    entity_id: 'assist_satellite.demo', state: ['listening', 'processing', 'responding'].includes(assist) ? assist : 'idle',
    context: { id: '', parent_id: null, user_id: null }, last_changed: new Date(Date.now() - 2000).toISOString(), last_updated: '', attributes: {},
  },
  'media_player.lr': {
    entity_id: 'media_player.lr', state: idle ? 'idle' : 'playing', context: { id: '', parent_id: null, user_id: null },
    last_changed: '', last_updated: '',
    attributes: { media_title: 'Everybody Wants to Rule the World', media_artist: 'Tears for Fears', media_album_name: 'Songs from the Big Chair',
      entity_picture: art('#ff7e5f', '#2b5876'), volume_level: 0.22, shuffle: true, group_members: ['media_player.lr', 'media_player.bath'],
      media_content_id: 'demo:3', queue_position: 3, media_position: 95, media_duration: 251, media_position_updated_at: new Date().toISOString() },
  },
});

export const demoQueue: QueueItem[] = [
  ['Shout', 'Tears for Fears'], ['Head over Heels', 'Tears for Fears'], ['Everybody Wants to Rule the World', 'Tears for Fears'],
  ['Don\'t You (Forget About Me)', 'Simple Minds'], ['Take On Me', 'a-ha'], ['Just Like Heaven', 'The Cure'],
  ['Once in a Lifetime', 'Talking Heads'], ['Enjoy the Silence', 'Depeche Mode'], ['Blue Monday', 'New Order'], ['Tainted Love', 'Soft Cell'],
].map(([title, artist], i) => ({ title, artist, id: `demo:${i + 1}` }));
