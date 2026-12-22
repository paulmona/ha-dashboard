import { message } from '$shared/ha.svelte';
import { buildTurn, remember, type TimedEvent, type TraceTurn, type UiMark } from './trace';
import type { PipelineRun } from './face';

const KEY = 'music-assist-trace';
/** How far a run's start may be from when the satellite started listening, to count as this request's run. */
const MATCH_MS = 10_000;

/**
 * Records one voice request at a time: the tablet's marks while it runs, then HA's pipeline events once it ends.
 * The last ten are kept on this tablet (localStorage), so a reload doesn't lose them.
 */
export class AssistTrace {
  turns = $state<TraceTurn[]>([]);
  private marks: UiMark[] = [];
  private agent?: string;

  constructor() {
    try { const t = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(t)) this.turns = t; } catch { /* first run */ }
  }

  get recording() { return this.marks.length > 0; }

  /** A new request: the satellite started listening. `ha` is its last_changed. */
  begin(ha?: number) {
    this.agent = undefined;
    this.marks = [{ name: 'listening', local: Date.now(), ha }];
  }

  /** `local` defaults to now; pass it for something seen earlier. */
  mark(name: string, ha?: number, local = Date.now()) {
    if (this.marks.length) this.marks.push({ name, local, ha });
  }

  setAgent(name: string | undefined) { if (name) this.agent = name; }

  /** The request is over on screen. Reads HA's run for it (needs an admin login), then keeps the merged turn. */
  async end() {
    if (!this.marks.length) return;
    const marks = this.marks;
    const agent = this.agent;
    this.marks = [];
    // HA writes run-end a moment after the satellite goes idle.
    await new Promise((r) => setTimeout(r, 1500));
    const heardAt = marks[0].ha ?? marks[0].local;
    let events: TimedEvent[] = [];
    let id = `tablet-${heardAt}`;
    let note: string | undefined;
    try {
      const run = await findRun(heardAt);
      if (run) {
        id = run.id;
        events = (await message<{ events: TimedEvent[] }>({ type: 'assist_pipeline/pipeline_debug/get', pipeline_id: run.pipeline, pipeline_run_id: run.id })).events;
      } else note = 'no HA pipeline run found for this request';
    } catch (e) {
      note = `HA pipeline debug unavailable (${e instanceof Error ? e.message : (e as { message?: string })?.message ?? e})`;
    }
    const turn = buildTurn(id, events, marks, agent);
    if (note) turn.flags.push(note);
    this.turns = remember(this.turns, turn);
    try { localStorage.setItem(KEY, JSON.stringify(this.turns)); } catch { /* full: keep in memory */ }
  }

  clear() { this.turns = []; localStorage.removeItem(KEY); }
}

/** The run, in any pipeline, that started closest to when the satellite started listening. */
async function findRun(heardAt: number): Promise<{ pipeline: string; id: string } | undefined> {
  const { pipelines } = await message<{ pipelines: { id: string }[] }>({ type: 'assist_pipeline/pipeline/list' });
  let best: { pipeline: string; id: string; gap: number } | undefined;
  for (const p of pipelines) {
    const { pipeline_runs } = await message<{ pipeline_runs: PipelineRun[] }>({ type: 'assist_pipeline/pipeline_debug/list', pipeline_id: p.id });
    for (const r of pipeline_runs) {
      const gap = Math.abs(Date.parse(r.timestamp) - heardAt);
      if (gap < MATCH_MS && (!best || gap < best.gap)) best = { pipeline: p.id, id: r.pipeline_run_id, gap };
    }
  }
  return best;
}
