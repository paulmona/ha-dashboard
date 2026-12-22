import { describe, expect, it } from 'vitest';
import { buildTurn, fmt, remember } from './trace';

const at = (ms: number) => new Date(Date.parse('2026-12-21T12:00:00Z') + ms).toISOString();
const events = [
  { type: 'run-start', timestamp: at(0) },
  { type: 'stt-start', timestamp: at(50) },
  { type: 'stt-vad-start', timestamp: at(400) },
  { type: 'stt-vad-end', timestamp: at(3000) },
  { type: 'stt-end', timestamp: at(3300) },
  { type: 'intent-start', timestamp: at(3310) },
  { type: 'intent-end', timestamp: at(5200) },
  { type: 'tts-start', timestamp: at(5210) },
  { type: 'run-end', timestamp: at(5900) },
];
const base = Date.parse(at(0));

describe('trace', () => {
  it('turns stages into spans from run start', () => {
    const t = buildTurn('r1', events, []);
    expect(t.spans).toEqual([{ name: 'stt', from: 50, to: 3300 }, { name: 'intent', from: 3310, to: 5200 }, { name: 'tts', from: 5210, to: undefined }]);
    expect(t.points.map((p) => p.name)).toEqual(['speech start', 'speech end', 'run end']);
    expect(t.total).toBe(5900);
    expect(t.flags).toEqual([]);
  });

  it('puts tablet marks on HA time using the least delayed pinned mark', () => {
    // The tablet clock runs 10 s ahead; the listening mark arrived 120 ms late, processing 40 ms late.
    const skew = 10_000;
    const t = buildTurn('r1', events, [
      { name: 'listening', local: base + 20 + skew + 120, ha: base + 20 },
      { name: 'thinking', local: base + 3100 + skew + 40, ha: base + 3100 },
      { name: 'audio start', local: base + 5600 + skew + 40 },
    ]);
    const p = Object.fromEntries(t.points.filter((x) => x.src === 'tablet').map((x) => [x.name, x.at]));
    expect(p).toEqual({ listening: 20, thinking: 3100, 'audio start': 5600 });
    expect(t.total).toBe(5900);
  });

  it('flags thinking shown before HA heard the end of speech', () => {
    const t = buildTurn('r1', events, [{ name: 'thinking', local: base + 1800, ha: base + 1800 }]);
    expect(t.flags).toEqual(['thinking shown 1200 ms before HA heard the end of speech']);
  });

  it('falls back to stt-end, and reports errors', () => {
    const ev = [events[0], events[1], { type: 'stt-end', timestamp: at(900) }, { type: 'error', timestamp: at(950), data: { code: 'stt-no-text-recognized' } }];
    const t = buildTurn('r2', ev, [{ name: 'thinking', local: base + 700, ha: base + 700 }]);
    expect(t.flags).toEqual(['thinking shown 200 ms before HA heard the end of speech', 'error: stt-no-text-recognized']);
  });

  it('works from tablet marks alone when HA has no run', () => {
    const t = buildTurn('x', [], [{ name: 'listening', local: 5000 }, { name: 'idle', local: 7500 }]);
    expect(t.points.map((p) => p.at)).toEqual([0, 2500]);
    expect(t.total).toBe(2500);
  });

  it('keeps the newest turns, replacing a rebuilt one', () => {
    const mk = (id: string) => buildTurn(id, [], [{ name: 'idle', local: 1 }]);
    let list = [mk('a'), mk('b')];
    list = remember(list, mk('b'));
    expect(list.map((t) => t.id)).toEqual(['b', 'a']);
    expect(remember(list, mk('c'), 2).map((t) => t.id)).toEqual(['c', 'b']);
  });

  it('formats durations', () => {
    expect(fmt(850)).toBe('850 ms');
    expect(fmt(2440)).toBe('2.4 s');
  });
});
