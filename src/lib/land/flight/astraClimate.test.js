import { describe, expect, it } from 'vitest';
import { astraOf } from '../../space/astra.js';
import { climateAt, cycloneAt } from './astraClimate.js';
import { dirOfLatLon } from './sphere.js';

const ocean = astraOf({ id: 'e:1,0:1:1', type: 'ocean', seed: '4279' });
const air = { ...ocean, temp: 295, tilt: 24, cloud: 0.58, pressure: 1, air: 0.015 };
const sea = { h: 0, moist: 0.9, water: true, ridge: 0, sun: [1, 0, 0] };
const n = dirOfLatLon(15, 0);
const weather = (time, params = {}, a = air) => climateAt(a, n, { ...sea, time, ...params });

describe('local weather on generated ground', () => {
  it('respects vacuum and a cold moon without a hydrologic cycle', () => {
    expect(weather(0, {}, { ...air, air: 0 })).toBeNull();
    for (let time = 0; time < 600; time += 15) {
      const dry = weather(time, {}, { ...air, k: 6, cloud: 0 });
      expect(dry.precipitation).toBe(0);
    }
  });

  it('uses the local hour, atmospheric lapse and the cloud ceiling', () => {
    expect(weather(0).temp).toBeGreaterThan(weather(0, { sun: [-1, 0, 0] }).temp);
    expect(weather(0, { altitude: 1500 }).temp).toBeLessThan(weather(0).temp);
    expect(weather(0, { altitude: 4601 }).precipitation).toBe(0);
    expect(weather(0, { altitude: -1 }).strength).toBe(0);
  });

  it('has wet and dry seasons, wind reversal and rain shadows on tropical land', () => {
    const land = { water: false, h: 50, moist: 0.64 };
    const year = Array.from({ length: 120 }, (_, i) => weather(i * 10, land));
    const wet = year.filter(c => c.regime === 'monsoon');
    expect(wet.length).toBeGreaterThan(0);
    expect(wet.length).toBeLessThan(year.length / 2);
    expect(year.some(c => c.kind === 'rain')).toBe(true);
    expect(year.some(c => c.kind === 'none')).toBe(true);
    expect(year.some(c => Math.sin(c.heading) < 0)).toBe(true);
    expect(year.some(c => Math.sin(c.heading) > 0)).toBe(true);
    expect(weather(45, land).humidity).toBeGreaterThan(weather(45, { ...land, ridge: 1000 }).humidity);
    expect(weather(45, land)).toEqual(weather(45, land));
  });

  it('freezes precipitation in cold air and bounds weather across the map seam', () => {
    const cold = { ...air, temp: 248, eq: 205, greenhouse: 0 };
    const samples = Array.from({ length: 120 }, (_, i) => weather(i * 10, {}, cold));
    expect(samples.some(c => c.kind === 'snow')).toBe(true);
    expect(samples.some(c => c.kind === 'rain')).toBe(false);
    for (const lat of [-90, -30, 0, 50, 90]) {
      const a = climateAt(air, dirOfLatLon(lat, -180), sea);
      const b = climateAt(air, dirOfLatLon(lat, 180), sea);
      for (const k of ['wind', 'heading', 'humidity', 'temp', 'precipitation', 'cloud']) expect(a[k]).toBeCloseTo(b[k], 7);
      for (const k of ['precipitation', 'cloud', 'humidity', 'strength']) expect(a[k] >= 0 && a[k] <= 1).toBe(true);
    }
  });

  it('keeps a clear calm eye and a wet eyewall, with weaker winds farther out', () => {
    const eye = cycloneAt(air, 0, 0, 0.2, 1, 0);
    const wall = cycloneAt(air, 0.076, 0, 0.2, 1, 0);
    const edge = cycloneAt(air, 0.85, 0, 0.2, 1, 0);
    expect(eye.rain).toBe(0);
    expect(wall.rain).toBeGreaterThan(0.9);
    expect(wall.wind).toBeGreaterThan(eye.wind);
    expect(wall.wind).toBeGreaterThan(edge.wind);
    expect(eye.pressure).toBeLessThan(edge.pressure);
  });
});
