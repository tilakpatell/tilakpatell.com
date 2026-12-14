import { describe, expect, it } from 'vitest';
import { RMS4, STRENGTH, seaOf, seaState, whitecapCover, windWaveHeight } from './seaState';

const body = { seed: 12.5, g: 9.81, pressure: 1 };

describe('the sea’s state', () => {
  it('raises no wind sea without wind, fetch or time', () => {
    expect(windWaveHeight(0, 1e5, 1e4)).toBe(0);
    expect(windWaveHeight(10, 0, 1e4)).toBe(0);
    expect(windWaveHeight(10, 1e5, 0)).toBe(0);
  });

  it('raises more with more wind, fetch or time, and never past a fully developed sea', () => {
    expect(windWaveHeight(12, 2e5, 3e4)).toBeGreaterThan(windWaveHeight(8, 2e5, 3e4));
    expect(windWaveHeight(12, 2e5, 3e4)).toBeGreaterThanOrEqual(windWaveHeight(12, 2e4, 3e4));
    expect(windWaveHeight(12, 2e5, 3e4)).toBeGreaterThanOrEqual(windWaveHeight(12, 2e5, 3e3));
    for (const u of [3, 10, 25, 60]) expect(windWaveHeight(u, 1e9, 1e9)).toBeLessThanOrEqual((0.2433 * u * u) / 9.80665 + 1e-9);
  });

  it('reads like the sea: a fresh breeze over open water stands a metre or two', () => {
    const s = seaState(body, 10);
    expect(s.significant).toBeGreaterThan(0.8);
    expect(s.significant).toBeLessThan(3.5);
    expect(s.waveLength).toBeGreaterThan(20);
  });

  it('never stands higher than the depth lets a wave stand (0.78 of it)', () => {
    for (const depth of [0.2, 1, 4]) expect(seaState(body, 25, 0, 0, { depth }).significant).toBeLessThanOrEqual(0.78 * depth + 1e-9);
  });

  it('keeps its strength, breaking and roughness in their bounds in any weather', () => {
    for (const wind of [0, 2, 9, 33, 85]) for (const rain of [0, 1]) for (const fresh of [false, true]) {
      const s = seaState(body, wind, rain, rain, { fresh });
      expect(s.strength).toBeGreaterThanOrEqual(STRENGTH[0]);
      expect(s.strength).toBeLessThanOrEqual(STRENGTH[1]);
      for (const k of ['breaking', 'roughness', 'windShare']) { expect(s[k]).toBeGreaterThanOrEqual(0); expect(s[k]).toBeLessThanOrEqual(1); }
      expect(s.swell).toBeGreaterThanOrEqual(0);
      expect(s.swell).toBeLessThanOrEqual(s.significant + 1e-9);
    }
  });

  it('keeps a swell in a calm, and none on a lake', () => {
    expect(seaState(body, 0.5).swell).toBeGreaterThan(0.1);
    expect(seaState(body, 0.5, 0, 0, { fresh: true }).swell).toBe(0);
    expect(seaState(body, 12, 0, 0, { fresh: true }).significant).toBeLessThan(RMS4.fresh * STRENGTH[1] + 1);
  });

  it('breaks white with the wind: nothing in a calm, a few per cent in a gale', () => {
    expect(whitecapCover(0)).toBe(0);
    expect(whitecapCover(3)).toBeLessThan(0.001);
    expect(whitecapCover(20)).toBeGreaterThan(0.05);
    expect(whitecapCover(200)).toBe(1);
  });

  it('takes a planet’s gravity and its weather’s wind', () => {
    const spec = { seed: 5, astra: { seed: 12.5, gravity: 3.7, pressure: 1 }, water: { kind: 'sea', chop: 0.4 } };
    const calm = seaOf(spec, { wind: 0, rain: 0 });
    const gale = seaOf(spec, { wind: 0.8, rain: 0.5 });
    expect(calm.g).toBe(3.7);
    expect(gale.significant).toBeGreaterThan(calm.significant);
    expect(gale.breaking).toBeGreaterThan(calm.breaking);
    expect(seaOf({ ...spec, water: { kind: 'lake' } }).fresh).toBe(true);
    // (the bearing of the swell is the basin's, whatever the wind)
    expect(gale.heading).toBe(calm.heading);
    expect(seaOf(spec, { wind: 0.5, heading: 1.2 }).windHeading).toBe(1.2);
  });
});
