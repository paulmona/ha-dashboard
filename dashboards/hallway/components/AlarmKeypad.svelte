<script lang="ts">
  import { call } from '$shared/ha.svelte';
  import type { HassEntity } from 'home-assistant-js-websocket';

  let { panel }: { panel: HassEntity } = $props();

  let code = $state('');
  let busy = $state(false);
  let wrong = $state(false);
  let now = $state(Date.now());

  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(t);
  });

  const triggered = $derived(panel.state === 'triggered');
  // Alarmo gives the entry delay in seconds; it runs from when the panel went pending.
  const remaining = $derived.by(() => {
    const delay = Number(panel.attributes.delay);
    if (triggered || !Number.isFinite(delay) || delay <= 0) return null;
    return Math.max(0, Math.ceil(delay - (now - Date.parse(panel.last_changed)) / 1000));
  });

  function press(d: string) {
    wrong = false;
    if (code.length < 10) code += d;
  }

  async function disarm() {
    if (!code || busy) return;
    busy = true;
    try {
      await call('alarm_control_panel', 'alarm_disarm', { code }, { entity_id: panel.entity_id });
      // A wrong code may be refused without an error: the panel just stays armed.
      setTimeout(() => { if (busy) { wrong = true; code = ''; busy = false; } }, 2500);
    } catch {
      wrong = true; code = ''; busy = false;
    }
  }

  $effect(() => {
    if (panel.state === 'disarmed') busy = false;
  });
</script>

<div class="overlay" class:triggered>
  <div class="panel glass">
    <div class="head">
      <span class="title">{triggered ? 'Alarm' : 'Enter code to disarm'}</span>
      {#if remaining !== null}<span class="count">{remaining}</span>{/if}
    </div>
    <div class="dots" class:wrong aria-live="polite">
      {#if wrong}Wrong code{:else}{'●'.repeat(code.length) || ' '}{/if}
    </div>
    <div class="keys">
      {#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
        <button onclick={() => press(d)}>{d}</button>
      {/each}
      <button class="aux" onclick={() => { code = ''; wrong = false; }}>Clear</button>
      <button onclick={() => press('0')}>0</button>
      <button class="go" disabled={!code || busy} onclick={disarm}>{busy ? '…' : 'Disarm'}</button>
    </div>
  </div>
</div>

<style>
  .overlay { position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
    background: rgba(10, 18, 28, 0.72); backdrop-filter: blur(6px); }
  .overlay.triggered { background: rgba(120, 16, 16, 0.78); animation: pulse 1.2s ease-in-out infinite alternate; }
  @keyframes pulse { to { background: rgba(170, 24, 24, 0.85); } }
  .panel { width: 520px; padding: 28px 32px 32px; border-radius: 28px; display: flex; flex-direction: column; gap: 18px; }
  .head { display: flex; align-items: baseline; justify-content: space-between; }
  .title { font-size: 30px; font-weight: 700; }
  .count { font-size: 48px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .dots { height: 44px; font-size: 32px; letter-spacing: 10px; text-align: center; }
  .dots.wrong { color: #ffb4a0; letter-spacing: 0; font-weight: 700; }
  .keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  button { height: 84px; border: 0; border-radius: 20px; font-family: inherit; font-size: 36px; font-weight: 600; color: #fff; background: rgba(255, 255, 255, 0.16); }
  button:active { background: rgba(255, 255, 255, 0.32); }
  .aux { font-size: 22px; }
  .go { font-size: 24px; background: #2f8f5b; }
  .go:disabled { opacity: 0.45; }
</style>
