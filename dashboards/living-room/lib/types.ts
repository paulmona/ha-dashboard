export type MediaType = 'track' | 'album' | 'artist' | 'playlist' | 'radio';

export interface MediaItem {
  uri: string;
  name: string;
  mediaType: MediaType;
  image?: string;
  /** Artist for tracks and albums, owner for playlists. */
  subtitle?: string;
}

export interface Room {
  name: string;
  /** The Music Assistant media_player for this speaker. */
  entity: string;
}

export interface Preset {
  name: string;
  caption: string;
  icon: string;
  /** A Music Assistant URI, for example spotify://playlist/37i9dQZF1DX4xuWVBs4FgJ */
  media: string;
  mediaType: MediaType;
  /** 0 to 1, applied to every speaker in the group before playing. */
  volume: number;
  /** Group every room before playing (the party button). */
  allRooms?: boolean;
  shuffle?: boolean;
}

export interface MusicConfig {
  title: string;
  hassUrl?: string;
  /** Config entry id of the Music Assistant integration (Settings, Devices & services, Music Assistant, the id in the URL). */
  musicAssistant: string;
  /** The first room is the one this tablet is in and always plays; the others can be added. */
  rooms: Room[];
  presets: Preset[];
  /** Playlist URIs to show in the sidebar, in this order. Leave empty to show your Spotify library playlists. */
  playlists: string[];
  /** Highest volume the slider reaches, 0 to 1. Keeps a guest from maxing out the speakers. */
  maxVolume: number;
}
