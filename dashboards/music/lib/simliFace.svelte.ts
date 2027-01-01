import type { SimliClient } from 'simli-client';
import { callForResponse, call, entity, message } from '$shared/ha.svelte';
import { chunks, latestRun, replyUrl, toPcm16, type PipelineEvent, type PipelineRun } from './face';
import { SoundWatch } from './faceSound';
import { MicHold } from './micHold';
import type { FaceConfig } from './types';

/** 16 kHz PCM16: 200 ms per chunk. */
const CHUNK = 6400;
const CHUNK_MS = 200;
/** Longest the mic stays muted waiting for the reply to start, and after it should have ended (ms). */
const HOLD_WAIT = 30_000;
const HOLD_TAIL = 6000;
/** Room echo and the last of the video call's buffer, after Simli says the face is silent (ms). */
const SETTLE = 400;
/** How often its sound is checked before and while the face talks (ms). */
const SOUND_CHECK = 250;
/** Longest a reply may run with nothing in Simli's voice stream (ms). Simli answers about a second behind. */
const SILENT_MS = 3000;
/** Longest the alarm warning waits for the sound: it has no other voice to fall back on, so it goes ahead anyway (ms). */
const SAY_WAIT = 3000;
const MIC_FLAG = 'music-face-mic-held';

/**
 * Sunday's talking face for one voice request. Simli's session starts while she listens or thinks; her reply audio
 * is fetched from HA and streamed to Simli, which plays it back in sync with the face. The tablet's own voice says
 * the reply unless Simli's sound is known to be playing before it starts: only then is the tablet muted, so she isn't
 * heard twice. Its microphone is muted until the face is done, so she doesn't hear herself.
 */
export class SimliFace {
  status = $state<'off' | 'starting' | 'ready' | 'speaking' | 'done' | 'failed'>('off');
  private client?: SimliClient;
  private gen = 0;
  private pipelineId?: string;
  private muted = false;
  private silent = true;
  private mic: MicHold;
  private sound?: HTMLAudioElement;
  private watch?: SoundWatch;
  private meter?: { node: AnalyserNode; source: MediaStreamAudioSourceNode; track: MediaStreamTrack };
  /** What happened to the sound this session, for the log. */
  private notes: string[] = [];
  private openedAt = 0;

  /**
   * `faceId` is the Simli face picked on this tablet; undefined leaves it to the token action. `tabletTalking`: is
   * the satellite still playing its own copy of the reply?
   */
  constructor(private cfg: FaceConfig, private hassUrl: () => string, private faceId: () => string | undefined = () => undefined,
    private tabletTalking: () => boolean = () => true) {
    const id = cfg.micMute;
    this.mic = new MicHold({
      isMuted: () => ({ on: true, off: false } as Record<string, boolean>)[(id && entity(id)?.state) || ''],
      setMuted: (on) => call('switch', on ? 'turn_on' : 'turn_off', {}, { entity_id: id! }),
      flag: {
        get: () => !!id && localStorage.getItem(MIC_FLAG) === '1',
        set: (on) => (on ? localStorage.setItem(MIC_FLAG, '1') : localStorage.removeItem(MIC_FLAG)),
      },
    });
  }

  /** The satellite started its own copy of the reply. Without the face's sound by now, that copy is the one to hear. */
  replying() {
    if (this.status === 'starting') this.fail('sound not up in time, leaving it to the tablet\'s voice');
    else if (this.status === 'ready') this.mic.hold(HOLD_WAIT);
  }

  /** Waits until Simli's sound is really playing. False if it isn't within `maxMs`, or the request is over. */
  private async soundUp(gen: number, maxMs = Infinity): Promise<boolean> {
    for (let waited = 0; gen === this.gen && waited <= maxMs; waited += SOUND_CHECK) {
      if (this.watch?.ready()) { this.note('playing'); return true; }
      await new Promise((r) => setTimeout(r, SOUND_CHECK));
    }
    return false;
  }

  /** Android can stop the page's sound while the picture goes on: then the face goes and the tablet says the reply. */
  private watchSound(gen: number, url: string, seconds: number) {
    const began = Date.now();
    this.watch?.begin();
    const timer = setInterval(() => {
      if (gen !== this.gen || this.status !== 'speaking') return clearInterval(timer);
      const why = this.watch?.check(Date.now() - began);
      if (!why) return;
      clearInterval(timer);
      this.fail(`sound lost (${why}), the tablet's voice takes over`);
      // A short reply can be over on the tablet, unheard, by the time this shows: say it again from the start.
      if (this.tabletTalking() || !this.cfg.mute) return;
      this.mic.hold(seconds * 1000 + HOLD_TAIL);
      call('media_player', 'play_media', { media_content_id: url, media_content_type: 'music' }, { entity_id: this.cfg.mute })
        .catch((e) => this.log(`can't repeat the reply: ${e}`, 'warning'));
    }, SOUND_CHECK);
  }

  private note(what: string) { this.notes.push(`${what} +${((Date.now() - this.openedAt) / 1000).toFixed(1)}s`); }

  /** Loudness of the voice stream itself, whether or not the tablet plays it. */
  private level(track: MediaStreamTrack | undefined): number | undefined {
    // Simli's client makes an audio context per session and has no getter for it; a second one isn't worth it.
    const ctx = (this.client as unknown as { audioContext?: AudioContext } | undefined)?.audioContext;
    if (!track || ctx?.state !== 'running') return undefined;
    try {
      if (this.meter?.track !== track) {
        this.meter?.source.disconnect();
        const source = ctx.createMediaStreamSource(new MediaStream([track]));
        const node = ctx.createAnalyser();
        source.connect(node);
        this.meter = { node, source, track };
      }
      const wave = new Float32Array(this.meter.node.fftSize);
      this.meter.node.getFloatTimeDomainData(wave);
      return wave.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    } catch { return undefined; }
  }

  private listen(audio: HTMLAudioElement) {
    const track = () => (audio.srcObject as MediaStream | null)?.getAudioTracks().find((t) => t.readyState === 'live');
    let was = false;
    this.watch = new SoundWatch(() => {
      const t = track();
      if (!!t !== was) { was = !!t; this.note(was ? 'voice connected' : 'voice gone'); }
      return { connected: !!t, paused: audio.paused, muted: audio.muted, volume: audio.volume, time: audio.currentTime, level: this.level(t) };
    }, () => void audio.play().catch((e) => this.note(`can't play (${e?.name ?? e})`)), SILENT_MS);
    audio.onpause = () => this.note('paused');
  }

  /** Opens the session. `since` is when the request started (ms), to find its pipeline run. */
  async start(video: HTMLVideoElement, audio: HTMLAudioElement, since: number) {
    if (this.status !== 'off') return;
    const gen = ++this.gen;
    this.status = 'starting';
    this.log(`starting for a request since ${new Date(since).toISOString()}`);
    try {
      await this.open(video, audio, this.faceId(), gen);
      if (!(await this.soundUp(gen)) || gen !== this.gen) return;
      this.status = 'ready';
      this.mute(true);
      const url = await this.findReply(since, gen);
      this.log(url ? `reply ${url.split('?')[0]}` : 'no reply found');
      if (gen !== this.gen) return;
      if (url) await this.speak(url, gen, true);
      else this.mic.release();
    } catch (e) {
      if (gen === this.gen) this.fail(e instanceof Error ? e.message : typeof e === 'object' ? JSON.stringify(e) : String(e));
    }
  }

  /** Not a voice request: `faceId` says the audio at `url` (the alarm warning, for example). The tablet's voice isn't involved, so nothing is muted. */
  async say(video: HTMLVideoElement, audio: HTMLAudioElement, faceId: string | undefined, url: Promise<string>) {
    if (this.status !== 'off') return;
    const gen = ++this.gen;
    this.status = 'starting';
    this.log('starting to say a message');
    try {
      const [u] = await Promise.all([url, this.open(video, audio, faceId, gen)]);
      if (gen !== this.gen) return;
      if (!(await this.soundUp(gen, SAY_WAIT)) && gen === this.gen) this.log(`message without sound: ${this.notes.join(', ')}`, 'warning');
      if (gen === this.gen) await this.speak(u, gen);
    } catch (e) {
      if (gen === this.gen) this.fail(e instanceof Error ? e.message : typeof e === 'object' ? JSON.stringify(e) : String(e));
    }
  }

  private async open(video: HTMLVideoElement, audio: HTMLAudioElement, faceId: string | undefined, gen: number) {
    const [{ SimliClient, LogLevel }, token] = await Promise.all([
      import('simli-client'),
      callForResponse<{ status: number; content: { session_token?: string } }>('rest_command', this.cfg.tokenAction.replace(/^rest_command\./, ''),
        faceId ? { face_id: faceId } : undefined),
    ]);
    if (gen !== this.gen) return;
    if (!token.content?.session_token) throw new Error(`Simli token: HTTP ${token.status}`);
    const client = new SimliClient(token.content.session_token, video, audio, null, LogLevel.ERROR);
    client.on('error', (e) => this.fail(`Simli: ${e}`));
    // Simli ended it (idle or length limit): finished, not restarted within this request.
    client.on('stop', () => { if (this.client === client) { this.teardown(); this.status = 'done'; } });
    client.on('speaking', () => { this.silent = false; });
    client.on('silent', () => { this.silent = true; });
    this.client = client;
    this.sound = audio;
    this.notes = [];
    this.openedAt = Date.now();
    this.listen(audio);
    await client.start();
    if (gen === this.gen) this.note('picture');
  }

  /** Ends the session and gives the tablet its voice back. */
  stop() {
    this.teardown();
    this.status = 'off';
  }

  /** In case a previous page died with the tablet muted. */
  restoreVoice() { this.muted = true; this.mute(false); this.mic.recover(); this.log('loaded', 'warning'); }

  private teardown() {
    this.gen++;
    const client = this.client;
    this.client = undefined;
    this.mute(false);
    this.mic.release();
    this.meter?.source.disconnect();
    this.meter = this.watch = undefined;
    if (this.sound) {
      // The session's ended stream would stay on the player, still holding the tablet's speaker, until the next one.
      this.sound.onpause = null;
      this.sound.srcObject = null;
      this.sound = undefined;
    }
    if (client) {
      void client.stop().catch(() => {});
      // Left open by the client, one more per reply.
      void (client as unknown as { audioContext?: AudioContext }).audioContext?.close().catch(() => {});
    }
  }

  /** Stays 'failed' until the request ends, so it isn't retried in a loop; the orb shows instead. */
  /** The tablet has no console: steps go to HA's log as debug (enable with logger.set_level), failures as warnings. */
  private log(message: string, level: 'debug' | 'warning' = 'debug') {
    console.info('Face:', message);
    call('system_log', 'write', { message: `Face: ${message}`, level, logger: 'ha_dashboard.face' }).catch(() => {});
  }

  private soundLog() {
    const peak = this.watch?.peak;
    return [...this.notes, `peak ${peak === undefined ? 'not measured' : peak.toFixed(2)}`].join(', ');
  }

  private fail(why: string) {
    this.log(`${why}${this.notes.length ? ` [${this.soundLog()}]` : ''}`, 'warning');
    this.teardown();
    this.status = 'failed';
  }

  private mute(on: boolean) {
    if (!this.cfg.mute || this.muted === on) return;
    this.muted = on;
    call('media_player', 'volume_mute', { is_volume_muted: on }, { entity_id: this.cfg.mute }).catch((e) => console.error('Face mute:', e));
  }

  private async findReply(since: number, gen: number): Promise<string | undefined> {
    if (this.cfg.replySensor) {
      // Ava's "Last Reply" sensor: set when HA names this run's reply audio, at or just after the run starts.
      for (let tries = 0; tries < 900 && gen === this.gen; tries++) {
        const e = entity(this.cfg.replySensor);
        if (e?.state && e.state !== 'unknown' && e.state !== 'unavailable' && Date.parse(e.last_changed) >= since - 2000) return e.state;
        await new Promise((r) => setTimeout(r, 200));
      }
      return undefined;
    }
    this.pipelineId ??= await this.resolvePipeline();
    // HA keeps the run's events for debugging; the reply URL appears there at run start (streaming) or at tts-end.
    for (let tries = 0; tries < 600 && gen === this.gen; tries++) {
      const { pipeline_runs } = await message<{ pipeline_runs: PipelineRun[] }>({ type: 'assist_pipeline/pipeline_debug/list', pipeline_id: this.pipelineId });
      const run = latestRun(pipeline_runs, since - 2000);
      if (run) {
        const { events } = await message<{ events: PipelineEvent[] }>({ type: 'assist_pipeline/pipeline_debug/get', pipeline_id: this.pipelineId, pipeline_run_id: run.pipeline_run_id });
        const url = replyUrl(events);
        if (url) return url;
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    return undefined;
  }

  private async resolvePipeline(): Promise<string> {
    const { pipelines, preferred_pipeline } = await message<{ pipelines: { id: string; name: string }[]; preferred_pipeline: string }>({ type: 'assist_pipeline/pipeline/list' });
    const p = this.cfg.pipeline ? pipelines.find((x) => x.name === this.cfg.pipeline) : undefined;
    if (this.cfg.pipeline && !p) throw new Error(`No assist pipeline named ${this.cfg.pipeline}`);
    return p?.id ?? preferred_pipeline;
  }

  private async speak(url: string, gen: number, holdMic = false) {
    // Same origin as HA: an absolute URL from HA may name its internal http address, which an https page can't fetch.
    const { pathname, search } = new URL(url, location.origin);
    const res = await fetch(new URL(pathname + search, this.hassUrl() || location.origin));
    if (!res.ok) throw new Error(`Reply audio: HTTP ${res.status}`);
    // Decoding in a 16 kHz context resamples to Simli's rate.
    const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await res.arrayBuffer());
    if (gen !== this.gen || !this.client) return;
    const parts = chunks(toPcm16(decoded.getChannelData(0)), CHUNK);
    this.status = 'speaking';
    if (holdMic) this.mic.hold(decoded.duration * 1000 + HOLD_TAIL + 3000);
    if (holdMic) this.watchSound(gen, url, decoded.duration);
    else this.watch?.begin();
    this.log(`speaking ${decoded.duration.toFixed(1)} s`);
    // Paced at real time with a small lead, so Simli's buffer never runs dry or floods.
    const lead = 3;
    for (let i = 0; i < parts.length; i++) {
      if (gen !== this.gen || !this.client) return;
      this.client.sendAudioData(parts[i]);
      if (i >= lead) await new Promise((r) => setTimeout(r, CHUNK_MS));
    }
    await new Promise((r) => setTimeout(r, lead * CHUNK_MS + 800));
    // The face runs behind what was sent: wait until Simli says it has stopped talking.
    for (let waited = 0; !this.silent && waited < HOLD_TAIL && gen === this.gen; waited += 100) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, SETTLE));
    if (gen !== this.gen) return;
    this.log(`done [${this.soundLog()}]`);
    this.mic.release();
    this.status = 'done';
  }
}
