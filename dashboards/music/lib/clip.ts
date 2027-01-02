/**
 * Fetches a recorded video ahead of time and returns a URL that plays it from memory, so it starts at once even if
 * the network is slow at that moment. A text file holding a `data:` URL works too, for places that only take text.
 */
export async function loadClip(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = res.headers.get('content-type')?.startsWith('text/');
  const blob = text ? await (await fetch((await res.text()).trim())).blob() : await res.blob();
  if (!blob.type.startsWith('video/')) throw new Error(`${url}: not a video (${blob.type})`);
  return URL.createObjectURL(blob);
}
