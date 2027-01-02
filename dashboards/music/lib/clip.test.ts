import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadClip } from './clip';

const real = globalThis.fetch;
const serve = (body: BodyInit, type: string, status = 200) =>
  vi.stubGlobal('fetch', (u: string) => (u.startsWith('data:') ? real(u) : Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }))));
afterEach(() => vi.unstubAllGlobals());

describe('loadClip', () => {
  it('takes a video file', async () => {
    serve('abc', 'video/mp4');
    expect(await loadClip('./a.mp4')).toMatch(/^blob:/);
  });
  it('takes a text file with a data URL', async () => {
    serve(`data:video/mp4;base64,${btoa('abc')}\n`, 'text/plain; charset=utf-8');
    const blob = await (await real(await loadClip('./a.txt'))).blob();
    expect([blob.type, await blob.text()]).toEqual(['video/mp4', 'abc']);
  });
  it('rejects an error page', async () => {
    serve('nope', 'text/html', 404);
    await expect(loadClip('./a.mp4')).rejects.toThrow('HTTP 404');
  });
});
