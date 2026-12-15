import { describe, expect, it } from 'vitest';
import { AIR, createAir } from './airNow';

const fair = { layers: { rain: 0, motes: 0.4 }, deck: 0, haze: 0.0004, gust: 0.1, dim: 1, flashes: 0 };
const storm = { layers: { rain: 1, motes: 0 }, deck: 1, haze: 0.004, gust: 0.9, dim: 0.3, flashes: 30 };

describe('a site’s air by the hour', () => {
  it('is nothing for a site with no forecast', () => {
    expect(createAir({})).toBe(null);
    expect(createAir({ forecast: () => null })).toBe(null);
  });

  it('starts as the forecast stands, with no fade in', () => {
    const air = createAir({ forecast: () => storm });
    expect(air.state).toMatchObject({ deck: 1, dim: 0.3, layers: { rain: 1 } });
    expect(air.step(1 / 60)).toMatchObject({ deck: 1, haze: 0.004 });
  });

  it('asks the forecast now and then, never every frame, and eases toward it', () => {
    let asked = 0;
    let sky = fair;
    const air = createAir({ forecast: () => (asked++, sky) });
    for (let i = 0; i < 600; i++) air.step(1 / 60); // ten seconds
    expect(asked).toBe(1);
    sky = storm;
    for (let i = 0; i < 660; i++) air.step(1 / 60); // past the next reading
    expect(asked).toBe(2);
    const part = air.state.layers.rain;
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(0.5);
    for (let i = 0; i < 60 * 4 * AIR.ease; i++) air.step(1 / 60);
    expect(air.state.layers.rain).toBeGreaterThan(0.95);
    expect(air.state.deck).toBeGreaterThan(0.95);
    expect(air.state.dim).toBeLessThan(0.35);
  });

  it('never leaves the range between where it was and where it is going, whatever the frame’s length', () => {
    let sky = fair;
    const air = createAir({ forecast: () => sky, every: 0 });
    sky = storm;
    for (const dt of [0.001, 0.5, 3, 60]) {
      const s = air.step(dt);
      for (const key of ['deck', 'haze', 'gust', 'dim']) {
        expect(s[key]).toBeGreaterThanOrEqual(Math.min(fair[key], storm[key]) - 1e-12);
        expect(s[key]).toBeLessThanOrEqual(Math.max(fair[key], storm[key]) + 1e-12);
      }
    }
  });

  it('flashes at the forecast’s rate, and never under a quiet sky', () => {
    const quiet = createAir({ forecast: () => fair });
    const loud = createAir({ forecast: () => storm });
    let n = 0;
    for (let i = 0; i < 60 * 600; i++) {
      expect(quiet.strike(1 / 60)).toBe(false);
      if (loud.strike(1 / 60)) n++;
    }
    // (thirty a minute over ten minutes: three hundred, give or take)
    expect(n).toBeGreaterThan(240);
    expect(n).toBeLessThan(360);
  });
});
