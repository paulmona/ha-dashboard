<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import Cover from './Cover.svelte';
  import type { MediaItem, Preset } from '../lib/types';

  let { collapsed, presets, playlists, playingUri, loadingPlaylists, hiddenCount = 0, onToggle, onSearch, onPreset, onPlaylist,
    onArrange, onHide, onRestore, faceOn = false, onFace, faceName, onFaceNext, onTrace }: {
    collapsed: boolean; presets: Preset[]; playlists: MediaItem[]; playingUri?: string; loadingPlaylists: boolean; hiddenCount?: number;
    onToggle: () => void; onSearch?: () => void; onPreset: (p: Preset) => void; onPlaylist: (p: MediaItem) => void;
    onArrange?: (uris: string[]) => void; onHide?: (uri: string) => void; onRestore?: () => void;
    faceOn?: boolean; onFace?: () => void;
    /** The face picked on this tablet, when there are several; tapping cycles to the next. */
    faceName?: string; onFaceNext?: () => void;
    /** Opens the voice request timing panel. */
    onTrace?: () => void;
  } = $props();

  // Long press a playlist to arrange: drag to reorder, tap the minus to hide. Done (or folding the sidebar) ends it.
  let editing = $state(false);
  $effect(() => { if (collapsed) editing = false; });

  let press: { timer: ReturnType<typeof setTimeout>; x: number; y: number } | undefined;
  let suppressClick = false;
  function pressStart(e: PointerEvent) {
    if (editing || collapsed || !onArrange) return;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { editing = true; suppressClick = true; press = undefined; }, 550) };
  }
  function pressMove(e: PointerEvent) {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) pressEnd();
  }
  function pressEnd() { if (press) clearTimeout(press.timer); press = undefined; }
  function choose(pl: MediaItem) {
    if (suppressClick) { suppressClick = false; return; }
    if (!editing) onPlaylist(pl);
  }

  // Dragging reorders a local copy live; it's saved when the finger lifts.
  let list: HTMLUListElement | undefined = $state();
  let dragOrder = $state<MediaItem[]>();
  let dragging = $state<string>();
  const shown = $derived(dragOrder ?? playlists);
  function dragStart(e: PointerEvent, uri: string) {
    if (!editing) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragOrder = [...playlists];
    dragging = uri;
  }
  function dragMove(e: PointerEvent) {
    if (!dragging || !dragOrder || !list) return;
    const rows = [...list.querySelectorAll<HTMLElement>('li[data-uri]')];
    const over = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom; });
    const to = over ? dragOrder.findIndex((p) => p.uri === over.dataset.uri) : -1;
    const from = dragOrder.findIndex((p) => p.uri === dragging);
    if (to < 0 || to === from) return;
    const next = [...dragOrder];
    next.splice(to, 0, ...next.splice(from, 1));
    dragOrder = next;
    // Near the top or bottom edge, scroll so you can drag past what's visible.
    const b = list.getBoundingClientRect();
    if (e.clientY < b.top + 40) list.scrollTop -= 12; else if (e.clientY > b.bottom - 40) list.scrollTop += 12;
  }
  function dragEnd() {
    if (dragging && dragOrder) onArrange?.(dragOrder.map((p) => p.uri));
    dragging = undefined;
    dragOrder = undefined;
  }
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

  {#if !collapsed}
    <div class="label section listhead">
      <span>Playlists</span>
      {#if editing}
        <span class="edit-actions">
          {#if onFace}<button type="button" class="chip" aria-pressed={faceOn} onclick={onFace}>Face {faceOn ? 'on' : 'off'}</button>{/if}
          {#if onFace && faceOn && faceName}<button type="button" class="chip" onclick={onFaceNext}>{faceName}</button>{/if}
          {#if onTrace}<button type="button" class="chip" onclick={onTrace}>Timing</button>{/if}
          {#if hiddenCount}<button type="button" class="chip" onclick={onRestore}>Unhide {hiddenCount}</button>{/if}
          <button type="button" class="chip done" onclick={() => (editing = false)}>Done</button>
        </span>
      {/if}
    </div>
  {/if}
  <ul class="playlists" class:editing bind:this={list}>
    {#each shown as pl (pl.uri)}
      <li data-uri={pl.uri} class:dragging={pl.uri === dragging}>
        <button type="button" class="playlist" class:playing={pl.uri === playingUri} onclick={() => choose(pl)}
          onpointerdown={(e) => { pressStart(e); dragStart(e, pl.uri); }} onpointermove={(e) => { pressMove(e); dragMove(e); }}
          onpointerup={() => { pressEnd(); dragEnd(); }} onpointercancel={() => { pressEnd(); dragEnd(); }}
          oncontextmenu={(e) => e.preventDefault()}
          aria-label={editing ? `Drag to move ${pl.name}` : `Play ${pl.name}`}>
          <Cover src={pl.image} size={collapsed ? 64 : 56} alt="" />
          {#if !collapsed}<span class="plname">{pl.name}</span>{/if}
          {#if editing}<span class="grip" aria-hidden="true"></span>{/if}
        </button>
        {#if editing}
          <button type="button" class="hide" aria-label={`Hide ${pl.name}`} onclick={() => onHide?.(pl.uri)}>
            <span aria-hidden="true"></span>
          </button>
        {/if}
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
  .playlists li { position: relative; }
  .listhead { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; min-height: 40px; }
  .edit-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .chip { border: 0; border-radius: 999px; padding: 8px 14px; white-space: nowrap; font-size: 16px; font-weight: 700; cursor: pointer;
    background: rgba(255, 255, 255, 0.14); color: #fff; text-transform: none; letter-spacing: 0; }
  .chip.done { background: #fff; color: #10161f; }
  .editing .playlist { touch-action: none; user-select: none; -webkit-user-select: none; animation: wiggle 0.3s ease-in-out infinite alternate; }
  .editing li:nth-child(even) .playlist { animation-delay: -0.15s; }
  .dragging .playlist { animation: none; background: rgba(255, 255, 255, 0.22); transform: scale(1.03); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4); }
  .grip { margin-left: auto; width: 22px; height: 14px; flex-shrink: 0; opacity: 0.6;
    background: linear-gradient(#fff, #fff) top / 100% 2px no-repeat, linear-gradient(#fff, #fff) center / 100% 2px no-repeat,
      linear-gradient(#fff, #fff) bottom / 100% 2px no-repeat; }
  .hide { position: absolute; top: -2px; left: -2px; width: 30px; height: 30px; border-radius: 50%; border: 2px solid #10161f;
    background: #ff4d5e; display: grid; place-items: center; cursor: pointer; padding: 0; }
  .hide span { width: 13px; height: 3px; border-radius: 2px; background: #fff; }
  @keyframes wiggle { from { transform: rotate(-0.6deg); } to { transform: rotate(0.6deg); } }
  .empty { font-size: 17px; opacity: 0.7; padding: 8px 6px; }
</style>
