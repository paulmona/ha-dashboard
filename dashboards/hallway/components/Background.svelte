<script lang="ts">
  import { onMount } from 'svelte';
  import type { Scene } from '../lib/scene';
  import { backgroundUrl, fallbackGradient } from '../lib/backgrounds';

  let { scene }: { scene: Scene } = $props();

  // Two stacked layers so a scene change crossfades instead of flashing.
  let layers = $state<{ key: string; url: string; gradient: string; ok: boolean }[]>([]);
  $effect(() => {
    const key = scene.key;
    if (layers[layers.length - 1]?.key === key) return;
    const next = { key, url: backgroundUrl(key), gradient: fallbackGradient[key], ok: false };
    const img = new Image();
    img.onload = () => { next.ok = true; layers = [...layers.slice(-1), next]; };
    img.onerror = () => { layers = [...layers.slice(-1), next]; };
    img.src = next.url;
  });

  let canvas: HTMLCanvasElement;
  let flash = $state(false);

  onMount(() => {
    const ctx = canvas.getContext('2d')!;
    type P = { x: number; y: number; v: number; len: number; r: number; drift: number };
    let parts: P[] = [];
    let w = 0, h = 0, last = 0, raf = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const spawn = (snow: boolean): P => ({
      x: Math.random() * (w + 200) - 100, y: Math.random() * -h,
      v: snow ? 40 + Math.random() * 50 : 700 + Math.random() * 500,
      len: 14 + Math.random() * 18, r: 1.5 + Math.random() * 2.5, drift: Math.random() * Math.PI * 2,
    });

    // ~30 fps is plenty for weather and keeps a low-end tablet cool.
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (t - last < 33) return;
      const dt = Math.min((t - last) / 1000, 0.1);
      last = t;
      const snow = scene.snow > 0;
      const target = Math.round((snow ? scene.snow * 160 : scene.rain * 320));
      while (parts.length < target) parts.push(spawn(snow));
      if (parts.length > target) parts.length = target;

      ctx.clearRect(0, 0, w, h);
      if (!parts.length) return;
      const slant = scene.wind * 0.6; // rain leans with the wind
      ctx.strokeStyle = 'rgba(210,225,240,0.5)';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const p of parts) {
        if (snow) {
          p.drift += dt;
          p.y += p.v * dt;
          p.x += (Math.sin(p.drift) * 20 + scene.wind * 90) * dt;
          ctx.moveTo(p.x + p.r, p.y);
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        } else {
          p.y += p.v * dt;
          p.x += p.v * slant * dt;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.len * slant, p.y - p.len);
        }
        if (p.y > h + 40 || p.x > w + 120) Object.assign(p, spawn(snow), { y: -20 });
      }
      snow ? ctx.fill() : ctx.stroke();
    };

    let flashTimer: ReturnType<typeof setTimeout>;
    const scheduleFlash = () => {
      flashTimer = setTimeout(() => {
        if (scene.lightning) { flash = true; setTimeout(() => (flash = false), 140); }
        scheduleFlash();
      }, 7000 + Math.random() * 14000);
    };

    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(frame);
    scheduleFlash();
    return () => { cancelAnimationFrame(raf); clearTimeout(flashTimer); window.removeEventListener('resize', resize); };
  });
</script>

<div class="bg" aria-hidden="true">
  {#each layers as layer (layer.key)}
    <div
      class="photo"
      class:wind={scene.key === 'wind'}
      style:background-image={layer.ok ? `url("${layer.url}")` : layer.gradient}
    ></div>
  {/each}
  <div class="shade" class:night={scene.night}></div>
  {#if scene.heat}<div class="heat"></div>{/if}
  <canvas bind:this={canvas}></canvas>
  {#if scene.frost > 0}<div class="frost" style:opacity={scene.frost}></div>{/if}
  <div class="flash" class:on={flash}></div>
</div>

<style>
  .bg, .photo, .shade, canvas, .frost, .heat, .flash { position: absolute; inset: 0; }
  .bg { overflow: hidden; }
  .photo { background-size: cover; background-position: center; animation: fadein 2.5s ease both; }
  .photo.wind { animation: fadein 2.5s ease both, sway 7s ease-in-out infinite alternate; transform-origin: bottom center; }
  canvas { width: 100%; height: 100%; }
  /* Keeps white text readable on any photo: darker top-left and bottom. */
  .shade {
    background:
      radial-gradient(ellipse at 20% 25%, rgba(4, 10, 20, 0.55), transparent 60%),
      linear-gradient(180deg, rgba(4, 10, 20, 0.15) 0%, rgba(4, 10, 20, 0) 45%, rgba(4, 10, 20, 0.6) 100%);
  }
  .shade.night { background-color: rgba(2, 6, 16, 0.35); }
  .frost {
    background: radial-gradient(ellipse at center, transparent 55%, rgba(220, 238, 255, 0.35) 85%, rgba(240, 248, 255, 0.6) 100%);
    box-shadow: inset 0 0 120px rgba(230, 244, 255, 0.45);
    transition: opacity 3s ease;
  }
  .heat { background: linear-gradient(0deg, rgba(255, 170, 80, 0.18), transparent 50%); animation: shimmer 4s ease-in-out infinite alternate; }
  .flash { background: rgba(235, 240, 255, 0.75); opacity: 0; transition: opacity 0.12s ease; }
  .flash.on { opacity: 1; }
  @keyframes fadein { from { opacity: 0; } to { opacity: 1; } }
  @keyframes sway { from { transform: scale(1.04) skewX(-0.6deg); } to { transform: scale(1.04) skewX(0.6deg); } }
  @keyframes shimmer { from { opacity: 0.5; filter: blur(0); } to { opacity: 1; filter: blur(1px); } }
</style>
