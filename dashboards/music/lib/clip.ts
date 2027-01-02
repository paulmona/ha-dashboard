/**
 * Fetches a recorded video ahead of time and returns a URL that plays it from memory, so it starts at once even if
 * the network is slow at that moment. A text file holding a `data:` URL works too, for places that only take text.
 */
export async function loadClip(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const blob = res.headers.get('content-type')?.startsWith('text/') ? fromDataUrl(await res.text()) : await res.blob();
  if (!blob.type.startsWith('video/')) throw new Error(`${url}: not a video (${blob.type})`);
  return URL.createObjectURL(blob);
}

/** Decoded by hand: browsers limit how long a data: URL they will fetch. */
function fromDataUrl(text: string): Blob {
  const [head, data] = text.trim().split(',', 2);
  const type = /^data:([^;]+);base64$/.exec(head)?.[1] ?? '';
  return new Blob([Uint8Array.from(atob(data ?? ''), (c) => c.charCodeAt(0))], { type });
}
