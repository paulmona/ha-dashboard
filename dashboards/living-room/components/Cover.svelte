<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  let { src, size, round = false, alt = '' }: { src?: string; size: number; round?: boolean; alt?: string } = $props();
  let failed = $state(false);
  $effect(() => { void src; failed = false; });
</script>

<span class="cover" class:round style:width={`${size}px`} style:height={`${size}px`}>
  {#if src && !failed}
    <img {src} {alt} loading="lazy" onerror={() => (failed = true)} />
  {:else}
    <Icon name="music" size={Math.round(size * 0.42)} />
  {/if}
</span>

<style>
  .cover { flex-shrink: 0; display: grid; place-items: center; overflow: hidden; border-radius: 12px;
    background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.6); }
  .round { border-radius: 50%; }
  img { width: 100%; height: 100%; object-fit: cover; display: block; }
</style>
