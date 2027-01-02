export interface MediaItem {
  /** A Spotify URI such as spotify:playlist:37i9dQZF1DX4xuWVBs4FgJ, which Sonos plays directly. */
  uri: string;
  name: string;
  image?: string;
  /** Artist for songs and albums, owner for playlists. */
  subtitle?: string;
}

export interface Room {
  name: string;
  /** The Sonos media_player for this speaker. */
  entity: string;
}

export interface Preset {
  name: string;
  caption: string;
  icon: string;
  /** A Spotify URI: spotify:playlist:<id>, spotify:album:<id>, ... */
  media: string;
  /** 0 to 1, applied to every speaker in the group before playing. */
  volume: number;
  /** Group every room before playing (the party button). */
  allRooms?: boolean;
  shuffle?: boolean;
}

export interface AssistAgent {
  name: string;
  /** Accent for the overlay, any CSS colour. */
  color?: string;
  /** The wake word phrase that calls this assistant, as the wake word sensor reports it. */
  wakeWord?: string;
}

/** A Simli talking face for one assistant, in place of the orb. */
export interface FaceConfig {
  /** The assistant (an `agents` name) who gets the face. */
  agent: string;
  /** A rest_command that returns a Simli session token; the API key and face stay in HA. */
  tokenAction: string;
  /** Simli faces to pick from on the tablet; the first is the default. The pick is sent to the token action as `face_id`. Leave out to use the face set in HA. */
  faces?: { name: string; id: string }[];
  /** A sensor holding the URL of the satellite's latest reply audio (Ava's "Last Reply"). Without it the reply is read from pipeline debug, which needs an admin login. */
  replySensor?: string;
  /** The assist pipeline that assistant runs on, by name, for pipeline debug. Leave out for the preferred one. */
  pipeline?: string;
  /** The tablet's own voice output (Ava's media_player), muted while the face speaks so the reply isn't heard twice. */
  mute?: string;
  /** The switch that mutes the tablet's microphone (Ava's "Mute Microphone"): on until the face stops talking, so the assistant doesn't hear its own reply. */
  micMute?: string;
}

export interface AlarmFaceConfig {
  /** An alarm panel (Alarmo, for example). While it is pending (the entry delay), a face says `message`. */
  entity: string;
  /** The Simli face to use, by id. Shown whether or not this tablet has the voice face turned on. */
  face: string;
  /** The caption under the face. */
  caption: string;
  /**
   * A recorded video of the warning, with its sound. Loaded ahead and played at once, where the live face takes several
   * seconds to connect. The live face still says `message` if the recording can't be loaded or played.
   */
  video?: string;
  /**
   * Recorded greetings for whoever disarms the panel during the entry delay, by the name the panel gives in
   * `changed_by` (the Alarmo user). Nobody else is greeted.
   */
  welcome?: Record<string, { video: string; caption: string }>;
  message: string;
  /** The TTS entity that voices the message. */
  tts: string;
  /** Options for it, such as `voice` and `model`. Leave out for the entity's own voice. */
  ttsOptions?: Record<string, string>;
}

export interface MusicConfig {
  title: string;
  /** Needs `assist.face` for its token action. */
  alarm?: AlarmFaceConfig;
  hassUrl?: string;
  /** The first room is the one this tablet is in and always plays; the others can be added. */
  rooms: Room[];
  presets: Preset[];
  /** Playlist URIs to show in the sidebar, in this order. Leave empty to show all your Spotify playlists. */
  playlists: string[];
  /** A SpotifyPlus media_player. Turns on Spotify search; leave out to hide the search button. */
  search?: string;
  /** A voice assistant on this tablet (an assist_satellite). While it listens, thinks or talks, an overlay says so. */
  assist?: {
    entity: string;
    name?: string;
    /** Conversation agents by entity id. The overlay names and colours whichever one answers (known from Thinking on). */
    agents?: Record<string, AssistAgent>;
    /** A sensor holding the last wake word heard (Ava's "Last Wake Word"). With `wakeWord` on each agent, the overlay knows the assistant from Listening on. */
    wakeWordSensor?: string;
    face?: FaceConfig;
  };
  /** Seconds without a touch before the open sidebar folds itself away. Leave out to keep it open until closed. */
  sidebarTimeout?: number;
  /** Highest volume the slider reaches, 0 to 1. Keeps a guest from maxing out the speakers. */
  maxVolume: number;
}
