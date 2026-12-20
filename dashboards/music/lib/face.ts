/** Pure helpers for the talking face: picking Sunday's reply out of HA's pipeline runs, and audio for Simli. */

export interface PipelineRun { pipeline_run_id: string; timestamp: string }
export interface PipelineEvent { type: string; data?: { tts_output?: { url?: string } } }

/** The newest run that started at or after `since` (ms), if any. */
export function latestRun(runs: PipelineRun[], since: number): PipelineRun | undefined {
  return runs
    .filter((r) => Date.parse(r.timestamp) >= since)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0];
}

/**
 * The reply's audio URL. A streaming pipeline names it at run start, before the reply exists; fetching it then
 * waits for the speech, which is what we want. Otherwise it comes with tts-end.
 */
export function replyUrl(events: PipelineEvent[]): string | undefined {
  for (const type of ['run-start', 'tts-end']) {
    const url = events.find((e) => e.type === type)?.data?.tts_output?.url;
    if (url) return url;
  }
  return undefined;
}

/** Float samples to Simli's format: PCM16 little-endian. */
export function toPcm16(samples: Float32Array): Uint8Array {
  const out = new DataView(new ArrayBuffer(samples.length * 2));
  for (let i = 0; i < samples.length; i++) out.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return new Uint8Array(out.buffer);
}

/** Splits audio into chunks of `bytes` (even), the last one shorter. */
export function chunks(data: Uint8Array, bytes: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < data.length; i += bytes) out.push(data.subarray(i, i + bytes));
  return out;
}
