import type { HassEntity } from 'home-assistant-js-websocket';

export const round = (n: number | null, d = 0) => (n === null ? '–' : n.toFixed(d).replace(/^-0$/, '0'));

/** Pressure in hPa whatever the sensor reports (Environment Canada uses kPa). */
export function hPa(e: HassEntity | undefined): number | null {
  const v = Number(e?.state);
  if (!e || !Number.isFinite(v)) return null;
  return e.attributes.unit_of_measurement === 'kPa' ? v * 10 : v;
}

export const titleCase = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const CONDITION: Record<string, string> = {
  'clear-night': 'Clear', cloudy: 'Cloudy', exceptional: 'Extreme weather', fog: 'Fog', hail: 'Hail',
  lightning: 'Thunderstorms', 'lightning-rainy': 'Thunderstorms', partlycloudy: 'Partly cloudy', pouring: 'Heavy rain',
  rainy: 'Rain', snowy: 'Snow', 'snowy-rainy': 'Sleet', sunny: 'Sunny', windy: 'Windy', 'windy-variant': 'Windy and cloudy',
};
export const conditionLabel = (c: string | undefined) => (c ? CONDITION[c] ?? titleCase(c) : '');
