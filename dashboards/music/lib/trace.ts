/**
 * Per-request timing for the voice assistant: HA's pipeline stages merged with what this tablet showed, all in
 * milliseconds from the pipeline run's start. Answers "where did the time go" and "did the screen say thinking
 * before HA had stopped listening".
 */

/** A pipeline debug event as HA keeps it: `timestamp` is HA's clock. */
export interface TimedEvent { type: string; timestamp: string; data?: Record<string, unknown> }

/**
 * Something this tablet saw. `local` is the tablet's clock when it saw it. `ha` is HA's own time for it when known
 * (the satellite entity's last_changed), which is exact and also pins the tablet's clock to HA's.
 */
export interface UiMark { name: string; local: number; ha?: number }

export interface Span { name: string; from: number; to?: number }
export interface Point { name: string; at: number; src: 'ha' | 'tablet' }

export interface TraceTurn {
  id: string;
  /** Run start, HA clock, epoch ms. */
  started: number;
  agent?: string;
  /** Pipeline stages, from their -start to -end event. */
  spans: Span[];
  points: Point[];
  /** From run start to the last thing seen. */
  total: number;
  flags: string[];
}

const STAGES = ['wake_word', 'stt', 'intent', 'tts'] as const;
const POINTS: Record<string, string> = { 'stt-vad-start': 'speech start', 'stt-vad-end': 'speech end', 'run-end': 'run end', error: 'error' };

/**
 * Merges one run's events with the tablet's marks for it. The tablet's clock offset comes from the marks that
 * carry HA's own time: the smallest (local - ha) is the one with the least delivery delay.
 */
export function buildTurn(id: string, events: TimedEvent[], marks: UiMark[], agent?: string): TraceTurn {
  const ts = (e: TimedEvent) => Date.parse(e.timestamp);
  const runStart = events.find((e) => e.type === 'run-start');
  const pinned = marks.filter((m) => m.ha !== undefined);
  const offset = pinned.length ? Math.min(...pinned.map((m) => m.local - m.ha!)) : 0;
  const haTime = (m: UiMark) => m.ha ?? m.local - offset;
  const t0 = runStart ? ts(runStart) : Math.min(...marks.map(haTime));

  const spans: Span[] = [];
  for (const s of STAGES) {
    const start = events.find((e) => e.type === `${s}-start`);
    if (!start) continue;
    const end = events.find((e) => e.type === `${s}-end`);
    spans.push({ name: s, from: ts(start) - t0, to: end ? ts(end) - t0 : undefined });
  }
  const points: Point[] = [
    ...events.filter((e) => POINTS[e.type]).map((e) => ({ name: POINTS[e.type], at: ts(e) - t0, src: 'ha' as const })),
    ...marks.map((m) => ({ name: m.name, at: haTime(m) - t0, src: 'tablet' as const })),
  ].sort((a, b) => a.at - b.at);

  const flags: string[] = [];
  const vadEnd = events.find((e) => e.type === 'stt-vad-end') ?? events.find((e) => e.type === 'stt-end');
  const thinking = points.find((p) => p.src === 'tablet' && p.name === 'thinking');
  if (vadEnd && thinking && thinking.at < ts(vadEnd) - t0)
    flags.push(`thinking shown ${Math.round(ts(vadEnd) - t0 - thinking.at)} ms before HA heard the end of speech`);
  const err = events.find((e) => e.type === 'error');
  if (err) flags.push(`error: ${String(err.data?.code ?? err.data?.message ?? 'unknown')}`);

  const ends = [...spans.map((s) => s.to ?? s.from), ...points.map((p) => p.at)];
  return { id, started: t0, agent, spans, points, total: Math.max(0, ...ends), flags };
}

/** Newest first, at most `keep`. */
export function remember(turns: TraceTurn[], turn: TraceTurn, keep = 10): TraceTurn[] {
  return [turn, ...turns.filter((t) => t.id !== turn.id)].slice(0, keep);
}

/** ms as "850 ms" or "2.4 s". */
export function fmt(ms: number): string {
  return Math.abs(ms) < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}
