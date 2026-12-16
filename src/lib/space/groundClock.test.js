import { describe, expect, it } from 'vitest';
import { BLOCK, anchorOf, createGroundClock, groundAt, hourOf } from './groundClock.js';

const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
// a wet temperate world, and the place under the camera
const WET = {
  world: { id: 'u1:mw:0:2', k: 1, air: 1, r: 6371, g: 9.81, spin: 1, seed: 77, pressure: 1, temp: 288, world: { molarMass: 29, column: 1, condensate: 'H2O' } },
  climate: { temp: 12, humidity: 0.75, precipitation: 0.9, wind: 4 },
  dir: unit([0.3, 0.6, 0.74]),
};
// the sun goes round the world's axis (y) once a day: high at noon over the place, under the ground at night
const sunOf = (dir) => (t) => {
  const a = (2 * Math.PI * t) / 86400;
  return [dir[0] * Math.cos(a) - dir[2] * Math.sin(a), dir[1], dir[0] * Math.sin(a) + dir[2] * Math.cos(a)];
};
const T = 8.1e8;
// an ice world's air as the forecast reads it (the shape of Hoth's row in the flight's snowAirRules.js)
const ICY = {
  world: { id: 'hoth', k: 6, air: 1, r: 6371, g: 9.81, spin: 1, seed: 4242, pressure: 1, temp: 243, world: { molarMass: 29, column: 0.06, condensate: 'H2O', haze: 0.2 } },
  climate: { temp: -30, humidity: 0.75, wind: 6 },
  at: [0.3, 0.85, 0.42],
};

describe('the ground clock', () => {
  it('reads an hour of the forecast as the ground budget’s weather', () => {
    const f = { temperature: 4, rh: 80, cover: 0.6, wind: { speed: 7 }, precip: { rate: 2, rain: 0.5, snow: 0.3, sleet: 0.2, freezing: 0, hail: 0 } };
    const h = hourOf(f, [0, 1, 0], [0, 0.5, Math.sqrt(0.75)]);
    expect(h.rain).toBeCloseTo(2 * (0.5 + 0.1), 9);
    expect(h.snow).toBeCloseTo(2 * (0.3 + 0.1), 9);
    expect(h).toMatchObject({ temp: 4, wind: 7, cloud: 0.6, humid: 0.8 });
    expect(h.sun).toBeCloseTo(0.5, 9);
    // the sun under the horizon gives no light
    expect(hourOf(f, [0, 1, 0], [0, -0.3, 0.95]).sun).toBe(0);
  });

  it('starts each place’s budget at a fixed hour, between one and two blocks back, the same for everyone', () => {
    for (const t of [T, T + 3600 * 17, T + 3600 * BLOCK]) {
      const a = anchorOf(t), hour = Math.floor(t / 3600);
      expect(a % BLOCK).toBe(0);
      expect(hour - a).toBeGreaterThanOrEqual(BLOCK);
      expect(hour - a).toBeLessThan(2 * BLOCK);
    }
  });

  it('gives the same ground to a visitor who has watched for hours and one who has just come', () => {
    const sunAt = sunOf(WET.dir);
    const watcher = createGroundClock({ ...WET, sunAt, perStep: 1000 });
    for (let k = 0; k <= 30; k += 1) watcher.at(T + k * 3600);
    const late = createGroundClock({ ...WET, sunAt, perStep: 1000 }).at(T + 30 * 3600);
    expect(watcher.at(T + 30 * 3600)).toEqual(late);
    expect(groundAt({ ...WET, sunAt }, T + 30 * 3600)).toEqual(late);
  });

  it('spreads its first fold over frames: no more than perStep forecast hours a call, then the full answer', () => {
    const clock = createGroundClock({ ...WET, sunAt: sunOf(WET.dir), perStep: 48 });
    let look = clock.at(T), calls = 1;
    while (!clock.ready) { look = clock.at(T); calls += 1; }
    expect(calls).toBeGreaterThan(2);
    expect(look).toEqual(groundAt({ ...WET, sunAt: sunOf(WET.dir) }, T));
    // while it folds it answers with dry ground, never a half-made one
    const fresh = createGroundClock({ ...WET, sunAt: sunOf(WET.dir), perStep: 48 });
    expect(fresh.at(T)).toEqual({ wet: 0, puddle: 0, snow: 0, fresh: 0 });
  });

  it('wets the ground of a world where it rains, and lays snow on an ice world where it snows', () => {
    const wet = groundAt({ ...WET, sunAt: sunOf(WET.dir) }, T);
    expect(wet.wet).toBeGreaterThan(0.5);
    const hoth = ICY, dir = unit(hoth.at);
    // over a month of Hoth's forecast some hours snow; snow that fell at −30 °C does not melt
    const snowy = Array.from({ length: 30 }, (_, d) => groundAt({ world: hoth.world, climate: hoth.climate, dir, sunAt: sunOf(dir) }, T + d * 86400));
    expect(Math.max(...snowy.map((g) => g.snow))).toBeGreaterThan(0.05);
    for (const g of snowy) expect(g.wet).toBe(0);
  });

  it('starts again when the camera moves to another place, and when the clock goes back', () => {
    const sunAt = sunOf(WET.dir);
    const clock = createGroundClock({ ...WET, sunAt, perStep: 1000 });
    clock.at(T);
    const far = unit([0.9, 0.1, 0.4]);
    expect(clock.at(T, far)).toEqual(groundAt({ ...WET, dir: far, sunAt }, T));
    expect(clock.at(T - 7200, far)).toEqual(groundAt({ ...WET, dir: far, sunAt }, T - 7200));
  });
});
