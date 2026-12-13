<script lang="ts">
  import Icon from '$shared/Icon.svelte';

  // value and max are 0..1 speaker volume; the slider's full travel is max.
  let { value, max, onChange }: { value: number | null; max: number; onChange: (v: number) => void } = $props();

  let dragging = $state<number | null>(null);
  let last = 0;
  let pending: ReturnType<typeof setTimeout> | undefined;

  const shown = $derived(dragging ?? value ?? 0);

  // Sends at most every 300 ms while dragging so Sonos isn't flooded, and always sends the final value.
  function input(e: Event) {
    const v = (Number((e.target as HTMLInputElement).value) / 100) * max;
    dragging = v;
    clearTimeout(pending);
    const wait = Math.max(0, 300 - (Date.now() - last));
    pending = setTimeout(() => { last = Date.now(); onChange(v); }, wait);
  }
  function release() {
    clearTimeout(pending);
    if (dragging !== null) onChange(dragging);
    setTimeout(() => (dragging = null), 1500); // hold the thumb until HA reports the new level
  }
  function step(d: number) { onChange(Math.min(max, Math.max(0, (value ?? 0) + d))); }
</script>

<div class="volume glass" class:disabled={value === null}>
  <button type="button" class="end" aria-label="Quieter" onclick={() => step(-0.03)} disabled={value === null}><Icon name="volume-low" size={34} /></button>
  <input type="range" min="0" max="100" step="1" aria-label="Volume" disabled={value === null}
    value={Math.round((shown / max) * 100)} style:--fill={`${(shown / max) * 100}%`}
    oninput={input} onchange={release} />
  <button type="button" class="end" aria-label="Louder" onclick={() => step(0.03)} disabled={value === null}><Icon name="volume-high" size={34} /></button>
  <span class="level">{value === null ? '–' : Math.round(shown * 100)}</span>
</div>

<style>
  .volume { display: flex; align-items: center; gap: 14px; height: 96px; padding: 0 22px; border-radius: 28px; }
  .disabled { opacity: 0.5; }
  .end { width: 64px; height: 64px; flex-shrink: 0; border: 0; border-radius: 50%; background: rgba(255, 255, 255, 0.1); display: grid; place-items: center; cursor: pointer; }
  .level { width: 52px; text-align: right; font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
  input { flex: 1 1 auto; height: 64px; margin: 0; background: transparent; appearance: none; -webkit-appearance: none; touch-action: none; }
  input::-webkit-slider-runnable-track { height: 16px; border-radius: 8px;
    background: linear-gradient(to right, #fff var(--fill), rgba(255, 255, 255, 0.22) var(--fill)); }
  input::-webkit-slider-thumb { -webkit-appearance: none; width: 44px; height: 44px; margin-top: -14px; border-radius: 50%; background: #fff;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35); }
  input::-moz-range-track { height: 16px; border-radius: 8px; background: rgba(255, 255, 255, 0.22); }
  input::-moz-range-progress { height: 16px; border-radius: 8px; background: #fff; }
  input::-moz-range-thumb { width: 44px; height: 44px; border: 0; border-radius: 50%; background: #fff; }
</style>
