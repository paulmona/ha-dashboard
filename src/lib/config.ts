import type { DashboardConfig } from './types';

const DEFAULT_THRESHOLDS = { heatFeelsLike: 28, coldFeelsLike: -10, windGust: 40, aqhiAlert: 4, lightningMinutes: 30 };

export async function loadConfig(): Promise<DashboardConfig> {
  const res = await fetch('./config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json not found next to index.html. Copy config.example.json and edit it.');
  const raw = (await res.json()) as DashboardConfig;
  return { ...raw, thresholds: { ...DEFAULT_THRESHOLDS, ...raw.thresholds } };
}
