import type { HassEntities } from 'home-assistant-js-websocket';
import type { DashboardConfig } from './types';

export interface Alert {
  kind: 'weather' | 'lightning' | 'air';
  title: string;
  detail: string;
}

export function aqhiLabel(v: number): string {
  return v <= 3 ? 'low' : v <= 6 ? 'moderate' : v <= 10 ? 'high' : 'very high';
}

export function lightningRecent(entities: HassEntities, cfg: DashboardConfig, now = Date.now()): boolean {
  const last = cfg.weather.lastLightning ? entities[cfg.weather.lastLightning]?.state : undefined;
  if (!last) return false;
  const t = Date.parse(last);
  return Number.isFinite(t) && now - t < cfg.thresholds.lightningMinutes * 60_000;
}

export function computeAlerts(entities: HassEntities, cfg: DashboardConfig, now = Date.now()): Alert[] {
  const out: Alert[] = [];

  for (const id of cfg.weather.alerts ?? []) {
    const e = entities[id];
    if (!e || !(Number(e.state) > 0)) continue;
    // Environment Canada puts each alert's title in alert_1, alert_2, ...
    const titles = Object.entries(e.attributes)
      .filter(([k, v]) => /^alert_\d+$/.test(k) && typeof v === 'string')
      .map(([, v]) => v as string);
    out.push({
      kind: 'weather',
      title: titles[0] ?? String(e.attributes.friendly_name ?? 'Weather alert'),
      detail: titles.length > 1 ? `+${titles.length - 1} more · Environment Canada` : 'Environment Canada',
    });
  }

  if (lightningRecent(entities, cfg, now)) {
    const strikes = cfg.weather.lightningStrikes ? Number(entities[cfg.weather.lightningStrikes]?.state) : NaN;
    out.push({
      kind: 'lightning',
      title: 'Lightning nearby',
      detail: Number.isFinite(strikes) && strikes > 0 ? `${strikes} strikes detected recently` : `Detected in the last ${cfg.thresholds.lightningMinutes} minutes`,
    });
  }

  const aqhi = cfg.weather.aqhi ? Number(entities[cfg.weather.aqhi]?.state) : NaN;
  if (Number.isFinite(aqhi) && aqhi >= cfg.thresholds.aqhiAlert) {
    out.push({ kind: 'air', title: `Air quality ${aqhiLabel(aqhi)}`, detail: `AQHI ${Math.round(aqhi)}` });
  }
  return out;
}
