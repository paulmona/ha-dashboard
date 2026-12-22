<script lang="ts">
  import { onMount } from 'svelte';
  import Background from './components/Background.svelte';
  import Radar from './components/Radar.svelte';
  import Tile from './components/Tile.svelte';
  import AlertBanner from './components/AlertBanner.svelte';
  import GuestCard from './components/GuestCard.svelte';
  import AlarmKeypad from './components/AlarmKeypad.svelte';
  import { loadConfig } from './lib/config';
  import { connect, entity, ha, num, preview } from '$shared/ha.svelte';
  import { demoConfig, demoEntities } from './lib/demo';
  import { pickScene, type SceneKey } from './lib/scene';
  import { computeAlerts, lightningRecent } from './lib/alerts';
  import { conditionLabel, hPa, round, titleCase } from './lib/format';
  import type { DashboardConfig } from './lib/types';

  let cfg = $state<DashboardConfig>();
  let error = $state('');
  let now = $state(new Date());
  let scale = $state(1);

  // ?scene=rain previews a scene without waiting for the weather.
  const forcedScene = new URLSearchParams(location.search).get('scene') as SceneKey | null;

  onMount(() => {
    const fit = () => (scale = Math.min(innerWidth / 1280, innerHeight / 800));
    fit();
    addEventListener('resize', fit);
    const clock = setInterval(() => (now = new Date()), 15_000);
    // ?demo (with ?scene= if you like) shows made-up weather without Home Assistant.
    if (new URLSearchParams(location.search).has('demo')) {
      cfg = demoConfig; preview(demoEntities());
      return () => { clearInterval(clock); removeEventListener('resize', fit); };
    }
    loadConfig()
      .then(async (c) => { cfg = c; await connect(c.hassUrl); })
      .catch((e) => (error = e instanceof Error ? e.message : String(e)));
    return () => { clearInterval(clock); removeEventListener('resize', fit); };
  });

  const w = $derived(cfg?.weather);
  const temp = $derived(num(w?.temperature));
  const feels = $derived(num(w?.feelsLike));
  const forecast = $derived(entity(w?.forecast));

  const scene = $derived.by(() => {
    if (!cfg) return pickScene({ condition: null, precipRate: null, feelsLike: null, gust: null, lightningRecent: false, sunElevation: 20 }, { heatFeelsLike: 28, coldFeelsLike: -10, windGust: 40, aqhiAlert: 4, lightningMinutes: 30 });
    const s = pickScene({
      condition: forecast?.state ?? null,
      precipRate: num(w?.precipRate),
      feelsLike: feels ?? temp,
      gust: num(w?.windGust),
      lightningRecent: lightningRecent(ha.entities, cfg, now.getTime()),
      sunElevation: (entity(w?.sun)?.attributes.elevation as number | undefined) ?? null,
    }, cfg.thresholds);
    return forcedScene ? { ...s, key: forcedScene, rain: forcedScene === 'rain' || forcedScene === 'storm' ? 0.6 : s.rain,
      snow: forcedScene === 'snow' ? 0.6 : s.snow, lightning: forcedScene === 'storm', wind: forcedScene === 'wind' ? 0.8 : s.wind,
      frost: forcedScene === 'cold' ? 0.8 : s.frost, heat: forcedScene === 'heat' } : s;
  });

  const alerts = $derived(cfg ? computeAlerts(ha.entities, cfg, now.getTime()) : []);
  // The keypad takes over the screen during the entry delay, and stays up while the alarm sounds.
  const alarm = $derived(entity(cfg?.alarm));
  const showKeypad = $derived(alarm?.state === 'pending' || alarm?.state === 'triggered');
  const guestTile = $derived(cfg?.tileGroups.flat().find((t) => t.showsGuestCard));
  const guestOn = $derived(!!guestTile && entity(guestTile.entity)?.state === 'on');

  const time = $derived(now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, ''));
  const date = $derived(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }));
  const high = $derived(num(w?.high));
  const low = $derived(num(w?.low));
  const pressure = $derived(hPa(entity(w?.pressure)));
</script>

<Background {scene} />

<main style:transform={`translate(-50%, -50%) scale(${scale})`}>
  {#if error}
    <div class="message glass"><h1>Setup needed</h1><p>{error}</p></div>
  {:else if cfg && w}
    {#if alerts.length}<AlertBanner alert={alerts[0]} />{/if}

    <div class="top">
      <section class="hero">
        <div class="clock"><span class="time">{time}</span><span class="date">{date}</span></div>
        <div class="temp" class:compact={alerts.length > 0}>{round(temp)}<span class="deg">°</span></div>
        <div class="condition">{conditionLabel(forecast?.state)}</div>
        <div class="sub">
          {#if feels !== null}Feels like {round(feels)}°{/if}{#if high !== null} · High {round(high)}°{/if}{#if low !== null} · Low {round(low)}°{/if}
        </div>
        {#if guestOn && cfg.guest}
          <GuestCard {...cfg.guest} />
        {:else if w.summary && entity(w.summary)}
          <p class="summary">{entity(w.summary)?.state}</p>
        {/if}
      </section>

      <aside class="side">
        {#if w.radar}<Radar id={w.radar} height={alerts.length ? 216 : 290} />{/if}
        <div class="stats">
          <div class="stat glass"><div class="label">Wind</div>
            <div class="value">{round(num(w.windSpeed))} <small>km/h {(entity(w.windDirection)?.state ?? '').toUpperCase()}</small></div>
            <div class="foot">Gusts {round(num(w.windGust))}</div></div>
          <div class="stat glass"><div class="label">Humidity</div>
            <div class="value">{round(num(w.humidity))}<small>%</small></div>
            <div class="foot">Dew point {round(num(w.dewPoint))}°</div></div>
          <div class="stat glass"><div class="label">Pressure</div>
            <div class="value">{round(pressure)} <small>hPa</small></div>
            <div class="foot">{entity(w.pressureTrend)?.state ?? ''}</div></div>
          <div class="stat glass"><div class="label">Rain today</div>
            <div class="value">{round(num(w.precipToday), 1)} <small>mm</small></div>
            <div class="foot">UV {titleCase(entity(w.uv)?.state ?? '–')}</div></div>
        </div>
      </aside>
    </div>

    <nav class="tiles" aria-label="Controls">
      {#each cfg.tileGroups as group, i (i)}
        {#if i > 0}<span class="divider" aria-hidden="true"></span>{/if}
        {#each group as tile (tile.entity)}<Tile {tile} />{/each}
      {/each}
    </nav>

    {#if showKeypad && alarm}<AlarmKeypad panel={alarm} />{/if}

    {#if !ha.connected}<div class="offline">Reconnecting to Home Assistant…</div>{/if}
  {/if}
</main>

<style>
  main { position: absolute; left: 50%; top: 50%; width: 1280px; height: 800px; padding: 44px 48px 40px;
    display: flex; flex-direction: column; gap: 28px; transform-origin: center; }
  .top { display: flex; gap: 40px; align-items: flex-start; flex: 1 1 auto; min-height: 0; }
  .hero { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; text-shadow: 0 2px 24px rgba(0, 0, 0, 0.3); }
  .clock { display: flex; align-items: baseline; gap: 18px; }
  .time { font-size: 56px; font-weight: 600; letter-spacing: -1px; line-height: 1; }
  .date { font-size: 24px; font-weight: 500; opacity: 0.9; }
  .temp { margin-top: 10px; font-size: 196px; font-weight: 300; letter-spacing: -8px; line-height: 0.95; display: flex; align-items: flex-start; transition: font-size 0.4s ease; }
  .temp.compact { font-size: 168px; }
  .deg { font-size: 72px; letter-spacing: 0; line-height: 1.2; }
  .condition { font-size: 40px; font-weight: 600; letter-spacing: -0.5px; line-height: 1.2; }
  .sub { font-size: 26px; font-weight: 500; opacity: 0.92; line-height: 1.3; }
  .summary { margin: 18px 0 0; max-width: 560px; font-size: 22px; line-height: 1.4; font-weight: 500; opacity: 0.9;
    display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .side { width: 456px; flex-shrink: 0; display: flex; flex-direction: column; gap: 14px; }
  .stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .stat { padding: 14px 18px; border-radius: 18px; }
  .value { font-size: 30px; font-weight: 600; margin-top: 2px; }
  .value small { font-size: 18px; opacity: 0.85; }
  .foot { font-size: 16px; opacity: 0.8; }
  .tiles { display: flex; gap: 14px; align-items: stretch; }
  .divider { width: 2px; margin: 18px 4px; border-radius: 1px; background: rgba(255, 255, 255, 0.18); }
  .offline { position: absolute; right: 48px; top: 18px; font-size: 16px; font-weight: 600; padding: 6px 12px; border-radius: 10px; background: rgba(200, 60, 40, 0.8); }
  .message { margin: auto; max-width: 640px; padding: 32px 36px; font-size: 22px; line-height: 1.4; }
  .message h1 { margin: 0 0 8px; font-size: 32px; }
</style>
