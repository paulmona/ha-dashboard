<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import Cover from './Cover.svelte';

  let { art, title, artist, album, playing, progress, roomsLabel, shuffle, onShuffle, onQueue, onRooms, onPlayPause, onNext, onPrev }: {
    art?: string; title?: string; artist?: string; album?: string; playing: boolean; progress: number | null;
    roomsLabel: string; shuffle: boolean; onShuffle: () => void; onQueue?: () => void; onRooms: () => void; onPlayPause: () => void; onNext: () => void; onPrev: () => void;
  } = $props();

  const idle = $derived(!title);
</script>

<section class="now">
  <Cover src={art} size={400} alt={album ? `${album} cover` : ''} />
  <div class="info">
    <div class="chips">
      <button type="button" class="rooms" onclick={onRooms} aria-label={`Playing in ${roomsLabel}. Change speakers`}>
        <Icon name="speaker" size={24} /><span>{roomsLabel}</span><Icon name="chevron-right" size={20} />
      </button>
      {#if onQueue && !idle}
        <button type="button" class="rooms songs" onclick={onQueue} aria-label="Songs in this playlist"><Icon name="queue" size={24} /><span>Songs</span></button>
      {/if}
    </div>
    {#if idle}
      <h1 class="title">Nothing playing</h1>
      <p class="hint">Pick a mood or a playlist on the left.</p>
    {:else}
      <h1 class="title">{title}</h1>
      {#if artist}<p class="artist">{artist}</p>{/if}
      {#if album}<p class="album">{album}</p>{/if}
    {/if}
    {#if progress !== null}<div class="progress" aria-hidden="true"><span style:width={`${progress * 100}%`}></span></div>{/if}
    <div class="transport">
      <button type="button" class="skip" aria-label="Previous song" onclick={onPrev} disabled={idle}><Icon name="prev" size={38} filled /></button>
      <button type="button" class="main" aria-label={playing ? 'Pause' : 'Play'} onclick={onPlayPause} disabled={idle}>
        <Icon name={playing ? 'pause' : 'play'} size={46} filled />
      </button>
      <button type="button" class="skip" aria-label="Next song" onclick={onNext} disabled={idle}><Icon name="next" size={38} filled /></button>
      <button type="button" class="shuffle" class:on={shuffle} aria-label="Shuffle" aria-pressed={shuffle} onclick={onShuffle} disabled={idle}>
        <Icon name="shuffle" size={30} />
      </button>
    </div>
  </div>
</section>

<style>
  .now { display: flex; align-items: center; gap: 44px; flex: 1 1 auto; min-height: 0; }
  .now :global(.cover) { border-radius: 24px; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45); }
  .info { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 10px; text-shadow: 0 2px 20px rgba(0, 0, 0, 0.35); }
  .chips { display: flex; gap: 10px; margin-bottom: 8px; }
  .rooms { min-width: 0; display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 16px;
    border-radius: 26px; border: 1px solid var(--glass-line); background: var(--glass); font-size: 19px; font-weight: 600; cursor: pointer; }
  .rooms span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .songs { flex-shrink: 0; }
  .title { margin: 0; font-size: 46px; line-height: 1.1; font-weight: 700; letter-spacing: -0.8px;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .artist { margin: 0; font-size: 28px; font-weight: 600; opacity: 0.92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hint { margin: 0; font-size: 26px; line-height: 1.35; font-weight: 500; opacity: 0.85; max-width: 440px; }
  .album { margin: 0; font-size: 20px; opacity: 0.7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .progress { height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.2); margin-top: 14px; overflow: hidden; }
  .progress span { display: block; height: 100%; background: #fff; transition: width 1s linear; }
  .transport { display: flex; align-items: center; gap: 22px; margin-top: 20px; }
  .transport button { flex-shrink: 0; border: 0; display: grid; place-items: center; cursor: pointer; }
  .transport button:disabled { opacity: 0.35; }
  .skip { width: 84px; height: 84px; border-radius: 50%; background: rgba(255, 255, 255, 0.12); }
  .shuffle { width: 64px; height: 64px; border-radius: 50%; background: transparent; opacity: 0.6; position: relative; }
  .shuffle.on { opacity: 1; color: #1ed760; }
  .shuffle.on::after { content: ''; position: absolute; bottom: 6px; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
  .main { width: 112px; height: 112px; border-radius: 50%; background: #fff; color: #10161f; }
</style>
