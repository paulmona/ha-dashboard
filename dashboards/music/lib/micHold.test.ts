import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MicHold } from './micHold';

function setup(muted: boolean | undefined = false, flagged = false) {
  const calls: boolean[] = [];
  const s = { muted: muted as boolean | undefined, flagged, calls, fail: false };
  const mic = new MicHold({
    isMuted: () => s.muted,
    setMuted: async (m) => { if (s.fail) throw new Error('offline'); calls.push(m); s.muted = m; },
    flag: { get: () => s.flagged, set: (on) => { s.flagged = on; } },
  });
  return { s, mic };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('MicHold', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('mutes while held and unmutes on release', async () => {
    const { s, mic } = setup();
    mic.hold(1000); await settle();
    expect(s).toMatchObject({ calls: [true], flagged: true });
    mic.release(); await settle();
    expect(s).toMatchObject({ calls: [true, false], flagged: false });
  });

  it('leaves a mic muted by hand, or one that is unavailable, alone', async () => {
    for (const state of [true, undefined]) {
      const { s, mic } = setup();
      s.muted = state;
      mic.hold(1000); mic.release(); await settle();
      expect(s.calls).toEqual([]);
    }
  });

  it('unmutes by itself at the limit, which a second hold moves', async () => {
    const { s, mic } = setup();
    mic.hold(1000);
    await vi.advanceTimersByTimeAsync(900);
    mic.hold(1000);
    await vi.advanceTimersByTimeAsync(900);
    expect(s.calls).toEqual([true]);
    await vi.advanceTimersByTimeAsync(200);
    expect(s.calls).toEqual([true, false]);
  });

  it('recovers a mic left muted by an earlier page, and only then', async () => {
    const left = setup(true, true);
    left.mic.recover(); await settle();
    expect(left.s).toMatchObject({ calls: [false], flagged: false });
    const byHand = setup(true, false);
    byHand.mic.recover(); await settle();
    expect(byHand.s.calls).toEqual([]);
  });

  it('keeps the flag when the unmute fails, so the next page load tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { s, mic } = setup();
    mic.hold(1000); await settle();
    s.fail = true;
    mic.release(); await settle();
    expect(s.flagged).toBe(true);
  });
});
