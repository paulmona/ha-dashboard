import type { SimliClient } from 'simli-client';
import { callForResponse, call, entity, message } from '$shared/ha.svelte';
import { chunks, latestRun, replyUrl, toPcm16, type PipelineEvent, type PipelineRun } from './face';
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
/** How long the face may still be connecting once the satellite is replying, before the tablet's own voice does it (ms). */
const START_GRACE = 500;
/** How often its sound is checked while the face talks (ms), and how many bad checks in a row mean it isn't coming. */
const SOUND_CHECK = 250;
const SOUND_TRIES = 4;
const MIC_FLAG = 'music-face-mic-held';

/**
 * Sunday's talking face for one voice request. Simli's session starts while she listens or thinks; her reply audio
 * is fetched from HA and streamed to Simli, which plays it back in sync with the face. The tablet's own voice
 * output is muted meanwhile, so she isn't heard twice, and its microphone until the face is done, so she doesn't
 * hear herself.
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

  /** `faceId` is the Simli face picked on this tablet; undefined leaves it to the token action. */
  constructor(private cfg: FaceConfig, private hassUrl: () => string, private faceId: () => string | undefined = () => undefined) {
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

  /** The satellite started its own copy of the reply: from here until the face is done, it mustn't listen. */
  replying() {
    if (this.status !== 'starting' && this.status !== 'ready') return;
    this.mic.hold(HOLD_WAIT);
    if (this.status === 'starting') {
      const gen = this.gen;
      setTimeout(() => { if (gen === this.gen && this.status === 'starting') this.fail('not up in time, leaving it to the tablet\'s voice'); }, START_GRACE);
    }
  }

  /** Android can stop the page's sound (another app takes over the speaker) while the picture goes on. Starts it again; if that doesn't take, the tablet's own copy of the reply is unmuted. */
  private watchSound(gen: number) {
    let bad = 0;
    const timer = setInterval(() => {
      const a = this.sound;
      if (gen !== this.gen || this.status !== 'speaking' || !a) return clearInterval(timer);
      if (!a.paused && !a.muted && a.volume > 0) { bad = 0; return; }
      if (++bad === 1) this.log(`sound stopped (paused ${a.paused}, muted ${a.muted}, volume ${a.volume}), starting it again`, 'warning');
      if (bad < SOUND_TRIES) { void a.play().catch((e) => this.log(`can't play: ${e}`, 'warning')); return; }
      clearInterval(timer);
      this.log('no sound, the tablet\'s voice takes over', 'warning');
      this.mute(false);
    }, SOUND_CHECK);
  }

  /** Opens the session. `since` is when the request started (ms), to find its pipeline run. */
  async start(video: HTMLVideoElement, audio: HTMLAudioElement, since: number) {
    if (this.status !== 'off') return;
    const gen = ++this.gen;
    this.status = 'starting';
    this.log(`starting for a request since ${new Date(since).toISOString()}`);
    try {
      this.mute(true);
      await this.open(video, audio, this.faceId(), gen);
      if (gen !== this.gen) return;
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
    await client.start();
    if (gen !== this.gen) return;
    this.status = 'ready';
    this.log('session up');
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
    if (client) void client.stop().catch(() => {});
  }

  /** Stays 'failed' until the request ends, so it isn't retried in a loop; the orb shows instead. */
  /** The tablet has no console: steps go to HA's log as debug (enable with logger.set_level), failures as warnings. */
  private log(message: string, level: 'debug' | 'warning' = 'debug') {
    console.info('Face:', message);
    call('system_log', 'write', { message: `Face: ${message}`, level, logger: 'ha_dashboard.face' }).catch(() => {});
  }

  private fail(why: string) {
    this.log(why, 'warning');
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
    this.watchSound(gen);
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
    this.mic.release();
    this.status = 'done';
  }
}
