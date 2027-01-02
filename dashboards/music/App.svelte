<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { call, connect, entity, ha, message, preview } from '$shared/ha.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import NowPlaying from './components/NowPlaying.svelte';
  import VolumeBar from './components/VolumeBar.svelte';
  import RoomSheet from './components/RoomSheet.svelte';
  import SearchPanel from './components/SearchPanel.svelte';
  import QueuePanel from './components/QueuePanel.svelte';
  import AssistOverlay from './components/AssistOverlay.svelte';
  import FaceStage from './components/FaceStage.svelte';
  import TracePanel from './components/TracePanel.svelte';
  import { AssistTrace } from './lib/assistTrace.svelte';
  import { SimliFace } from './lib/simliFace.svelte';
  import { loadClip } from './lib/clip';
  import { loadConfig } from './lib/config';
  import { demoConfig, demoEntities, demoPlaylists, demoQueue, demoTraces } from './lib/demo';
  import { arrangePlaylists, pickPlaylists, position, type PlaylistLayout } from './lib/media';
  import { answeringAgent, isRequest } from './lib/assist';
  import { members, play, playQueue, queue, search, setRooms, setShuffle, setVolume, spotifyPlaylists, startPreset, transport } from './lib/music';
  import type { MediaItem, MusicConfig, Preset, Room } from './lib/types';

  const COLLAPSE_KEY = 'music-sidebar-collapsed';

  let cfg = $state<MusicConfig>();
  let error = $state('');
  let scale = $state(1);
  let now = $state(Date.now());
  let collapsed = $state(localStorage.getItem(COLLAPSE_KEY) === '1');
  let picking = $state(false);
  let searching = $state(false);
  let queueOpen = $state(false);
  let traceOpen = $state(false);
  const trace = new AssistTrace();
  let isDemo = false;
  let roomsBusy = $state(false);
  let playlists = $state<MediaItem[]>([]);
  // This tablet's own playlist order and hidden ones, arranged by long-pressing the sidebar.
  const LAYOUT_KEY = 'music-playlist-layout';
  let layout = $state<PlaylistLayout>((() => {
    try { const l = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? ''); if (Array.isArray(l.order) && Array.isArray(l.hidden)) return l; } catch { /* first run */ }
    return { order: [], hidden: [] };
  })());
  const shownPlaylists = $derived(arrangePlaylists(playlists, layout));
  const hiddenCount = $derived(playlists.filter((p) => layout.hidden.includes(p.uri)).length);
  function saveLayout(next: PlaylistLayout) { layout = next; localStorage.setItem(LAYOUT_KEY, JSON.stringify(next)); }
  let loadingPlaylists = $state(true);
  let lastPicked = $state<string>();
  let toast = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => {
    const fit = () => (scale = Math.min(innerWidth / 1280, innerHeight / 800));
    fit();
    addEventListener('resize', fit);
    const tick = setInterval(() => (now = Date.now()), 1000);
    // Android can bring the status bar back over the installed app (e.g. after a remote screen wake);
    // the next tap puts it back to full screen.
    const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    const refull = () => {
      lastTouch = Date.now();
      if (installed && !document.fullscreenElement && innerHeight < screen.height)
        document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    };
    addEventListener('pointerdown', refull, true);
    (window as { haKioskLevels?: (l: number[]) => void }).haKioskLevels = (l) => {
      levels = l;
      if (l.some((v) => v >= SPEECH)) {
        if (trace.recording && lastSpeech < requestStarted) trace.mark('sound starts');
        lastSpeech = Date.now();
      }
    };
    const demo = new URLSearchParams(location.search).get('demo');
    if (demo !== null) {
      // ?demo, or ?demo=collapsed|rooms|search|queue|trace|idle|listening|processing|responding to preview one state.
      if (demo === 'trace') { trace.turns = demoTraces; traceOpen = true; }
      cfg = demoConfig; preview(demoEntities(demo === 'idle', demo)); playlists = demoPlaylists; loadingPlaylists = false;
      collapsed = demo === 'collapsed'; picking = demo === 'rooms'; searching = demo === 'search'; queueOpen = demo === 'queue'; isDemo = true;
      return () => { clearInterval(tick); removeEventListener('resize', fit); removeEventListener('pointerdown', refull, true); };
    }
    loadConfig()
      .then(async (c) => { cfg = c; await connect(c.hassUrl); await refreshPlaylists(); })
      .catch((e) => (error = e instanceof Error ? e.message : String(e)));
    return () => { clearInterval(tick); removeEventListener('resize', fit); removeEventListener('pointerdown', refull, true); };
  });

  async function refreshPlaylists() {
    if (!cfg) return;
    loadingPlaylists = true;
    try { playlists = pickPlaylists(await spotifyPlaylists(cfg.rooms[0].entity), cfg.playlists); }
    catch (e) { console.error(e); say(`Couldn't load your playlists: ${e instanceof Error ? e.message : (e as { message?: string })?.message ?? e}`); }
    finally { loadingPlaylists = false; }
  }

  function say(msg: string) { toast = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast = ''), 4000); }
  const attempt = (msg: string) => (e: unknown) => { console.error(e); say(msg); };

  const leader = $derived(cfg?.rooms[0].entity ?? '');
  const assistState = $derived.by(() => {
    const s = entity(cfg?.assist?.entity)?.state;
    return s === 'listening' || s === 'processing' || s === 'responding' ? s : undefined;
  });
  // HA Kiosk sends the tablet's sound levels, in five voice bands, while something is playing on it.
  let levels = $state<number[]>();
  // Below this the tablet's output is only noise: an idle audio stream never reads as true silence.
  const SPEECH = 0.15;
  let lastSpeech = $state(0);
  // HA calls a request done once the reply is sent, while the tablet is often still speaking it: keep showing the
  // reply for as long as the tablet is still making sound, shortly after a request.
  let runEndedAt = 0;
  let wasRunning = false;
  $effect(() => {
    if (assistState) wasRunning = true;
    else if (wasRunning) { wasRunning = false; runEndedAt = Date.now(); }
  });
  const stillSpeaking = $derived(!assistState && now - runEndedAt < 60_000 && now - lastSpeech < 1500);
  const overlayState = $derived(assistState ?? (stillSpeaking ? 'responding' : undefined));
  // When this voice request started listening, in HA's clock, so it compares with the agents' timestamps.
  let runStart = $state<string>();
  $effect(() => {
    const sat = entity(cfg?.assist?.entity);
    if (!overlayState) runStart = undefined;
    else if (!runStart) runStart = sat?.last_changed;
  });
  const agent = $derived(answeringAgent(ha.entities, cfg?.assist, runStart));
  // False while the satellite speaks an announcement (the doorbell, a timer): nobody asked, so the face stays out of it.
  let asked = $state(false);
  $effect(() => { const s = assistState; asked = isRequest(untrack(() => asked), s); });
  // Voice timing (arrange mode, Timing): what the screen showed, on HA's clock where HA says when, merged with
  // HA's pipeline run once the request ends. See lib/assistTrace.svelte.ts.
  let requestStarted = 0;
  let shown: string | undefined;
  let satWas: string | undefined;
  $effect(() => {
    const sat = entity(cfg?.assist?.entity);
    const satAt = sat ? Date.parse(sat.last_changed) : undefined;
    const screen = overlayState === 'listening' ? 'listening' : overlayState === 'processing' ? 'thinking' : overlayState === 'responding' ? 'speaking' : undefined;
    // HA finished while the tablet is still talking: the screen keeps showing the reply.
    if (satWas && !assistState) trace.mark('satellite idle', satAt);
    satWas = assistState;
    if (screen === shown) return;
    // Only a change the satellite made carries HA's time for it; the screen's own "still speaking" doesn't.
    const fromSat = overlayState === assistState ? satAt : undefined;
    if (screen === 'listening' && !trace.recording) { requestStarted = Date.now(); trace.begin(fromSat); }
    else if (screen) trace.mark(screen, fromSat);
    else if (shown) {
      if (lastSpeech > requestStarted) trace.mark('sound ends', undefined, lastSpeech);
      trace.mark('overlay closed');
      void trace.end();
    }
    shown = screen;
  });
  $effect(() => { trace.setAgent(agent?.name); });
  // Inside HA Kiosk (tools/ha-kiosk), wake the screen when the assistant starts listening and let it sleep once the
  // reply is done. Announcements and timers don't start with listening, so they don't wake it.
  const kiosk = (window as { HaKiosk?: { wake(): void; sleep(): void } }).HaKiosk;
  let voiceRun = false;
  $effect(() => {
    if (!kiosk) return;
    if (assistState === 'listening' && !voiceRun) { voiceRun = true; kiosk.wake(); }
    else if (!assistState && voiceRun) { voiceRun = false; kiosk.sleep(); }
  });
  // Sunday's talking face (Simli), in place of the orb once it's up. See lib/simliFace.svelte.ts.
  // Off by default (the orb); this tablet turns it on from the sidebar's arrange mode.
  const FACE_KEY = 'music-face';
  let faceOn = $state(localStorage.getItem(FACE_KEY) === '1');
  function toggleFace() {
    faceOn = !faceOn;
    localStorage.setItem(FACE_KEY, faceOn ? '1' : '0');
    if (!faceOn && face) { face.stop(); face = undefined; }
  }
  // Which Simli face, when the config offers several: each tablet keeps its own pick, used from the next request.
  const FACE_ID_KEY = 'music-face-id';
  let faceId = $state(localStorage.getItem(FACE_ID_KEY) ?? undefined);
  const faces = $derived(cfg?.assist?.face?.faces ?? []);
  const pickedFace = $derived(faces.find((f) => f.id === faceId) ?? faces[0]);
  function nextFace() {
    const i = faces.indexOf(pickedFace!);
    faceId = faces[(i + 1) % faces.length].id;
    localStorage.setItem(FACE_ID_KEY, faceId);
  }
  let faceVideo = $state<HTMLVideoElement>();
  let faceAudio = $state<HTMLAudioElement>();
  let face = $state<SimliFace>();
  $effect(() => {
    const fc = cfg?.assist?.face;
    if (fc && faceOn && ha.connected && !face) {
      face = new SimliFace(fc, () => ha.hassUrl, () => pickedFace?.id, () => assistState === 'responding');
      face.restoreVoice();
    }
  });
  $effect(() => {
    if (!face || !faceVideo || !faceAudio) return;
    const s = face.status;
    const wanted = !!assistState && asked && !!agent && agent.name === cfg?.assist?.face?.agent;
    if (wanted && s === 'off' && runStart) void face.start(faceVideo, faceAudio, Date.parse(runStart));
    else if ((!assistState && (s === 'done' || s === 'failed')) || (assistState === 'listening' && s === 'done')) face.stop();
  });
  $effect(() => { if (face && assistState === 'responding') face.replying(); });
  // The request ended without a reply to show (an error, or nothing said): don't keep the session open.
  $effect(() => {
    if (!face || assistState || (face.status !== 'starting' && face.status !== 'ready')) return;
    const f = face;
    const t = setTimeout(() => { if (f.status === 'starting' || f.status === 'ready') f.stop(); }, 8000);
    return () => clearTimeout(t);
  });
  // Follows the satellite, not the face: the session comes up while Paul is still talking.
  const faceCaption = $derived.by(() => {
    const name = agent?.name ?? cfg?.assist?.face?.agent ?? '';
    if (face?.status === 'speaking' || face?.status === 'done') return name;
    if (overlayState === 'listening') return `${name} is listening…`;
    return `${name} is thinking…`;
  });
  $effect(() => { const st = face?.status; if (st && st !== 'off') trace.mark(`face ${st}`); });
  const faceShown = $derived(!!face && (face.status === 'ready' || face.status === 'speaking' || face.status === 'done'));
  // The alarm's entry delay: a face pops up and says a PIN is needed, whatever this tablet's face setting.
  const alarmPending = $derived(!!cfg?.alarm && entity(cfg.alarm.entity)?.state === 'pending');
  let alarmVideo = $state<HTMLVideoElement>();
  let alarmAudio = $state<HTMLAudioElement>();
  let alarmFace = $state<SimliFace>();
  // Recordings of the warning and the greetings, loaded ahead: they start at once, the live face takes several seconds.
  let clipVideo = $state<HTMLVideoElement>();
  let clips = $state<Record<string, string>>({});
  let clipOn = $state<'warning' | 'welcome'>();
  let clipFailed = $state(false);
  let welcomeCaption = $state('');
  // The dashboard can be open a second time behind the one on screen; only the visible one talks.
  let visible = $state(document.visibilityState === 'visible');
  onMount(() => {
    const see = () => (visible = document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', see);
    return () => document.removeEventListener('visibilitychange', see);
  });
  const faceLog = (text: string, level: 'debug' | 'warning' = 'debug') =>
    void call('system_log', 'write', { message: `Face: ${text}`, level, logger: 'ha_dashboard.face' }).catch(() => {});
  $effect(() => {
    const a = cfg?.alarm;
    if (!a || !ha.connected || isDemo) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const load = (url: string) => loadClip(url).then((u) => { clips[url] = u; faceLog(`recording ready: ${url}`); }, (e) => {
      faceLog(`can't load the recording: ${e instanceof Error ? e.message : e}`, 'warning');
      timers.push(setTimeout(load, 60_000, url));
    });
    for (const url of [a.video, ...Object.values(a.welcome ?? {}).map((w) => w.video)]) if (url && !untrack(() => clips[url])) void load(url);
    return () => timers.forEach(clearTimeout);
  });
  const warningClip = $derived(clips[cfg?.alarm?.video ?? '']);
  // Have the warning waiting in the player whenever nothing is playing.
  $effect(() => { if (clipVideo && warningClip && !clipOn && clipVideo.src !== warningClip) clipVideo.src = warningClip; });
  function playClip(v: HTMLVideoElement, kind: 'warning' | 'welcome', src: string, failed: () => void) {
    clipOn = kind;
    if (v.src !== src) v.src = src;
    v.currentTime = 0;
    v.play().then(() => faceLog(kind === 'warning' ? `speaking ${v.duration.toFixed(1)} s (recorded)` : 'welcoming'), (e) => {
      // Stopped on purpose, or something else is playing by now.
      if (clipOn !== kind || v.src !== src) return;
      faceLog(`recording won't play (${e?.name ?? e})`, 'warning');
      clipOn = undefined;
      failed();
    });
  }
  $effect(() => { if (alarmPending) kiosk?.wake(); });
  $effect(() => {
    const v = clipVideo;
    if (!v) return;
    if (!alarmPending) {
      if (clipOn === 'warning') { v.pause(); clipOn = undefined; }
      clipFailed = false;
    } else if (warningClip && visible && clipOn !== 'warning' && !clipFailed && !untrack(() => alarmFace)) {
      playClip(v, 'warning', warningClip, () => (clipFailed = true));
    }
  });
  $effect(() => {
    const a = cfg?.alarm, fc = cfg?.assist?.face;
    if (!a || !fc || !alarmVideo || !alarmAudio) return;
    if (alarmPending && visible && !alarmFace && clipOn !== 'warning' && (!warningClip || clipFailed)) {
      const f = new SimliFace(fc, () => ha.hassUrl);
      alarmFace = f;
      const url = message<{ url: string }>({ type: 'media_source/resolve_media',
        media_content_id: `media-source://tts/${a.tts}?${new URLSearchParams({ ...a.ttsOptions, message: a.message })}` }).then((r) => r.url);
      void f.say(alarmVideo, alarmAudio, a.face, url);
    } else if (!alarmPending && alarmFace) {
      alarmFace.stop();
      alarmFace = undefined;
    }
  });
  // A PIN entered during the delay: greet its owner, if the config has a greeting for them.
  let alarmWas: string | undefined;
  $effect(() => {
    const panel = entity(cfg?.alarm?.entity);
    const was = alarmWas;
    alarmWas = panel?.state;
    if (was !== 'pending' || panel?.state !== 'disarmed') return;
    untrack(() => {
      const w = cfg?.alarm?.welcome?.[String(panel.attributes.changed_by)];
      const src = w && clips[w.video];
      if (!w || !src || !clipVideo || !visible) return;
      welcomeCaption = w.caption;
      playClip(clipVideo, 'welcome', src, () => {});
    });
  });
  const p = $derived(entity(leader));
  const attrs = $derived((p?.attributes ?? {}) as Record<string, unknown>);
  const playing = $derived(p?.state === 'playing');
  const title = $derived(p && p.state !== 'idle' && p.state !== 'off' ? (attrs.media_title as string | undefined) : undefined);
  const art = $derived(title && attrs.entity_picture ? new URL(attrs.entity_picture as string, ha.hassUrl || location.origin).href : undefined);
  const active = $derived(leader ? members(leader) : []);
  const roomsLabel = $derived.by(() => {
    if (!cfg) return '';
    const names = cfg.rooms.filter((r) => active.includes(r.entity)).map((r) => r.name);
    const first = cfg.rooms[0].name;
    return names.length > 1 ? `${first} + ${names.length - 1} more` : first;
  });
  const volume = $derived(typeof attrs.volume_level === 'number' ? (attrs.volume_level as number) : null);

  function pick(item: MediaItem) {
    searching = false;
    lastPicked = item.uri;
    play(leader, item.uri).catch(attempt(`Couldn't play ${item.name}`));
  }
  function preset(pr: Preset) {
    if (!cfg) return;
    lastPicked = pr.media;
    say(`${pr.name}: starting${pr.allRooms ? ' in every room' : ''}…`);
    startPreset(pr, cfg.rooms, cfg.maxVolume).catch(attempt(`Couldn't start ${pr.name}`));
  }
  async function toggleRoom(r: Room) {
    roomsBusy = true;
    const wanted = active.includes(r.entity) ? active.filter((e) => e !== r.entity) : [...active, r.entity];
    try { await setRooms(leader, wanted); } catch (e) { attempt(`Couldn't change ${r.name}`)(e); }
    finally { roomsBusy = false; }
  }
  // Fold the open sidebar away after cfg.sidebarTimeout seconds without a touch anywhere on the screen.
  let lastTouch = $state(Date.now());
  $effect(() => {
    const secs = cfg?.sidebarTimeout;
    if (collapsed || !secs) return;
    const t = setTimeout(() => { collapsed = true; localStorage.setItem(COLLAPSE_KEY, '1'); }, Math.max(0, lastTouch + secs * 1000 - Date.now()));
    return () => clearTimeout(t);
  });

  function toggleSidebar() { collapsed = !collapsed; localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'); }
</script>

<div class="backdrop" style:background-image={art ? `url("${art}")` : undefined}></div>
<div class="shade"></div>

<main style:transform={`translate(-50%, -50%) scale(${scale})`}>
  {#if error}
    <div class="message glass"><h1>Setup needed</h1><p>{error}</p></div>
  {:else if cfg}
    <Sidebar {collapsed} presets={cfg.presets} playlists={shownPlaylists} {loadingPlaylists} {hiddenCount} playingUri={playing ? lastPicked : undefined}
      onToggle={toggleSidebar} onSearch={cfg.search ? () => { queueOpen = false; traceOpen = false; searching = true; } : undefined} onPreset={preset} onPlaylist={pick}
      onArrange={(order) => saveLayout({ ...layout, order })}
      onHide={(uri) => saveLayout({ ...layout, hidden: [...layout.hidden, uri] })}
      onRestore={() => saveLayout({ ...layout, hidden: [] })}
      onFace={cfg.assist?.face ? toggleFace : undefined} {faceOn}
      faceName={faces.length > 1 ? pickedFace?.name : undefined} onFaceNext={nextFace}
      onTrace={cfg.assist ? () => { searching = false; queueOpen = false; traceOpen = true; } : undefined} />

    <div class="stage">
      <NowPlaying {art} {title} artist={attrs.media_artist as string | undefined} album={attrs.media_album_name as string | undefined}
        {playing} progress={title ? position(attrs, p?.state ?? '', now) : null} {roomsLabel}
        shuffle={attrs.shuffle === true}
        onShuffle={() => setShuffle(leader, attrs.shuffle !== true).catch(attempt("Couldn't change shuffle"))}
        onQueue={() => { searching = false; traceOpen = false; queueOpen = true; }}
        onRooms={() => (picking = true)}
        onPlayPause={() => transport(leader, 'media_play_pause').catch(attempt("Couldn't reach the speaker"))}
        onNext={() => transport(leader, 'media_next_track').catch(attempt("Couldn't skip"))}
        onPrev={() => transport(leader, 'media_previous_track').catch(attempt("Couldn't go back"))} />

      {#if queueOpen}
        <QueuePanel load={() => (isDemo ? Promise.resolve(demoQueue) : queue(leader))} current={{ id: attrs.media_content_id as string | undefined, position: attrs.queue_position as number | undefined }}
          onPlay={(i) => playQueue(leader, i).catch(attempt("Couldn't play that song"))} onClose={() => (queueOpen = false)} />
      {/if}
      {#if traceOpen}
        <TracePanel turns={trace.turns} onClear={() => trace.clear()} onClose={() => (traceOpen = false)} />
      {/if}
      {#if searching && cfg.search}
        <SearchPanel run={(q) => search(cfg!.search!, q)} onPick={pick} onClose={() => (searching = false)} />
      {/if}

      <VolumeBar value={volume} max={cfg.maxVolume} onChange={(v) => setVolume(active, v).catch(attempt("Couldn't change the volume"))} />
    </div>

    {#if picking}
      <RoomSheet rooms={cfg.rooms} {active} busy={roomsBusy} onToggle={toggleRoom} onClose={() => (picking = false)} />
    {/if}

    {#if cfg.assist?.face && faceOn}
      <FaceStage show={faceShown} caption={faceCaption} color={agent?.color} bind:video={faceVideo} bind:audio={faceAudio} />
    {/if}
    {#if cfg.alarm && cfg.assist?.face}
      <FaceStage show={!!clipOn || !!alarmFace} caption={clipOn === 'welcome' ? welcomeCaption : cfg.alarm.caption}
        color={clipOn === 'welcome' ? '#2c9d5c' : '#d23c2c'} clip={!!clipOn} onClipEnd={() => { if (clipOn === 'welcome') clipOn = undefined; }} bind:clipVideo bind:video={alarmVideo} bind:audio={alarmAudio} />
    {/if}
    {#if overlayState && !faceShown}<AssistOverlay state={overlayState} name={agent?.name ?? cfg.assist?.name ?? 'Assistant'} known={!!agent} color={agent?.color} {levels} />{/if}

    {#if toast}<div class="toast" role="status">{toast}</div>{/if}
    {#if !ha.connected}<div class="offline">Reconnecting to Home Assistant…</div>{/if}
  {/if}
</main>

<style>
  /* The current cover, blurred to colour the room; the shade on top keeps white text readable on light covers. */
  .backdrop { position: fixed; inset: -80px; background: radial-gradient(circle at 30% 20%, #23314a, #0b1622 70%) center / cover;
    filter: blur(27px) saturate(1.5) brightness(0.85); transform: scale(1.1); transition: background-image 0.6s; }
  .shade { position: fixed; inset: 0; background: linear-gradient(180deg, rgba(8, 12, 20, 0.25), rgba(8, 12, 20, 0.55)); }
  main { position: absolute; left: 50%; top: 50%; width: 1280px; height: 800px; padding: 28px; display: flex; gap: 28px; transform-origin: center; }
  .stage { position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 24px; padding: 20px 8px 0 16px; }
  .toast { position: absolute; left: 50%; bottom: 140px; transform: translateX(-50%); padding: 14px 22px; border-radius: 16px; z-index: 7;
    background: rgba(16, 22, 31, 0.92); border: 1px solid var(--glass-line); font-size: 20px; font-weight: 600; }
  .offline { position: absolute; right: 36px; top: 14px; font-size: 16px; font-weight: 600; padding: 6px 12px; border-radius: 10px; background: rgba(200, 60, 40, 0.8); z-index: 8; }
  .message { margin: auto; max-width: 640px; padding: 32px 36px; font-size: 22px; line-height: 1.4; }
  .message h1 { margin: 0 0 8px; font-size: 32px; }
</style>
