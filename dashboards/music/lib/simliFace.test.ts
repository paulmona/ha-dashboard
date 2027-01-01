import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as [string, string, any][], reply: '', clients: [] as any[] }));

vi.mock('$shared/ha.svelte', () => ({
  call: (d: string, s: string, data: any) => { h.calls.push([d, s, data]); return Promise.resolve(); },
  callForResponse: () => Promise.resolve({ status: 200, content: { session_token: 't' } }),
  entity: (id: string) => (id === 'sensor.reply' && h.reply ? { state: h.reply, last_changed: new Date().toISOString() } : undefined),
  message: () => Promise.reject(new Error('unused')),
}));
vi.mock('simli-client', () => ({
  LogLevel: { ERROR: 0 },
  SimliClient: class {
    sent = 0;
    constructor() { h.clients.push(this); }
    on() {}
    start() { return Promise.resolve(); }
    stop() { return Promise.resolve(); }
    sendAudioData() { this.sent++; }
  },
}));

import { SimliFace } from './simliFace.svelte';

const AVA = 'media_player.ava';
const cfg = { agent: 'Sunday', tokenAction: 'rest_command.simli_token', mute: AVA, replySensor: 'sensor.reply' } as any;
const mutes = () => h.calls.filter((c) => c[1] === 'volume_mute').map((c) => c[2].is_volume_muted);
const logs = () => h.calls.filter((c) => c[1] === 'write').map((c) => c[2].message as string);

/** An <audio> whose clock runs on fake time while it has a stream and isn't paused. */
class Player {
  srcObject: any = null; paused = true; muted = false; volume = 1; onpause: any = null;
  private base = 0; private from = Date.now();
  get currentTime() { return this.srcObject && !this.paused ? this.base + (Date.now() - this.from) / 1000 : this.base; }
  connect() { this.srcObject = { getAudioTracks: () => [{ readyState: 'live' }] }; this.paused = false; this.from = Date.now(); }
  stall() { this.base = this.currentTime; this.paused = true; this.onpause?.(); }
  play() { this.paused = false; this.from = Date.now(); return this.srcObject ? Promise.resolve() : new Promise(() => {}); }
}

let player: Player;
let talking: boolean;
let face: SimliFace;
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('location', { origin: 'https://ha' });
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }));
  vi.stubGlobal('OfflineAudioContext', class { decodeAudioData() { return Promise.resolve({ duration: 4, getChannelData: () => new Float32Array(64000) }); } });
  h.calls.length = 0; h.clients.length = 0; h.reply = '';
  player = new Player();
  talking = true;
  face = new SimliFace(cfg, () => 'https://ha', () => undefined, () => talking);
  void face.start({} as any, player as any, Date.now());
});
afterEach(() => { face.stop(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('SimliFace', () => {
  it('mutes the tablet only once the sound plays, and unmutes it after the reply', async () => {
    await go(1000);
    expect(face.status).toBe('starting');
    expect(mutes()).toEqual([]);
    player.connect();
    await go(600);
    expect(face.status).toBe('ready');
    expect(mutes()).toEqual([true]);
    face.replying();
    h.reply = 'https://ha/api/tts_proxy/a.mp3';
    await go(8000);
    expect(face.status).toBe('done');
    expect(h.clients[0].sent).toBe(20);
    face.stop();
    expect(mutes()).toEqual([true, false]);
    expect(player.srcObject).toBeNull();
  });

  it('leaves the reply to the tablet, never muted, when only the picture came', async () => {
    await go(2000);
    face.replying();
    expect(face.status).toBe('failed');
    expect(mutes()).toEqual([]);
    await go(5000);
    expect(mutes()).toEqual([]);
    expect(logs().some((l) => l.includes('sound not up in time') && l.includes('picture'))).toBe(true);
  });

  it('drops the face and unmutes the tablet when the sound stops for good mid-reply', async () => {
    player.connect();
    await go(600);
    face.replying();
    h.reply = 'https://ha/api/tts_proxy/a.mp3';
    await go(1000);
    expect(face.status).toBe('speaking');
    player.stall();
    player.srcObject = null;
    await go(1000);
    expect(face.status).toBe('failed');
    expect(mutes()).toEqual([true, false]);
    expect(h.calls.some((c) => c[1] === 'play_media')).toBe(false);
  });

  it('has the tablet say a short reply again if its own copy is already over', async () => {
    player.connect();
    await go(600);
    face.replying();
    h.reply = 'https://ha/api/tts_proxy/a.mp3';
    await go(1000);
    talking = false;
    player.srcObject = null;
    await go(1000);
    expect(h.calls.filter((c) => c[1] === 'play_media').map((c) => c[2].media_content_id)).toEqual(['https://ha/api/tts_proxy/a.mp3']);
  });

  it('carries on when a paused player starts again', async () => {
    player.connect();
    await go(600);
    face.replying();
    h.reply = 'https://ha/api/tts_proxy/a.mp3';
    await go(1000);
    player.stall();
    await go(1000);
    expect(face.status).toBe('speaking');
    expect(mutes()).toEqual([true]);
  });
});
