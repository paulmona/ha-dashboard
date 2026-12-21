<script lang="ts">
  let { name, size = 30, filled = false }: { name: string; size?: number; filled?: boolean } = $props();
  const PATHS: Record<string, string> = {
    garage: 'M3 21V9l9-6 9 6v12M7 21v-8h10v8M7 16h10',
    bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
    lock: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5zM12 15v2',
    unlock: 'M6 11V8a6 6 0 0 1 11.3-2.8M5 11h14v10H5zM12 15v2',
    bed: 'M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M3 18h18M3 21v-3M21 21v-3M7 10V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3',
    thermo: 'M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z',
    warning: 'M12 3l10 18H2zM12 10v5M12 18h.01',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
    air: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
    power: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0',
    play: 'M7 4.5v15l12.5-7.5z',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8',
    pause: 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z',
    next: 'M5 5l10 7-10 7zM18.5 5v14',
    shuffle: 'M16 4h4v4M4 20L20 4M20 16v4h-4M15 15l5 5M4 4l5 5',
    prev: 'M19 5L9 12l10 7zM5.5 5v14',
    'chevron-left': 'M15 5l-7 7 7 7',
    'chevron-right': 'M9 5l7 7-7 7',
    'volume-low': 'M4 9h4l5-4v14l-5-4H4zM16.5 9.5a3.5 3.5 0 0 1 0 5',
    'volume-high': 'M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12',
    music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
    dinner: 'M8 3h8l-.7 5.5a3.3 3.3 0 0 1-6.6 0zM12 12v8.5M8.5 21h7',
    party: 'M11 3l1.7 4.6L17.3 9.3l-4.6 1.7L11 15.6 9.3 11 4.7 9.3l4.6-1.7zM18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7',
    speaker: 'M7 3h10v18H7zM12 11.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 6.5h.01',
    queue: 'M4 6h12M4 12h12M4 18h8M18 14v6M18 20l-2.5-2M18 20l2.5-2',
  };
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={PATHS[name] ?? PATHS.power} fill={filled ? 'currentColor' : 'none'} /></svg>
