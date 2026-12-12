<script lang="ts">
  let { name, size = 30 }: { name: string; size?: number } = $props();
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
  };
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={PATHS[name] ?? PATHS.power} /></svg>
