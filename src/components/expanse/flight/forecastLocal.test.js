import { describe, expect, it } from 'vitest';
import { astraOf } from '../../../lib/space/astra';
import { worldOf, epochOf, localForecast, sampleOf } from './forecastLocal';

const spec = (type, radius = 30000) => ({ id: `E:1,2:3:${type}`, astra: astraOf({ id: `E:1,2:3:${type}`, seed: 42, type }), round: { radius } });

describe('the flight’s weather from the forecast', () => {
  it('makes the forecast’s world from the flight’s spec, at the drawn sphere’s size', () => {
    const w = worldOf(spec('ocean'));
    expect(w.r).toBeCloseTo(30, 6);
    expect(w.k).toBe(1);
    expect(w.world.condensate).toMatch(/Water/);
    expect(worldOf(spec('terran'))).toBeNull(); // airless
  });

  it('counts seconds from J2000 by the wall clock', () => {
    expect(epochOf(Date.UTC(2000, 0, 1, 12))).toBe(0);
    expect(epochOf(Date.UTC(2000, 0, 2, 12))).toBe(86400);
  });

  it('snows under a cold front and rains under a warm one, as the flight’s sample has it', () => {
    const s = spec('ocean');
    const base = { kind: 'rain', strength: 1, precipitation: 0.95, humidity: 0.95, cloud: 0.9, wind: 9, heading: 0 };
    const warm = sampleOf(localForecast(s, [1, 0, 0], 8e8, { ...base, temp: 12 }), { ...base, temp: 12 });
    const cold = sampleOf(localForecast(s, [1, 0, 0], 8e8, { ...base, temp: -8 }), { ...base, temp: -8 });
    expect(warm.kind).toBe('rain');
    expect(cold.kind).toBe('snow');
    expect(warm.visibility).toBeLessThan(20000);
    expect(cold.visibility).toBeLessThan(warm.visibility);
    expect(warm.windMs).toBeGreaterThan(0);
    expect(warm.gust).toBeGreaterThan(warm.windMs);
  });

  it('keeps a dry, still sky clear, and passes the flight’s sample through without a forecast', () => {
    const s = spec('ocean');
    const dry = { kind: 'none', strength: 0, precipitation: 0, humidity: 0.3, cloud: 0.1, wind: 3, heading: 1, temp: 18 };
    const out = sampleOf(localForecast(s, [0, 0, 1], 8e8, dry), dry);
    expect(out.kind).toBe('none');
    expect(out.visibility).toBeGreaterThan(20000);
    expect(sampleOf(null, dry)).toBe(dry);
  });
});
