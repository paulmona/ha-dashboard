<script lang="ts">
  import { onMount } from 'svelte';
  import { entity, ha } from '$shared/ha.svelte';

  let { id, height }: { id: string; height: number } = $props();
  let tick = $state(0);
  onMount(() => { const t = setInterval(() => tick++, 120_000); return () => clearInterval(t); });

  const pic = $derived(entity(id)?.attributes.entity_picture as string | undefined);
  const src = $derived(!pic ? '' : pic.startsWith('data:') ? pic : `${ha.hassUrl}${pic}&t=${tick}`);
</script>

<figure class="radar glass" style:height={`${height}px`}>
  {#if src}<img {src} alt="Weather radar" />{/if}
  <figcaption>Radar</figcaption>
</figure>

<style>
  .radar { position: relative; margin: 0; width: 456px; overflow: hidden; border-radius: 22px; transition: height 0.4s ease; }
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
  figcaption { position: absolute; left: 14px; bottom: 12px; padding: 4px 10px; border-radius: 10px; background: rgba(4, 10, 20, 0.55); font-size: 16px; font-weight: 600; }
</style>
