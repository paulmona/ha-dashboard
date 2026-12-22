export type TileKind = 'cover' | 'light' | 'lock' | 'toggle' | 'reading';

export interface TileConfig {
  kind: TileKind;
  entity: string;
  name: string;
  icon?: string;
  secondary?: string;
  showsGuestCard?: boolean;
}

export interface WeatherConfig {
  temperature: string;
  feelsLike?: string;
  humidity?: string;
  dewPoint?: string;
  pressure?: string;
  pressureTrend?: string;
  windSpeed?: string;
  windGust?: string;
  windDirection?: string;
  precipRate?: string;
  precipToday?: string;
  uv?: string;
  lightningStrikes?: string;
  lastLightning?: string;
  forecast?: string;
  summary?: string;
  high?: string;
  low?: string;
  radar?: string;
  alerts?: string[];
  aqhi?: string;
  sun?: string;
}

export interface Thresholds {
  heatFeelsLike: number;
  coldFeelsLike: number;
  windGust: number;
  aqhiAlert: number;
  lightningMinutes: number;
}

export interface DashboardConfig {
  title: string;
  hassUrl?: string;
  weather: WeatherConfig;
  thresholds: Thresholds;
  tileGroups: TileConfig[][];
  guest?: { title: string; ssid: string; qrImage: string };
  /** An alarm panel (Alarmo, for example). A disarm keypad covers the screen while it is pending or triggered. */
  alarm?: string;
}
