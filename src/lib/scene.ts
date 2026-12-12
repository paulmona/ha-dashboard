import type { Thresholds } from './types';

export type SceneKey =
  | 'sun-day' | 'cloudy-day' | 'dusk' | 'clear-night' | 'cloudy-night'
  | 'rain' | 'storm' | 'snow' | 'wind' | 'cold' | 'heat';

export interface Conditions {
  /** HA weather condition: sunny, cloudy, partlycloudy, rainy, pouring, lightning, snowy, windy, fog, ... */
  condition: string | null;
  precipRate: number | null; // mm/h
  feelsLike: number | null; // °C
  gust: number | null; // km/h
  lightningRecent: boolean;
  sunElevation: number | null; // degrees
}

export interface Scene {
  key: SceneKey;
  night: boolean;
  /** 0..1 particle intensities and overlay strengths. */
  rain: number;
  snow: number;
  wind: number;
  frost: number;
  heat: boolean;
  lightning: boolean;
}

const RAINY = new Set(['rainy', 'pouring', 'hail', 'snowy-rainy']);
const STORMY = new Set(['lightning', 'lightning-rainy']);
const SNOWY = new Set(['snowy', 'snowy-rainy']);
const CLOUDY = new Set(['cloudy', 'partlycloudy', 'fog']);

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Rain intensity from rate, using the usual meteorological bands (light < 2.5, moderate < 7.6 mm/h). */
export function rainIntensity(rate: number | null, condition: string | null): number {
  let v = 0;
  if (rate !== null && rate > 0) v = rate < 0.5 ? 0.18 : rate < 2.5 ? 0.38 : rate < 7.6 ? 0.66 : 1;
  else if (condition && (RAINY.has(condition) || STORMY.has(condition))) v = 0.3;
  if (condition === 'pouring') v = Math.max(v, 0.85);
  return v;
}

export function pickScene(c: Conditions, t: Thresholds): Scene {
  const cond = c.condition ?? '';
  const elev = c.sunElevation;
  const night = elev !== null ? elev < -6 : cond === 'clear-night';
  const twilight = elev !== null && elev >= -6 && elev < 6;
  const feels = c.feelsLike;

  const rain = rainIntensity(c.precipRate, cond);
  const snowing = SNOWY.has(cond);
  const wind = clamp((c.gust ?? 0) / 80);
  const frost = feels !== null && feels <= 0 ? clamp(-feels / 25, 0.12, 1) : 0;
  const heat = feels !== null && feels >= t.heatFeelsLike;
  const lightning = c.lightningRecent || STORMY.has(cond);

  let key: SceneKey;
  if (lightning) key = 'storm';
  else if (snowing) key = 'snow';
  else if (rain > 0) key = 'rain';
  else if ((c.gust ?? 0) >= t.windGust || cond === 'windy' || cond === 'windy-variant') key = 'wind';
  else if (feels !== null && feels <= t.coldFeelsLike) key = 'cold';
  else if (heat) key = 'heat';
  else if (twilight) key = 'dusk';
  else if (night) key = CLOUDY.has(cond) ? 'cloudy-night' : 'clear-night';
  else key = CLOUDY.has(cond) ? 'cloudy-day' : 'sun-day';

  return { key, night, rain: snowing ? 0 : rain, snow: snowing ? 0.6 : 0, wind, frost, heat, lightning };
}
