/**
 * Reload when a new build is published. With the CDN loader, HA serves a `build.json` naming the bundle to load;
 * when it names a different one than this page is running, reload. Checked every few minutes and whenever the
 * page becomes visible (a screen waking), so a wall tablet that never closes its page still picks up new builds.
 * Without a build.json (deployed straight to HA), it does nothing.
 */
export function reloadOnNewBuild(running: string, everyMs = 5 * 60_000) {
  async function check() {
    try {
      const r = await fetch('./build.json', { cache: 'no-store' });
      if (!r.ok) return;
      const { js } = (await r.json()) as { js?: string };
      if (js && js !== running) location.reload();
    } catch { /* offline or HA restarting: try next time */ }
  }
  setInterval(check, everyMs);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
}
