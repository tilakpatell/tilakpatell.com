import { describe, expect, it } from 'vitest';
import { FOAM_MOST, RMS4, STRENGTH, WIND_GALE, foamCover, probit, seaOf, seaState, whitecapCover, windAtSea, windWaveHeight } from './seaState';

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

  it('covers more of the sea with foam the harder it blows, never past its most, and a lake far less', () => {
    let last = 0;
    for (const wind of [1, 5, 10, 20, 40, 85]) {
      const c = foamCover(seaState(body, wind));
      expect(c).toBeGreaterThanOrEqual(last);
      expect(c).toBeLessThanOrEqual(FOAM_MOST);
      last = c;
    }
    expect(foamCover(seaState(body, 7))).toBeLessThan(0.01);
    expect(foamCover(seaState(body, 12, 1))).toBeGreaterThan(foamCover(seaState(body, 12)));
    expect(foamCover(seaState(body, 15, 0, 0, { fresh: true }))).toBeLessThan(0.3 * foamCover(seaState(body, 15)));
  });

  it('knows how far out on a bell a share lies', () => {
    expect(probit(0.5)).toBeCloseTo(0, 9);
    expect(probit(0.975)).toBeCloseTo(1.959964, 5);
    expect(probit(0.999)).toBeCloseTo(3.090232, 5);
    expect(probit(0.01)).toBeCloseTo(-2.326348, 5);
    expect(probit(0)).toBe(-Infinity);
    expect(probit(1)).toBe(Infinity);
    for (let p = 0.001; p < 0.999; p += 0.013) expect(probit(p + 0.001)).toBeGreaterThan(probit(p));
  });

  it('reads the weather’s wind at the sea’s surface: none from none, a whole gale at its most, only ever more', () => {
    expect(windAtSea(0)).toBe(0);
    expect(windAtSea(1)).toBe(WIND_GALE);
    expect(windAtSea(7)).toBe(WIND_GALE);
    for (let w = 0; w < 1; w += 0.05) expect(windAtSea(w + 0.05)).toBeGreaterThan(windAtSea(w));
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

  it('reads the forecast’s own wind where the weather gives it: metres a second, its gust, a storm and a cyclone', () => {
    const spec = { seed: 5, astra: { seed: 12.5, gravity: 9.81, pressure: 1 }, water: { kind: 'sea', chop: 0.4 } };
    // (the wind in m/s is read as it is, past the share's cap; the share is the fallback)
    const share = seaOf(spec, { wind: 1 });
    const forecast = seaOf(spec, { wind: 1, windMs: 30 });
    expect(share.speed).toBeCloseTo(WIND_GALE, 6);
    expect(forecast.speed).toBeCloseTo(30, 6);
    expect(forecast.significant).toBeGreaterThan(share.significant);
    expect(seaOf(spec, { windMs: 12 }).speed).toBeCloseTo(12, 6);
    // (never a wind past what the sea's rules hold, nor below nothing)
    expect(seaOf(spec, { windMs: 400 }).speed).toBeCloseTo(60, 6);
    expect(seaOf(spec, { windMs: -3 }).speed).toBeLessThan(seaOf(spec, { windMs: 4 }).speed);
    // (a gusty wind roughens the sea it does not raise)
    const steady = seaOf(spec, { windMs: 10 });
    const gusty = seaOf(spec, { windMs: 10, gust: 17 });
    expect(gusty.roughness).toBeGreaterThan(steady.roughness);
    expect(gusty.significant).toBeCloseTo(steady.significant, 9);
    // (a storm overhead breaks more of the sea; a cyclone also sends its swell ahead of it)
    const stormy = seaOf(spec, { windMs: 10, storm: 1 });
    expect(stormy.breaking).toBeGreaterThan(steady.breaking);
    expect(stormy.roughness).toBeGreaterThan(steady.roughness);
    const cyclone = seaOf(spec, { windMs: 10, cyclone: 1 });
    expect(cyclone.breaking).toBeGreaterThan(steady.breaking);
    expect(cyclone.offshore).toBeGreaterThan(steady.offshore);
    // (out of range is held to 0…1)
    expect(seaOf(spec, { windMs: 10, storm: 5 }).breaking).toBeCloseTo(stormy.breaking, 9);
  });
});
