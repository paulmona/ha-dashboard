<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import { entity, num, service } from '$shared/ha.svelte';
  import type { TileConfig } from '../lib/types';

  let { tile }: { tile: TileConfig } = $props();

  const e = $derived(entity(tile.entity));
  const s = $derived(e?.state ?? 'unavailable');

  const view = $derived.by(() => {
    switch (tile.kind) {
      case 'cover': {
        const moving = s === 'opening' || s === 'closing';
        return { text: moving ? (s === 'opening' ? 'Opening…' : 'Closing…') : s === 'open' ? 'Open' : s === 'closed' ? 'Closed' : 'Unavailable',
          on: s !== 'closed', warn: s !== 'closed' && s !== 'unavailable', icon: tile.icon ?? 'garage',
          // Opening the garage needs a deliberate hold; closing is a tap.
          hold: s === 'closed', action: () => service('cover', s === 'closed' ? 'open_cover' : 'close_cover', tile.entity) };
      }
      case 'lock':
        return { text: s === 'locked' ? 'Locked' : s === 'unlocked' ? 'Unlocked' : s === 'jammed' ? 'Jammed' : 'Unavailable',
          on: s === 'unlocked', warn: s === 'jammed', icon: s === 'locked' ? 'lock' : 'unlock',
          hold: s === 'locked', action: () => service('lock', s === 'locked' ? 'unlock' : 'lock', tile.entity) };
      case 'reading': {
        const t = num(tile.entity), h = num(tile.secondary);
        return { text: `${t === null ? '–' : Math.round(t)}°${h === null ? '' : ` · ${Math.round(h)}%`}`, on: false, warn: false,
          icon: tile.icon ?? 'thermo', hold: false, action: null };
      }
      default:
        return { text: s === 'on' ? 'On' : s === 'off' ? 'Off' : 'Unavailable', on: s === 'on', warn: false,
          icon: tile.icon ?? 'power', hold: false, action: () => service('homeassistant', 'toggle', tile.entity) };
    }
  });

  const HOLD_MS = 900;
  let holding = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function down() {
    if (!view.action) return;
    if (!view.hold) { view.action(); return; }
    holding = true;
    timer = setTimeout(() => { holding = false; view.action?.(); }, HOLD_MS);
  }
  function up() { holding = false; clearTimeout(timer); }
</script>

{#if view.action}
  <button type="button" class="tile glass" class:on={view.on} class:warn={view.warn} class:holding
    style:--hold={`${HOLD_MS}ms`} aria-label={`${tile.name}, ${view.text}${view.hold ? ', press and hold to change' : ''}`}
    onpointerdown={down} onpointerup={up} onpointerleave={up} onpointercancel={up}>
    <span class="icon"><Icon name={view.icon} /></span>
    <span class="text"><span class="name">{tile.name}</span><span class="state">{view.text}</span>
      {#if view.hold}<span class="hint">Hold</span>{/if}</span>
    <span class="progress"></span>
  </button>
{:else}
  <div class="tile glass reading">
    <span class="text"><span class="name">{tile.name}</span><span class="state">{view.text}</span></span>
  </div>
{/if}

<style>
  .tile { position: relative; overflow: hidden; flex: 1 1 0; min-width: 0; height: 112px; display: flex; align-items: center;
    gap: 14px; padding: 0 18px; border-radius: 22px; text-align: left; cursor: pointer; touch-action: manipulation; transition: background 0.25s; }
  .tile.reading { flex: 0 0 176px; padding: 0 20px; cursor: default; }
  .tile.on { background: rgba(255, 255, 255, 0.22); }
  .tile.warn { background: rgba(242, 153, 74, 0.3); border-color: rgba(242, 153, 74, 0.75); }
  .icon { width: 56px; height: 56px; flex-shrink: 0; border-radius: 16px; display: grid; place-items: center; background: rgba(255, 255, 255, 0.12); }
  .on .icon { background: #ffe08a; color: #1a1a1a; }
  .warn .icon { background: #f2994a; color: #1a1a1a; }
  .text { display: flex; flex-direction: column; min-width: 0; }
  .name { font-size: 17px; font-weight: 600; opacity: 0.82; white-space: nowrap; }
  .state { font-size: 26px; font-weight: 700; letter-spacing: -0.3px; white-space: nowrap; }
  .reading .state { font-size: 24px; }
  .hint { position: absolute; top: 12px; right: 16px; font-size: 13px; font-weight: 600; opacity: 0.6; }
  .progress { position: absolute; left: 0; bottom: 0; height: 5px; width: 0; background: #ffe08a; }
  .holding .progress { width: 100%; transition: width var(--hold) linear; }
</style>
