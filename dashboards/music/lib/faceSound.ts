/**
 * Is the talking face's sound really playing? Simli's picture and sound arrive as separate streams, and the player's
 * own word can't be trusted: play() on an <audio> with nothing connected reads as playing at once. Its clock only
 * moves while sound is being played, so that is what counts.
 */
export interface SoundReading {
  /** The voice stream on the player, if one is connected and hasn't ended. */
  connected: boolean;
  paused: boolean;
  muted: boolean;
  volume: number;
  /** The player's clock (s). */
  time: number;
  /** Loudness in the stream itself, 0 to 1; undefined when it can't be measured. */
  level?: number;
}

/** Below this the stream counts as silent. */
const HEARD = 0.01;
/** Bad readings in a row before the sound is given up on. */
const TRIES = 3;

export class SoundWatch {
  /** Loudest the stream has been since the reply started. */
  peak?: number;
  private last?: number;
  private bad = 0;

  /** `restart` asks the player to play again; `silentMs` is how long a reply may run without any sound in the stream. */
  constructor(private read: () => SoundReading, private restart: () => void, private silentMs: number) {}

  /** Why it isn't playing, or undefined when it is. Needs two calls: the clock has to have moved in between. */
  private fault(): string | undefined {
    const r = this.read();
    const moved = this.last !== undefined && r.time > this.last;
    this.last = r.time;
    if (r.level !== undefined) this.peak = Math.max(this.peak ?? 0, r.level);
    if (!r.connected) return 'no voice stream connected';
    if (r.paused) return 'player paused';
    if (r.muted || !(r.volume > 0)) return 'player muted';
    return moved ? undefined : 'player not advancing';
  }

  /** Before the reply: playing already? Starts a paused player. */
  ready(): boolean {
    const why = this.fault();
    if (why === 'player paused') this.restart();
    return !why;
  }

  /** The reply starts now: only what is heard from here on counts. */
  begin() { this.peak = undefined; this.bad = 0; }

  /** During the reply, `ms` after it was sent. Returns the reason once the sound is to be given up on. */
  check(ms: number): string | undefined {
    const why = this.fault();
    if (!why) {
      this.bad = 0;
      return this.peak !== undefined && this.peak < HEARD && ms > this.silentMs ? 'the voice stream is silent' : undefined;
    }
    if (++this.bad >= TRIES) return why;
    if (why === 'player paused') this.restart();
    return undefined;
  }
}
