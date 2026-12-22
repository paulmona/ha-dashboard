// ?demo shows the layout with made-up weather and no Home Assistant, for screenshots and tweaking styles.
import type { HassEntities } from 'home-assistant-js-websocket';
import type { DashboardConfig } from './types';

const radar = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="456" height="290">
<defs><filter id="b"><feGaussianBlur stdDeviation="10"/></filter></defs>
<rect width="456" height="290" fill="#1d2b36"/>
<path d="M0 190 C80 170 140 210 220 185 S360 150 456 175 V290 H0Z" fill="#26404f"/>
<path d="M60 0 L90 120 L40 290 M300 0 L280 140 L340 290" stroke="#3b5566" stroke-width="2" fill="none"/>
<g filter="url(#b)" opacity="0.85"><ellipse cx="170" cy="110" rx="110" ry="55" fill="#7fd1ff"/><ellipse cx="300" cy="150" rx="90" ry="45" fill="#b7e6ff"/>
<ellipse cx="230" cy="125" rx="45" ry="25" fill="#ffffff"/></g>
<circle cx="228" cy="150" r="5" fill="#ffcf4a" stroke="#000" stroke-width="1.5"/></svg>`)}`;

export const demoConfig: DashboardConfig = {
  title: 'Home',
  weather: {
    temperature: 'sensor.t', feelsLike: 'sensor.feels', humidity: 'sensor.hum', dewPoint: 'sensor.dew',
    pressure: 'sensor.pres', pressureTrend: 'sensor.trend', windSpeed: 'sensor.wind', windGust: 'sensor.gust',
    windDirection: 'sensor.dir', precipRate: 'sensor.rate', precipToday: 'sensor.today', uv: 'sensor.uv',
    forecast: 'weather.home', summary: 'sensor.summary', high: 'sensor.high', low: 'sensor.low',
    radar: 'camera.radar', sun: 'sun.sun',
  },
  thresholds: { heatFeelsLike: 28, coldFeelsLike: -10, windGust: 40, aqhiAlert: 4, lightningMinutes: 30 },
  alarm: 'alarm_control_panel.house',
  tileGroups: [
    [
      { kind: 'cover', entity: 'cover.garage_door', name: 'Garage door', icon: 'garage' },
      { kind: 'light', entity: 'light.garage', name: 'Garage lights', icon: 'bulb' },
      { kind: 'reading', entity: 'sensor.garage_t', secondary: 'sensor.garage_h', name: 'Garage' },
    ],
    [
      { kind: 'lock', entity: 'lock.front_door', name: 'Front door', icon: 'lock' },
      { kind: 'toggle', entity: 'input_boolean.guest_mode', name: 'Guest mode', icon: 'bed', showsGuestCard: true },
    ],
  ],
};

const states: Record<string, [string, Record<string, unknown>?]> = {
  'sensor.t': ['-3.4'], 'sensor.feels': ['-8.1'], 'sensor.hum': ['86'], 'sensor.dew': ['-5.6'],
  'sensor.pres': ['101.6', { unit_of_measurement: 'kPa' }], 'sensor.trend': ['falling'], 'sensor.wind': ['14'],
  'sensor.gust': ['27'], 'sensor.dir': ['nw'], 'sensor.rate': ['0'], 'sensor.today': ['2.4'], 'sensor.uv': ['low'],
  'weather.home': ['snowy'], 'sensor.high': ['-1'], 'sensor.low': ['-9'],
  'sensor.summary': ['Flurries this afternoon with local snow squalls off the bay. Clearing overnight and colder, low minus 9.'],
  'camera.radar': ['idle', { entity_picture: radar }], 'sun.sun': ['above_horizon', { elevation: 14 }],
  'cover.garage_door': ['closed'], 'light.garage': ['off'], 'sensor.garage_t': ['6.2'], 'sensor.garage_h': ['48'],
  'lock.front_door': ['locked'], 'input_boolean.guest_mode': ['off'],
};

// ?alarm=pending or ?alarm=triggered shows the disarm keypad.
const alarm = new URLSearchParams(location.search).get('alarm') ?? 'disarmed';
states['alarm_control_panel.house'] = [alarm, { delay: 30 }];

export const demoEntities = (): HassEntities => {
  const since = new Date().toISOString();
  return Object.fromEntries(Object.entries(states).map(([id, [state, attributes = {}]]) =>
    [id, { entity_id: id, state, attributes, context: { id: '', parent_id: null, user_id: null }, last_changed: since, last_updated: since }]));
};
