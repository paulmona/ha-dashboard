<script lang="ts">
  import { fade } from 'svelte/transition';

  let { state, name }: { state: string; name: string } = $props();

  const label = $derived(state === 'listening' ? 'Listening…' : state === 'processing' ? 'Thinking…' : name);
</script>

<!-- Purely visual: taps pass through, so the music controls keep working while the assistant talks. -->
<div class="overlay {state}" transition:fade={{ duration: 250 }} aria-live="polite">
  <div class="orb">
    <span class="ring"></span><span class="ring two"></span>
    {#if state === 'responding'}
      <div class="bars" aria-hidden="true">{#each [0, 1, 2, 3, 4] as i (i)}<i style:animation-delay={`${i * 0.12}s`}></i>{/each}</div>
    {:else}
      <span class="core"></span>
    {/if}
  </div>
  <div class="caption">{label}</div>
</div>

<style>
  .overlay { position: absolute; inset: 0; z-index: 9; pointer-events: none; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 34px; background: radial-gradient(circle at 50% 45%, rgba(10, 14, 24, 0.55), rgba(6, 8, 14, 0.82) 70%); backdrop-filter: blur(6px); }
  .orb { position: relative; width: 200px; height: 200px; display: grid; place-items: center; }
  .core { width: 120px; height: 120px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #c6b3ff, #7a5cff 55%, #3b2a9c);
    box-shadow: 0 0 60px rgba(140, 110, 255, 0.6); animation: breathe 1.6s ease-in-out infinite; }
  .ring { position: absolute; inset: 40px; border-radius: 50%; border: 3px solid rgba(170, 150, 255, 0.7); animation: ripple 1.8s ease-out infinite; }
  .ring.two { animation-delay: 0.9s; }
  .processing .core { animation: spin 1.2s linear infinite; background: conic-gradient(from 0deg, #7a5cff, #ff6fb1, #7a5cff); }
  .processing .ring { animation-duration: 2.6s; }
  .bars { display: flex; gap: 10px; align-items: center; height: 120px; }
  .bars i { width: 16px; height: 40px; border-radius: 8px; background: linear-gradient(#c6b3ff, #ff6fb1); animation: talk 0.7s ease-in-out infinite alternate; }
  .caption { font-size: 40px; font-weight: 600; letter-spacing: -0.5px; text-shadow: 0 2px 20px rgba(0, 0, 0, 0.4); }
  @keyframes breathe { 50% { transform: scale(1.08); } }
  @keyframes ripple { from { transform: scale(1); opacity: 0.8; } to { transform: scale(1.9); opacity: 0; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes talk { to { height: 110px; } }
  @media (prefers-reduced-motion: reduce) { .core, .ring, .bars i { animation: none; } }
</style>
