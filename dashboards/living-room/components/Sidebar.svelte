<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import Cover from './Cover.svelte';
  import type { MediaItem, Preset } from '../lib/types';

  let { collapsed, presets, playlists, playingUri, loadingPlaylists, onToggle, onSearch, onPreset, onPlaylist }: {
    collapsed: boolean; presets: Preset[]; playlists: MediaItem[]; playingUri?: string; loadingPlaylists: boolean;
    onToggle: () => void; onSearch?: () => void; onPreset: (p: Preset) => void; onPlaylist: (p: MediaItem) => void;
  } = $props();
</script>

<nav class="sidebar glass" class:collapsed aria-label="Music library">
  <div class="head">
    {#if !collapsed}<span class="title">Music</span>{/if}
    <button type="button" class="toggle" aria-label={collapsed ? 'Show the library' : 'Hide the library'} onclick={onToggle}>
      <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} size={28} />
    </button>
  </div>

  {#if onSearch}
    <button type="button" class="search" onclick={onSearch} aria-label="Search Spotify">
      <Icon name="search" size={28} />{#if !collapsed}<span>Search Spotify</span>{/if}
    </button>
  {/if}

  {#if presets.length}
    {#if !collapsed}<div class="label section">Moods</div>{/if}
    <div class="presets">
      {#each presets as p (p.name)}
        <button type="button" class="preset {p.icon}" onclick={() => onPreset(p)} aria-label={`${p.name}: ${p.caption}`}>
          <span class="picon"><Icon name={p.icon} size={30} /></span>
          {#if !collapsed}<span class="ptext"><span class="pname">{p.name}</span><span class="pcap">{p.caption}</span></span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if !collapsed}<div class="label section">Playlists</div>{/if}
  <ul class="playlists">
    {#each playlists as pl (pl.uri)}
      <li>
        <button type="button" class="playlist" class:playing={pl.uri === playingUri} onclick={() => onPlaylist(pl)} aria-label={`Play ${pl.name}`}>
          <Cover src={pl.image} size={collapsed ? 64 : 56} alt="" />
          {#if !collapsed}<span class="plname">{pl.name}</span>{/if}
        </button>
      </li>
    {:else}
      {#if !collapsed}<li class="empty">{loadingPlaylists ? 'Loading playlists…' : 'No playlists yet'}</li>{/if}
    {/each}
  </ul>
</nav>

<style>
  .sidebar { width: 348px; flex-shrink: 0; display: flex; flex-direction: column; gap: 14px; padding: 18px 16px; border-radius: 28px;
    transition: width 0.25s ease; overflow: hidden; }
  .collapsed { width: 100px; padding: 18px 12px; align-items: center; }
  .head, .search, .presets, .section { flex-shrink: 0; }
  .search { display: flex; align-items: center; gap: 14px; height: 64px; padding: 0 18px; border-radius: 18px; border: 0; cursor: pointer;
    background: #fff; color: #10161f; font-size: 21px; font-weight: 700; width: 100%; }
  .collapsed .search { width: 72px; justify-content: center; padding: 0; }
  .head { display: flex; align-items: center; justify-content: space-between; min-height: 52px; width: 100%; }
  .collapsed .head { justify-content: center; }
  .title { font-size: 26px; font-weight: 700; padding-left: 6px; }
  .toggle { width: 52px; height: 52px; border: 0; border-radius: 16px; background: rgba(255, 255, 255, 0.1); display: grid; place-items: center; cursor: pointer; }
  .section { padding: 6px 6px 0; }
  .presets { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: 100%; }
  .collapsed .presets { grid-template-columns: 1fr; justify-items: center; }
  .preset { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; min-height: 120px; border-radius: 20px;
    border: 0; cursor: pointer; text-align: left; color: #fff; }
  .collapsed .preset { min-height: 0; width: 72px; height: 72px; padding: 0; align-items: center; justify-content: center; }
  .preset.dinner { background: linear-gradient(140deg, #7a4b2a, #c98b4a); }
  .preset.party { background: linear-gradient(140deg, #6a2fb0, #e0457b); }
  .picon { display: grid; place-items: center; }
  .ptext { display: flex; flex-direction: column; }
  .pname { font-size: 22px; font-weight: 700; }
  .pcap { font-size: 16px; opacity: 0.9; }
  .playlists { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; overflow-y: auto; flex: 1 1 auto;
    min-height: 0; width: 100%; scrollbar-width: none; }
  .playlist { display: flex; align-items: center; gap: 14px; width: 100%; padding: 6px; border: 0; border-radius: 14px; background: none;
    cursor: pointer; text-align: left; }
  .collapsed .playlist { justify-content: center; }
  .playlist.playing { background: rgba(255, 255, 255, 0.16); }
  .plname { font-size: 19px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .empty { font-size: 17px; opacity: 0.7; padding: 8px 6px; }
</style>
