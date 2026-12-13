<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '$shared/Icon.svelte';
  import Cover from './Cover.svelte';
  import type { SearchResults } from '../lib/media';
  import type { MediaItem } from '../lib/types';

  let { run, onPick, onClose }: {
    run: (q: string) => Promise<SearchResults>; onPick: (item: MediaItem) => void; onClose: () => void;
  } = $props();

  let input: HTMLInputElement;
  let query = $state('');
  let results = $state<SearchResults | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;

  onMount(() => input.focus());

  // Searches 400 ms after typing stops; a slower earlier reply never overwrites a newer one.
  function changed() {
    clearTimeout(timer);
    const q = query.trim();
    if (q.length < 2) { results = null; return; }
    timer = setTimeout(async () => {
      const mine = ++seq;
      busy = true; failed = false;
      try { const r = await run(q); if (mine === seq) results = r; }
      catch { if (mine === seq) failed = true; }
      finally { if (mine === seq) busy = false; }
    }, 400);
  }

  const sections = $derived(results ? ([
    ['Artists', results.artists.slice(0, 6), true],
    ['Songs', results.tracks.slice(0, 6), false],
    ['Albums', results.albums.slice(0, 6), false],
    ['Playlists', results.playlists.slice(0, 6), false],
  ] as const).filter(([, items]) => items.length) : []);
</script>

<section class="search glass" aria-label="Search Spotify">
  <div class="bar">
    <Icon name="search" size={30} />
    <input bind:this={input} bind:value={query} oninput={changed} type="search" placeholder="Artist, song, album or playlist"
      autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" />
    <button type="button" class="close" aria-label="Close search" onclick={onClose}><Icon name="close" size={30} /></button>
  </div>

  <div class="results">
    {#if failed}
      <p class="note">Search isn't working right now. Check Music Assistant is running.</p>
    {:else if busy && !results}
      <p class="note">Searching…</p>
    {:else if results && !sections.length}
      <p class="note">Nothing found for "{query.trim()}".</p>
    {:else if !results}
      <p class="note">Type at least two letters. Tap a result to play it.</p>
    {/if}

    {#each sections as [heading, items, round] (heading)}
      <div class="label section">{heading}</div>
      <div class="grid" class:artists={round}>
        {#each items as item (item.uri)}
          <button type="button" class="item" onclick={() => onPick(item)} aria-label={`Play ${item.name}${item.subtitle ? ` by ${item.subtitle}` : ''}`}>
            <Cover src={item.image} size={round ? 120 : 64} {round} alt="" />
            <span class="text"><span class="name">{item.name}</span>{#if item.subtitle && !round}<span class="sub">{item.subtitle}</span>{/if}</span>
          </button>
        {/each}
      </div>
    {/each}
  </div>
</section>

<style>
  .search { position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; gap: 14px; padding: 22px;
    background: rgba(16, 22, 31, 0.9); border-radius: 28px; }
  .bar { display: flex; align-items: center; gap: 14px; height: 76px; padding: 0 12px 0 22px; border-radius: 22px; background: #fff; color: #10161f; }
  input { flex: 1 1 auto; height: 100%; border: 0; outline: 0; background: none; font: inherit; font-size: 26px; font-weight: 600; color: inherit; }
  input::-webkit-search-cancel-button { display: none; }
  .close { width: 56px; height: 56px; border: 0; border-radius: 50%; background: #e9edf2; color: #10161f; display: grid; place-items: center; cursor: pointer; }
  .results { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; padding: 0 4px 10px; }
  .note { font-size: 21px; opacity: 0.8; margin: 18px 6px; }
  .section { margin: 18px 6px 10px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .grid.artists { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .item { display: flex; align-items: center; gap: 14px; padding: 8px; border: 0; border-radius: 16px; background: rgba(255, 255, 255, 0.06);
    cursor: pointer; text-align: left; min-width: 0; }
  .artists .item { flex-direction: column; text-align: center; background: none; }
  .text { display: flex; flex-direction: column; min-width: 0; }
  .name { font-size: 19px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .artists .name { font-size: 17px; max-width: 120px; }
  .sub { font-size: 16px; opacity: 0.75; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
