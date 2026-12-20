import { describe, expect, it } from 'vitest';
import { chunks, latestRun, replyUrl, toPcm16 } from './face';

describe('face', () => {
  it('picks the newest run since the request started', () => {
    const runs = [
      { pipeline_run_id: 'old', timestamp: '2026-12-19T23:00:00+00:00' },
      { pipeline_run_id: 'new', timestamp: '2026-12-20T01:00:05+00:00' },
      { pipeline_run_id: 'mid', timestamp: '2026-12-20T01:00:01+00:00' },
    ];
    expect(latestRun(runs, Date.parse('2026-12-20T01:00:00Z'))?.pipeline_run_id).toBe('new');
    expect(latestRun(runs, Date.parse('2026-12-20T02:00:00Z'))).toBeUndefined();
  });

  it('takes the reply URL from run start, else from tts-end', () => {
    expect(replyUrl([{ type: 'run-start', data: { tts_output: { url: '/api/tts_proxy/a.mp3' } } }])).toBe('/api/tts_proxy/a.mp3');
    expect(replyUrl([{ type: 'run-start', data: {} }, { type: 'tts-end', data: { tts_output: { url: '/b.mp3' } } }])).toBe('/b.mp3');
    expect(replyUrl([{ type: 'run-start' }])).toBeUndefined();
  });

  it('converts to clipped little-endian PCM16 and chunks it', () => {
    const pcm = toPcm16(new Float32Array([0, 1, -1, 2]));
    expect([...pcm]).toEqual([0, 0, 0xff, 0x7f, 0x01, 0x80, 0xff, 0x7f]);
    expect(chunks(pcm, 6).map((c) => c.length)).toEqual([6, 2]);
  });
});
