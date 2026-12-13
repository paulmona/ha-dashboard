<script lang="ts">
  import Icon from '$shared/Icon.svelte';
  import type { Alert } from '../lib/alerts';

  let { alert }: { alert: Alert } = $props();
  const ICON = { weather: 'warning', lightning: 'bolt', air: 'air' } as const;
</script>

<div class="banner {alert.kind}" role="status">
  <Icon name={ICON[alert.kind]} size={28} />
  <span class="title">{alert.title}</span>
  <span class="detail">{alert.detail}</span>
</div>

<style>
  .banner { height: 60px; flex-shrink: 0; display: flex; align-items: center; gap: 14px; padding: 0 20px; border-radius: 18px; border: 1px solid; }
  .weather { background: rgba(214, 92, 32, 0.88); border-color: rgba(255, 190, 140, 0.9); }
  .lightning { background: rgba(120, 72, 190, 0.88); border-color: rgba(200, 170, 255, 0.9); }
  .air { background: rgba(176, 128, 24, 0.9); border-color: rgba(255, 220, 140, 0.9); }
  .title { font-size: 24px; font-weight: 700; white-space: nowrap; }
  .detail { font-size: 20px; font-weight: 500; opacity: 0.92; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
