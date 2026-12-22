<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import { fmt, type TraceTurn } from '../lib/trace';

  let { turns, onClear, onClose }: { turns: TraceTurn[]; onClear: () => void; onClose: () => void } = $props();

  const STAGE: Record<string, string> = { wake_word: 'Wake word', stt: 'Speech to text', intent: 'Agent', tts: 'Voice' };
  const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const pct = (ms: number, total: number) => `${Math.max(0, Math.min(100, (ms / Math.max(total, 1)) * 100))}%`;
</script>

<section class="trace glass" aria-label="Voice request timing">
  <div class="head">
    <h2>Voice timing <span class="count">last {turns.length}</span></h2>
    <span class="actions">
      {#if turns.length}<button type="button" class="chip" onclick={onClear}>Clear</button>{/if}
      <button type="button" class="close" aria-label="Close voice timing" onclick={onClose}><Icon name="close" size={30} /></button>
    </span>
  </div>
  <div class="list">
    {#if !turns.length}<p class="note">No voice requests recorded on this tablet yet. Ask the assistant something, then come back.</p>{/if}
    {#each turns as t (t.id)}
      <article class="turn" class:flagged={t.flags.length}>
        <div class="summary">
          <span class="when">{time(t.started)}</span>
          {#if t.agent}<span class="agent">{t.agent}</span>{/if}
          <span class="total">{fmt(t.total)}</span>
        </div>
        {#each t.flags as f (f)}<div class="flag">{f}</div>{/each}
        <div class="rows">
          {#each t.spans as s (s.name)}
            <div class="row">
              <span class="name">{STAGE[s.name] ?? s.name}</span>
              <span class="track"><i class="bar {s.name}" style:left={pct(s.from, t.total)} style:width={pct((s.to ?? t.total) - s.from, t.total)}></i></span>
              <span class="ms">{fmt(s.from)}{#if s.to !== undefined}{' '}+{fmt(s.to - s.from)}{:else}{' '}open{/if}</span>
            </div>
          {/each}
          {#each t.points as p, i (i)}
            <div class="row point {p.src}">
              <span class="name">{p.src === 'tablet' ? 'Tablet: ' : ''}{p.name}</span>
              <span class="track"><i class="tick" style:left={pct(p.at, t.total)}></i></span>
              <span class="ms">{fmt(p.at)}</span>
            </div>
          {/each}
        </div>
      </article>
    {/each}
  </div>
</section>

<style>
  .trace { position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; gap: 10px; padding: 22px;
    background: rgba(16, 22, 31, 0.94); border-radius: 28px; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 0 6px 0 10px; }
  h2 { margin: 0; font-size: 30px; font-weight: 700; }
  .count { font-size: 19px; font-weight: 600; opacity: 0.65; margin-left: 10px; }
  .actions { display: flex; align-items: center; gap: 12px; }
  .chip { border: 0; border-radius: 999px; padding: 10px 16px; font-size: 17px; font-weight: 700; cursor: pointer; background: rgba(255, 255, 255, 0.14); color: #fff; }
  .close { width: 56px; height: 56px; border: 0; border-radius: 50%; background: #e9edf2; color: #10161f; display: grid; place-items: center; cursor: pointer; }
  .list { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: 14px; padding: 0 4px 10px; }
  .note { font-size: 21px; opacity: 0.8; margin: 18px 6px; }
  .turn { flex-shrink: 0; padding: 14px 16px; border-radius: 18px; background: rgba(255, 255, 255, 0.05); }
  .turn.flagged { box-shadow: inset 4px 0 0 #ffb020; }
  .summary { display: flex; gap: 14px; align-items: baseline; font-size: 20px; font-weight: 700; margin-bottom: 6px; }
  .agent { opacity: 0.8; }
  .total { margin-left: auto; font-variant-numeric: tabular-nums; }
  .flag { font-size: 16px; font-weight: 600; color: #ffb020; margin: 2px 0 6px; }
  .rows { display: flex; flex-direction: column; gap: 3px; }
  .row { display: grid; grid-template-columns: 210px 1fr 130px; align-items: center; gap: 12px; font-size: 15px; min-height: 20px; }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0.9; }
  .point.tablet .name { color: #8fd3ff; }
  .track { position: relative; height: 12px; border-radius: 6px; background: rgba(255, 255, 255, 0.06); }
  .bar { position: absolute; top: 0; bottom: 0; border-radius: 6px; min-width: 3px; background: #7a5cff; }
  .bar.stt { background: #18bcf2; }
  .bar.intent { background: #ff6fb1; }
  .bar.tts { background: #1ed760; }
  .bar.wake_word { background: #9aa4b2; }
  .tick { position: absolute; top: -3px; bottom: -3px; width: 3px; margin-left: -1px; border-radius: 2px; background: #fff; }
  .tablet .tick { background: #8fd3ff; }
  .ms { text-align: right; font-variant-numeric: tabular-nums; opacity: 0.8; white-space: nowrap; }
</style>
