<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$shared/Icon.svelte';
  import type { QueueItem } from '../lib/music';

  let { load, current, onPlay, onClose }: {
    load: () => Promise<QueueItem[]>; current?: { id?: string; position?: number }; onPlay: (index: number) => void; onClose: () => void;
  } = $props();

  let items = $state<QueueItem[] | null>(null);
  let failed = $state(false);
  let list = $state<HTMLElement>();

  // The playing song: matched by its id, since with shuffle on the queue order isn't the play order.
  const playingIndex = $derived.by(() => {
    if (!items) return -1;
    const byId = current?.id ? items.findIndex((q) => q.id === current.id) : -1;
    return byId >= 0 ? byId : (current?.position ?? 0) - 1;
  });

  // Reloads when the song changes, and keeps the playing one in view.
  $effect(() => {
    void current?.id;
    load().then((q) => { items = q; failed = false; }).catch(() => (failed = true));
  });
  $effect(() => {
    if (playingIndex < 0 || !list) return;
    tick().then(() => list?.querySelector('.playing')?.scrollIntoView({ block: 'center' }));
  });
</script>

<section class="queue glass" aria-label="Songs in this playlist">
  <div class="head">
    <h2>Up next{#if items?.length} <span class="count">{items.length} songs</span>{/if}</h2>
    <button type="button" class="close" aria-label="Close the song list" onclick={onClose}><Icon name="close" size={30} /></button>
  </div>
  <div class="list" bind:this={list}>
    {#if failed}
      <p class="note">Couldn't read the song list from the speaker.</p>
    {:else if !items}
      <p class="note">Loading…</p>
    {:else if !items.length}
      <p class="note">Nothing queued on this speaker. Songs started from Spotify Connect don't show here.</p>
    {/if}
    {#each items ?? [] as q, i (i)}
      <button type="button" class="song" class:playing={i === playingIndex} onclick={() => onPlay(i)}
        aria-label={`Play ${q.title}${q.artist ? ` by ${q.artist}` : ''}`} aria-current={i === playingIndex}>
        <span class="num">{#if i === playingIndex}<Icon name="play" size={18} filled />{:else}{i + 1}{/if}</span>
        <span class="text"><span class="name">{q.title}</span>{#if q.artist}<span class="sub">{q.artist}</span>{/if}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  .queue { position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; gap: 10px; padding: 22px;
    background: rgba(16, 22, 31, 0.9); border-radius: 28px; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 0 6px 0 10px; }
  h2 { margin: 0; font-size: 30px; font-weight: 700; }
  .count { font-size: 19px; font-weight: 600; opacity: 0.65; margin-left: 10px; }
  .close { width: 56px; height: 56px; border: 0; border-radius: 50%; background: #e9edf2; color: #10161f; display: grid; place-items: center; cursor: pointer; }
  .list { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: 4px; padding: 0 4px 10px; }
  .note { font-size: 21px; opacity: 0.8; margin: 18px 6px; }
  .song { display: flex; align-items: center; gap: 16px; min-height: 68px; padding: 8px 14px; border: 0; border-radius: 16px;
    background: rgba(255, 255, 255, 0.04); cursor: pointer; text-align: left; min-width: 0; flex-shrink: 0; }
  .song.playing { background: rgba(30, 215, 96, 0.18); color: #1ed760; }
  .num { width: 40px; flex-shrink: 0; text-align: right; font-size: 18px; font-weight: 600; opacity: 0.6; display: flex; justify-content: flex-end; }
  .playing .num { opacity: 1; }
  .text { display: flex; flex-direction: column; min-width: 0; }
  .name { font-size: 21px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub { font-size: 17px; opacity: 0.75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #fff; }
</style>
