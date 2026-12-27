/**
 * Keeps the tablet's microphone muted while the face talks. The satellite plays the reply on its own (muted) and
 * reopens its mic when that copy ends, which is seconds before the face finishes, so it would hear the face.
 */
export interface MicHoldDeps {
  /** Is the microphone muted now? undefined when the switch isn't available. */
  isMuted: () => boolean | undefined;
  setMuted: (muted: boolean) => Promise<unknown>;
  /** Survives a page reload, so a mic we muted never stays muted. */
  flag: { get: () => boolean; set: (on: boolean) => void };
}

export class MicHold {
  private held = false;
  private timer?: ReturnType<typeof setTimeout>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private deps: MicHoldDeps) {}

  /** Mutes, for `maxMs` at most. Leaves a mic someone muted by hand alone. Again while held: only moves the limit. */
  hold(maxMs: number) {
    if (!this.held) {
      if (this.deps.isMuted() !== false) return;
      this.held = true;
      this.deps.flag.set(true);
      this.send(true);
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.release(), maxMs);
  }

  release() {
    if (!this.held) return;
    this.held = false;
    clearTimeout(this.timer);
    this.send(false);
  }

  /** On page load: a previous page may have died while holding. */
  recover() {
    if (!this.held && this.deps.flag.get()) this.send(false);
  }

  /** In order, and the flag clears only once the unmute went through. */
  private send(muted: boolean) {
    this.queue = this.queue.then(() => this.deps.setMuted(muted)).then(
      () => { if (!muted && !this.held) this.deps.flag.set(false); },
      (e) => console.error('Mic hold:', e),
    );
  }
}
