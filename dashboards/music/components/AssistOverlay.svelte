<script lang="ts">
  import { fade } from 'svelte/transition';

  // levels: the tablet's sound in five bands, 0 to 1, from HA Kiosk. With them the bars follow the voice.
  let { state, name, known = false, color, levels }: { state: string; name: string; known?: boolean; color?: string; levels?: number[] } = $props();
  const live = $derived(!!levels?.some((v) => v >= 0.02));

  const label = $derived(state === 'listening' ? (known ? `${name} is listening…` : 'Listening…') : state === 'processing' ? (known ? `${name} is thinking…` : 'Thinking…') : name);
</script>

<!-- Purely visual: taps pass through, so the music controls keep working while the assistant talks. -->
<div class="overlay {state}" style:--accent={color} style:--accent2={color ? `color-mix(in srgb, ${color}, #b4f0ff 45%)` : undefined} transition:fade={{ duration: 250 }} aria-live="polite">
  <div class="orb">
    <span class="ring"></span><span class="ring two"></span>
    {#if state === 'responding'}
      <div class="bars" class:live aria-hidden="true">{#each [0, 1, 2, 3, 4] as i (i)}<i style:animation-delay={`${i * 0.12}s`} style:height={live ? `${24 + 96 * (levels?.[i] ?? 0)}px` : undefined}></i>{/each}</div>
    {:else}
      <span class="core"></span>
    {/if}
  </div>
  <div class="caption">{label}</div>
</div>

<style>
  .overlay { position: absolute; inset: 0; z-index: 9; pointer-events: none; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 34px; background: radial-gradient(circle at 50% 45%, rgba(10, 14, 24, 0.55), rgba(6, 8, 14, 0.82) 70%); backdrop-filter: blur(6px); }
  .overlay { --a: var(--accent, #7a5cff); --a2: var(--accent2, #ff6fb1); }
  .orb { position: relative; width: 200px; height: 200px; display: grid; place-items: center; }
  .core { width: 120px; height: 120px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--a), white 60%), var(--a) 55%, color-mix(in srgb, var(--a), black 45%));
    box-shadow: 0 0 60px color-mix(in srgb, var(--a) 60%, transparent); animation: breathe 1.6s ease-in-out infinite; }
  .ring { position: absolute; inset: 40px; border-radius: 50%; border: 3px solid color-mix(in srgb, var(--a), white 30%); animation: ripple 1.8s ease-out infinite; }
  .ring.two { animation-delay: 0.9s; }
  .processing .core { animation: spin 1.2s linear infinite; background: conic-gradient(from 0deg, var(--a), var(--a2), var(--a)); }
  .processing .ring { animation-duration: 2.6s; }
  .bars { display: flex; gap: 10px; align-items: center; height: 120px; }
  .bars i { width: 16px; height: 40px; border-radius: 8px; background: linear-gradient(color-mix(in srgb, var(--a), white 55%), var(--a2)); animation: talk 0.7s ease-in-out infinite alternate; }
  .bars.live i { animation: none; transition: height 90ms linear; }
  .caption { font-size: 40px; font-weight: 600; letter-spacing: -0.5px; text-shadow: 0 2px 20px rgba(0, 0, 0, 0.4); }
  @keyframes breathe { 50% { transform: scale(1.08); } }
  @keyframes ripple { from { transform: scale(1); opacity: 0.8; } to { transform: scale(1.9); opacity: 0; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes talk { to { height: 110px; } }
  @media (prefers-reduced-motion: reduce) { .core, .ring, .bars i { animation: none; } }
</style>
