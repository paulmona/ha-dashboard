<script lang="ts">
  // Always mounted, so Simli keeps its video and audio elements; shown only while the face is up.
  // `clip` is a recorded video to show in place of Simli's, with its own sound.
  let { show, caption, color, clip, onClipEnd, clipVideo = $bindable(), video = $bindable(), audio = $bindable() }: {
    show: boolean; caption: string; color?: string; clip?: boolean; onClipEnd?: () => void; clipVideo?: HTMLVideoElement; video?: HTMLVideoElement; audio?: HTMLAudioElement;
  } = $props();
  // Without a poster, Android shows a big play button until the picture arrives.
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
</script>

<div class="stage" class:show style:--accent={color} aria-hidden={!show} aria-live="polite">
  <div class="frame"><video bind:this={video} class:hide={clip} poster={BLANK} autoplay playsinline muted></video>
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={clipVideo} onended={onClipEnd} class:hide={!clip} poster={BLANK} preload="auto" playsinline></video></div>
  <div class="caption">{caption}</div>
  <audio bind:this={audio} autoplay></audio>
</div>

<style>
  .stage { position: absolute; inset: 0; z-index: 10; pointer-events: none; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px;
    background: radial-gradient(circle at 50% 45%, rgba(10, 14, 24, 0.55), rgba(6, 8, 14, 0.86) 70%); backdrop-filter: blur(6px);
    opacity: 0; visibility: hidden; transition: opacity 250ms, visibility 0s 250ms; }
  .stage.show { opacity: 1; visibility: visible; transition: opacity 250ms; }
  .frame { width: 520px; height: 520px; border-radius: 50%; overflow: hidden; background: #0b1622;
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent, #7a5cff) 70%, transparent), 0 0 80px color-mix(in srgb, var(--accent, #7a5cff) 45%, transparent); }
  video { width: 100%; height: 100%; object-fit: cover; }
  .hide { display: none; }
  .caption { font-size: 40px; font-weight: 600; letter-spacing: -0.5px; text-shadow: 0 2px 20px rgba(0, 0, 0, 0.4); }
</style>
