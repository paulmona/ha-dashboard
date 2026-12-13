<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import type { Room } from '../lib/types';

  let { rooms, active, busy, onToggle, onClose }: {
    rooms: Room[]; active: string[]; busy: boolean; onToggle: (r: Room) => void; onClose: () => void;
  } = $props();
</script>

<div class="scrim" role="presentation" onclick={onClose}></div>
<div class="sheet glass" role="dialog" aria-label="Choose speakers">
  <div class="head"><h2>Play in</h2><button type="button" class="close" aria-label="Done" onclick={onClose}><Icon name="close" size={30} /></button></div>
  <div class="list">
    {#each rooms as r, i (r.entity)}
      {@const on = active.includes(r.entity)}
      <button type="button" class="room" class:on disabled={i === 0 || busy} onclick={() => onToggle(r)}
        aria-pressed={on} aria-label={`${r.name}${i === 0 ? ', this room' : ''}`}>
        <Icon name="speaker" size={30} /><span class="name">{r.name}</span>
        {#if i === 0}<span class="hint">This room</span>{:else}<span class="tick">{#if on}<Icon name="check" size={26} />{/if}</span>{/if}
      </button>
    {/each}
  </div>
</div>

<style>
  .scrim { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.4); z-index: 5; }
  .sheet { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 560px; padding: 24px; z-index: 6;
    background: rgba(16, 22, 31, 0.92); border-radius: 28px; }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  h2 { margin: 0; font-size: 30px; }
  .close { width: 56px; height: 56px; border: 0; border-radius: 50%; background: rgba(255, 255, 255, 0.12); display: grid; place-items: center; cursor: pointer; }
  .list { display: flex; flex-direction: column; gap: 10px; }
  .room { display: flex; align-items: center; gap: 16px; height: 76px; padding: 0 20px; border-radius: 20px; border: 2px solid transparent;
    background: rgba(255, 255, 255, 0.08); font-size: 23px; font-weight: 600; cursor: pointer; text-align: left; }
  .room.on { background: rgba(255, 255, 255, 0.2); border-color: rgba(255, 255, 255, 0.5); }
  .room:disabled { cursor: default; }
  .name { flex: 1 1 auto; }
  .hint { font-size: 16px; opacity: 0.7; }
  .tick { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 255, 255, 0.15); }
  .on .tick { background: #fff; color: #10161f; }
</style>
