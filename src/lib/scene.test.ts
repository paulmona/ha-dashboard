import { describe, expect, it } from 'vitest';
import { pickScene, rainIntensity, type Conditions } from './scene';

const T = { heatFeelsLike: 28, coldFeelsLike: -10, windGust: 40, aqhiAlert: 4, lightningMinutes: 30 };
const base: Conditions = { condition: 'sunny', precipRate: 0, feelsLike: 12, gust: 5, lightningRecent: false, sunElevation: 30 };
const scene = (over: Partial<Conditions>) => pickScene({ ...base, ...over }, T);

describe('pickScene', () => {
  it('sunny day', () => expect(scene({}).key).toBe('sun-day'));
  it('cloudy day', () => expect(scene({ condition: 'partlycloudy' }).key).toBe('cloudy-day'));
  it('dusk around sunset', () => expect(scene({ sunElevation: 2 }).key).toBe('dusk'));
  it('clear and cloudy night', () => {
    expect(scene({ sunElevation: -20, condition: 'clear-night' }).key).toBe('clear-night');
    expect(scene({ sunElevation: -20, condition: 'cloudy' }).key).toBe('cloudy-night');
  });
  it('rain from the station beats a sunny forecast', () => expect(scene({ precipRate: 1.2 }).key).toBe('rain'));
  it('lightning beats everything', () => expect(scene({ precipRate: 9, lightningRecent: true }).key).toBe('storm'));
  it('snow', () => {
    const s = scene({ condition: 'snowy', feelsLike: -4 });
    expect(s.key).toBe('snow');
    expect(s.rain).toBe(0);
    expect(s.snow).toBeGreaterThan(0);
  });
  it('wind above the gust threshold', () => expect(scene({ gust: 55 }).key).toBe('wind'));
  it('cold and heat by feels-like', () => {
    expect(scene({ feelsLike: -18 }).key).toBe('cold');
    expect(scene({ feelsLike: 31 }).key).toBe('heat');
  });
  it('rain at night keeps the rain scene and marks night', () => {
    const s = scene({ precipRate: 3, sunElevation: -30 });
    expect(s.key).toBe('rain');
    expect(s.night).toBe(true);
  });
  it('frost grows as it gets colder', () => {
    expect(scene({ feelsLike: 5 }).frost).toBe(0);
    expect(scene({ feelsLike: -2 }).frost).toBeLessThan(scene({ feelsLike: -20 }).frost);
  });
});

describe('rainIntensity', () => {
  it('follows the rate bands', () => {
    expect(rainIntensity(0.2, null)).toBeLessThan(rainIntensity(1.5, null));
    expect(rainIntensity(1.5, null)).toBeLessThan(rainIntensity(5, null));
    expect(rainIntensity(12, null)).toBe(1);
  });
  it('falls back to the forecast when the station reads zero', () => {
    expect(rainIntensity(0, 'rainy')).toBeGreaterThan(0);
    expect(rainIntensity(0, 'pouring')).toBeGreaterThanOrEqual(0.85);
  });
});
