import { describe, expect, it, vi } from 'vitest';
import { SoundWatch, type SoundReading } from './faceSound';

function setup(over: Partial<SoundReading> = {}) {
  const r: SoundReading = { connected: true, paused: false, muted: false, volume: 1, time: 0, level: 0.2, ...over };
  const restart = vi.fn();
  return { r, restart, w: new SoundWatch(() => r, restart, 3000) };
}

describe('SoundWatch', () => {
  it('is ready only once the clock moves', () => {
    const { r, w } = setup();
    expect(w.ready()).toBe(false);
    r.time = 0.25;
    expect(w.ready()).toBe(true);
  });

  it('is not fooled by a player that says it plays with no voice stream', () => {
    const { w } = setup({ connected: false });
    for (let i = 0; i < 5; i++) expect(w.ready()).toBe(false);
  });

  it('restarts a paused player, and waits for it to play', () => {
    const { r, w, restart } = setup({ paused: true });
    expect(w.ready()).toBe(false);
    expect(restart).toHaveBeenCalledOnce();
    r.paused = false;
    expect(w.ready()).toBe(false);
    r.time = 0.2;
    expect(w.ready()).toBe(true);
  });

  it('gives up on the third bad check, not on a passing one', () => {
    const { r, w } = setup();
    w.ready();
    w.begin();
    const play = () => { r.time += 0.25; };
    expect(w.check(250)).toBeUndefined();
    expect(w.check(500)).toBeUndefined();
    play();
    expect(w.check(750)).toBeUndefined();
    expect(w.check(1000)).toBeUndefined();
    expect(w.check(1250)).toBeUndefined();
    expect(w.check(1500)).toBe('player not advancing');
  });

  it('gives up on a silent stream, but not on pauses in speech or a level it cannot measure', () => {
    const run = (level: (ms: number) => number | undefined) => {
      const { r, w } = setup();
      w.begin();
      for (let ms = 250; ms <= 6000; ms += 250) {
        r.time += 0.25;
        r.level = level(ms);
        const why = w.check(ms);
        if (why) return [ms, why];
      }
      return undefined;
    };
    expect(run(() => 0)).toEqual([3250, 'the voice stream is silent']);
    expect(run((ms) => (ms === 1500 ? 0.3 : 0))).toBeUndefined();
    expect(run(() => undefined)).toBeUndefined();
  });
});
