import { describe, expect, it } from 'vitest';
import { DAY, LIGHT, dayOf, hourOf, noonAt, noonOf, skyLookOf, skyOf, sunOver, sunWays, wayShare } from './skyLook';
import { rowSpecOf } from '../../../lib/land/flight/fixtures/expanse.js';
import { PLANETS, flightRoute, planetSpecOf } from './planets';
import { spotQuery } from '../../../lib/land/flight/spot';
import { chartedAt } from '../../../lib/land/flight/generated';
import { linearOf, luma } from '../../../lib/colour';

// Vaeselil, a forest under spores (Xieequu, e:-13,-19:0:1, was, till its planets formed by their star's light)
const VAESELIL = 'e:1,0:6:0';
const STAR = { color: '#fff4ea', size: 160, class: 'G' };
const spec = rowSpecOf(VAESELIL);
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const len = (v) => Math.hypot(...v);
// the planet charted where its sun is `h` high (the sine): noon turned toward the far side
const at = (h) => {
  const noon = noonOf(spec);
  // (any direction square to noon)
  const side = Math.abs(noon[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const k = side[0] * noon[0] + side[1] * noon[1] + side[2] * noon[2];
  const across = side.map((v, i) => v - k * noon[i]);
  const n = len(across);
  const c = Math.sqrt(1 - h * h);
  return chartedAt(spec, noon.map((v, i) => v * h + (across[i] / n) * c));
};
const weathered = (s, weather, sky = {}) => ({ ...s, weather, sky: { ...s.sky, ...sky } });

describe('a planet’s sky, as numbers', () => {
  it('keeps authored skies and gives each generated roster world its own sky', () => {
    for (const p of PLANETS) {
      const world = planetSpecOf(p.id, { handMade: true });
      const sky = skyLookOf(world, { star: STAR });
      if (p.id.startsWith('e:')) expect(sky.astra).toEqual(world.astra);
      else expect(sky, p.id).toBeNull();
    }
    expect(skyLookOf(spec, { star: STAR })).not.toBe(null);
    expect(skyOf(planetSpecOf('hoth'))).toBe(null);
  });

  it('uses the actual landing horizon across a buildable planet’s single chart', () => {
    const id = 'e:1,0:0:1';
    const noon = { lat: 32, lon: 146 };
    for (const [lat, lon, height] of [[32, 146, 1], [-32, -34, -1], [0, 56, 0]]) {
      const search = '?' + spotQuery({ lat, lon, bearing: 0, noon });
      const { spec, landing } = flightRoute(id, { search });
      expect(landing.chart).toBeNull();
      const sun = sunOver(spec);
      expect(sun.h).toBeCloseTo(height, 7);
      expect(len(sun.dir)).toBeCloseTo(1, 10);
    }
  });

  it('stands its sun over one spot of the planet, the same every visit', () => {
    const noon = noonOf(spec);
    expect(len(noon)).toBeCloseTo(1, 9);
    expect(noonOf(spec)).toEqual(noon);
    expect(noonOf(planetSpecOf('e:-14,-20:0:0'))).not.toEqual(noon);
    // straight up at noon, on the horizon a quarter of the way round, under at the far side
    expect(sunOver(at(1)).h).toBeCloseTo(1, 6);
    expect(sunOver(at(1)).dir[1]).toBeCloseTo(1, 6);
    expect(sunOver(at(0)).h).toBeCloseTo(0, 6);
    expect(sunOver(at(-1)).h).toBeCloseTo(-1, 6);
    for (const h of [0.9, 0.3, -0.4]) {
      const s = sunOver(at(h));
      expect(len(s.dir)).toBeCloseTo(1, 9);
      expect(s.dir[1]).toBeCloseTo(h, 6);
    }
  });

  it('stands its sun where a dive saw it, when the dive names its noon', () => {
    const over = at(0.3);
    // (the dive saw the sun straight over the chart's middle: noon there, whatever the seed says)
    const dove = { ...over, round: { ...over.round, noon: over.round.at.map((v) => v * 3) } };
    expect(noonOf(dove)).toEqual(over.round.at.map((v) => expect.closeTo(v, 12)));
    expect(sunOver(dove).h).toBeCloseTo(1, 9);
    expect(skyLookOf(dove, { star: STAR }).hour.day).toBeCloseTo(1, 6);
    // (the far side: night)
    const away = { ...over, round: { ...over.round, noon: over.round.at.map((v) => -v) } };
    expect(sunOver(away).h).toBeCloseTo(-1, 9);
    expect(skyLookOf(away, { star: STAR }).hour.night).toBeCloseTo(1, 6);
    // (a noon that isn't one: the planet's own)
    for (const noon of [null, [1, 2], [NaN, 0, 1], 'up']) expect(noonOf({ ...over, round: { ...over.round, noon } })).toEqual(noonOf(spec));
  });

  it('points the sun the chart’s way: east of a spot west of noon', () => {
    // (a quarter turn west of noon along the equator of noon's own frame: the sun is low in the east)
    const noon = noonOf(spec);
    const west = at(0.2);
    const s = sunOver(west);
    // the chart's east and north there, by hand
    const up = west.round.at;
    const k = up[1];
    const north = [0 - k * up[0], 1 - k * up[1], 0 - k * up[2]];
    const nl = len(north);
    const east = [(north[1] * up[2] - north[2] * up[1]) / nl, (north[2] * up[0] - north[0] * up[2]) / nl, (north[0] * up[1] - north[1] * up[0]) / nl];
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    expect(s.dir[0]).toBeCloseTo(d(noon, east), 6);
    expect(s.dir[2]).toBeCloseTo(-d(noon, north) / nl, 6);
  });

  it('keeps the old light over a cloud deck', () => {
    const s = sunOver({ ...spec, round: null });
    expect(s.dir[0]).toBeCloseTo(0.55 / Math.hypot(0.55, 0.45, 0.7), 9);
    expect(s.h).toBeGreaterThan(0.4);
  });

  it('tells the hour by the sun’s height', () => {
    expect(hourOf(1)).toEqual({ day: 1, low: 0, night: 0, dusk: 0 });
    expect(hourOf(-1)).toEqual({ day: 0, low: 1, night: 1, dusk: 0 });
    const dusk = hourOf(0.03);
    expect(dusk.day).toBeGreaterThan(0.6);
    expect(dusk.dusk).toBeGreaterThan(0.6);
    // (twilight: light still in the sky with the sun just under)
    expect(hourOf(-0.05).day).toBeGreaterThan(0.1);
    let last = -1;
    for (let h = -1; h <= 1; h += 0.01) {
      const { day } = hourOf(h);
      expect(day).toBeGreaterThanOrEqual(last);
      last = day;
    }
  });

  it('wears the planet’s own air by day, and the flight’s daylight', () => {
    const look = skyLookOf(weathered(at(0.8), { kind: 'none', amount: 0 }), { star: STAR });
    expect(look.low).toBe(spec.sky.low);
    expect(look.high).toBe(spec.sky.high);
    expect(look.stars).toBe(0);
    expect(look.light.skyStrength).toBeCloseTo(LIGHT.sky, 6);
    expect(look.light.strength).toBeGreaterThan(LIGHT.sun * 0.8);
    expect(look.light.dir[1]).toBeCloseTo(0.8, 6);
    expect(look.sun.size).toBeGreaterThan(0.012);
    expect(look.sun.size).toBeLessThan(0.03);
  });

  it('goes dark on the far side, with stars and light enough to walk by', () => {
    const day = skyLookOf(at(0.8), { star: STAR });
    const night = skyLookOf(at(-0.8), { star: STAR });
    expect(lum(night.high)).toBeLessThan(0.06);
    expect(lum(night.low)).toBeLessThan(0.15);
    expect(lum(night.low)).toBeGreaterThan(lum(night.high));
    expect(night.stars).toBeGreaterThan(0.5);
    expect(lum(night.clouds.lit)).toBeLessThan(lum(day.clouds.lit) * 0.3);
    // the light is the moons' and the stars': from above, weaker than the day's, never off
    expect(night.light.dir[1]).toBeGreaterThan(0.2);
    expect(night.light.strength).toBeGreaterThan(0.2);
    expect(night.light.strength).toBeLessThan(day.light.strength * 0.5);
    expect(night.light.skyStrength).toBeGreaterThanOrEqual(0.2);
    expect(night.light.skyStrength).toBeLessThan(LIGHT.sky * 0.5);
    // near neutral, so sand is still sand under it; and the dark closes the distance in
    // never a blue that turns sand green, and warm over a world whose air is warm
    const [r, , b] = [1, 3, 5].map((i) => parseInt(night.light.colour.slice(i, i + 2), 16));
    expect(b - r).toBeLessThan(40);
    const amber = skyLookOf({ ...at(-0.8), sky: { ...spec.sky, low: '#f0dab2', high: '#e49644' } }, { star: STAR }).light.colour;
    expect(parseInt(amber.slice(1, 3), 16)).toBeGreaterThan(parseInt(amber.slice(5, 7), 16));
    expect(day.reach).toBe(1);
    expect(night.reach).toBeLessThan(0.6);
    // (the sun is still said, under the horizon: the moons and rings are lit from there)
    expect(night.sun.h).toBeCloseTo(-0.8, 6);
    expect(night.halo).toBe('#000000');
  });

  it('warms the horizon under a low sun, and reddens the sun', () => {
    const noon = skyLookOf(weathered(at(0.9), { kind: 'none', amount: 0 }), { star: STAR });
    const low = skyLookOf(weathered(at(0.04), { kind: 'none', amount: 0 }), { star: STAR });
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const warmth = (hex) => rgb(hex)[0] - rgb(hex)[2];
    expect(warmth(low.low)).toBeGreaterThan(warmth(noon.low) + 20);
    expect(warmth(low.sun.colour)).toBeGreaterThan(warmth(noon.sun.colour) + 40);
    expect(lum(low.halo)).toBeGreaterThan(lum(noon.halo));
    // (the light never comes from under the ground)
    expect(low.light.dir[1]).toBeGreaterThan(0.06);
  });

  it('takes its sun’s colour from its star', () => {
    const blue = skyLookOf(at(0.8), { star: { color: '#9bb0ff', size: 400 } });
    const red = skyLookOf(at(0.8), { star: { color: '#ffb56c', size: 80 } });
    expect(blue.sun.colour).toBe('#9bb0ff');
    expect(red.sun.colour).toBe('#ffb56c');
    expect(blue.sun.size).toBeGreaterThan(red.sun.size);
    expect(blue.light.colour).not.toBe(red.light.colour);
  });

  it('partly adapts to the incident flux and preserves stellar colour in linear light', () => {
    const clear = weathered(at(1), { kind: 'none' }, { clouds: 0, haze: 0 });
    const under = (flux, spectral = 'G') => {
      const astra = { ...clear.astra, air: 0, flux };
      return skyLookOf({ ...clear, astra }, { star: { ...STAR, class: spectral } });
    };
    const power = ({ light }) => luma(linearOf(light.colour)) * light.strength / LIGHT.sun;
    const levels = [1e-14, .25, 1, 4, 1e12].map(flux => power(under(flux)));
    expect(levels[2]).toBeCloseTo(1, 9);
    expect(levels[0]).toBeGreaterThan(2 ** -.77);
    expect(levels[4]).toBeLessThan(2 ** .77);
    expect(levels.slice(1).every((v,i) => v > levels[i])).toBe(true);
    const blue = under(1, 'O'), red = under(1, 'M');
    for (const sky of [blue, red]) expect(power(sky)).toBeCloseTo(1, 2);
    const warmth = ({ light }) => {
      const [r,,b] = linearOf(light.colour);
      return r - b;
    };
    expect(warmth(red)).toBeGreaterThan(0);
    expect(warmth(blue)).toBeLessThan(0);
    expect(red.clouds.lit).not.toBe(blue.clouds.lit);
  });

  it('attenuates a low sun through the local column and leaves the night floor alone', () => {
    const sky = (h, air, flux) => {
      const astra = { ...spec.astra, air, ray: [.05, .12, .27], haze: 0, flux };
      return skyLookOf({ ...at(h), astra }, { star: STAR });
    };
    const throughAir = sky(.22, .012, 1).light;
    const vacuum = sky(.22, 0, 1).light;
    const watts = (light) => linearOf(light.colour).map(c => c * light.strength);
    const transmitted = watts(throughAir).map((c,i) => c / watts(vacuum)[i]);
    expect(transmitted[2]).toBeLessThan(transmitted[1]);
    expect(transmitted[1]).toBeLessThan(transmitted[0]);
    expect(transmitted[0]).toBeLessThan(1);
    expect(sky(-.6, .012, 1e-9).light).toEqual(sky(-.6, .012, 1e9).light);
  });

  it('hangs a binary’s other stars beside its sun, each its own colour and size, and none without', () => {
    const companions = [
      { color: '#ffd2a1', angle: 0.3, side: 1, k: 0.25 },
      { color: '#e8f0ff', angle: 0.6, side: -1, k: 0.01 },
      { color: '#ffffff', angle: 0.1, side: 1, k: 0.5 },
    ];
    for (const h of [0.8, 0.05, 0.999]) {
      const look = skyLookOf(at(h), { star: { ...STAR, companions } });
      // (two at most, a trinary's)
      expect(look.companions).toHaveLength(2);
      look.companions.forEach((c, i) => {
        const off = Math.acos(Math.min(1, c.dir[0] * look.sun.dir[0] + c.dir[1] * look.sun.dir[1] + c.dir[2] * look.sun.dir[2]));
        expect(off).toBeCloseTo(companions[i].angle, 6);
        expect(Math.hypot(...c.dir)).toBeCloseTo(1, 9);
        expect(c.colour).toBe(companions[i].color);
        expect(c.glow).toBe(look.sun.glow);
      });
      // (one each way along the one arc through the sun)
      const [a, b] = look.companions.map((c) => c.dir);
      expect(Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))).toBeCloseTo(0.9, 6);
      expect(look.companions[0].size).toBeCloseTo(look.sun.size * 0.25, 9);
      expect(look.companions[1].size).toBeGreaterThan(look.sun.size * 0.01); // (a point at the least)
    }
    expect(skyLookOf(at(0.8), { star: STAR }).companions).toEqual([]);
    expect(skyLookOf(at(0.8), { star: null }).companions).toEqual([]);
  });

  it('hangs the world’s own moons where they are known, in the places its sky gives them', () => {
    const seeded = skyLookOf({ ...at(-0.8), sky: { ...spec.sky, moons: 3 } }, { star: STAR });
    const seen = [
      { colour: '#8c7590', size: 0.3, planet: true },
      { colour: '#5e5747', size: 0.05 },
    ];
    const own = skyLookOf({ ...at(-0.8), sky: { ...spec.sky, moons: 3 } }, { star: STAR, moons: seen });
    expect(own.moons.map((m) => [m.colour, m.size])).toEqual(seen.map((m) => [m.colour, m.size]));
    // (its planet high overhead; a moon where the seeded sky puts its second)
    expect(Math.asin(own.moons[0].dir[1])).toBeGreaterThan((55 * Math.PI) / 180 - 1e-9);
    expect(own.moons[1].dir).toEqual(seeded.moons[1].dir);
    // (none known: none; nothing known: the sky's own count, in its rock's colour)
    expect(skyLookOf(at(-0.8), { star: STAR, moons: [] }).moons).toEqual([]);
    expect(seeded.moons).toHaveLength(3);
    expect(seeded.moons[0].colour).toBe(spec.palette.rock);
  });

  it('lights the ground a little from the brightest companion over the horizon, in its colour', () => {
    const companions = [
      { color: '#ffd2a1', angle: 0.3, side: 1, k: 0.25 },
      { color: '#e8f0ff', angle: 0.2, side: -1, k: 0.1 },
    ];
    const look = skyLookOf(weathered(at(0.8), { kind: 'none', amount: 0 }, { clouds: 0.2, haze: 0 }), { star: { ...STAR, companions } });
    const { second } = look.light;
    expect(second.dir).toEqual(look.companions[0].dir);
    expect(second.colour).toBe('#ffd2a1');
    // (a smaller sun: well under the day's own)
    expect(second.strength).toBeGreaterThan(0.1);
    expect(second.strength).toBeLessThan(look.light.strength * 0.4);
    // (under rain, less of it comes through)
    const rain = skyLookOf(weathered(at(0.8), { kind: 'rain', amount: 1 }, { clouds: 0.2, haze: 0 }), { star: { ...STAR, companions } });
    expect(rain.light.second.strength).toBeLessThan(second.strength);
    // (all of them under the horizon, at night: none)
    expect(skyLookOf(at(-0.8), { star: { ...STAR, companions } }).light.second).toBeNull();
    expect(skyLookOf(at(0.8), { star: STAR }).light.second).toBeNull();
  });

  it('closes the sky over under rain and snow, and fills the air with dust and ash', () => {
    const clear = skyLookOf(weathered(at(0.8), { kind: 'none', amount: 0 }, { clouds: 0.2, haze: 0 }), { star: STAR });
    const rain = skyLookOf(weathered(at(0.8), { kind: 'rain', amount: 1 }, { clouds: 0.2, haze: 0 }), { star: STAR });
    const dust = skyLookOf(weathered(at(0.8), { kind: 'dust', amount: 1 }, { clouds: 0.2, haze: 0 }), { star: STAR });
    expect(clear.clouds.cover).toBeCloseTo(0.2, 9);
    expect(rain.clouds.cover).toBeGreaterThan(0.8);
    expect(rain.light.strength).toBeLessThan(clear.light.strength * 0.7);
    expect(rain.sun.glow).toBeLessThan(clear.sun.glow);
    expect([clear.murk, rain.murk]).toEqual([0, 0]);
    expect(dust.murk).toBeGreaterThan(0.8);
    expect(dust.sun.glow).toBeLessThan(clear.sun.glow);
  });

  it('has no day on a rogue world: no sun, the stars out', () => {
    const look = skyLookOf(at(1), { star: null });
    expect(look.sun).toBe(null);
    expect(look.hour.night).toBe(1);
    expect(look.stars).toBeGreaterThan(0.4);
    expect(look.light.strength).toBeGreaterThan(0.2);
  });

  it('opens the night’s light to a dark ground, and never past the day’s', () => {
    const snow = { ...at(-0.8), palette: { ...spec.palette, low: '#dfe8f2', high: '#ffffff' } };
    const basalt = { ...at(-0.8), type: 'lava', palette: { ...spec.palette, low: '#060405', high: '#35272e', accent: '#ff411a' } };
    const a = skyLookOf(snow, { star: STAR });
    const b = skyLookOf(basalt, { star: STAR });
    expect(a.light.skyStrength).toBeCloseTo(0.2, 6);
    expect(b.light.skyStrength).toBeGreaterThan(a.light.skyStrength * 4);
    expect(b.light.skyStrength).toBeLessThanOrEqual(LIGHT.sky);
    // (a lava world's night is lit from below: redder along the horizon than the same sky over snow)
    const red = (hex) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);
    expect(red(b.low)).toBeGreaterThan(red(a.low) + 10);
  });

  it('hangs the same moons and rings whatever the hour', () => {
    const ringed = { ...spec, sky: { ...spec.sky, rings: true, moons: 2 } };
    const a = skyLookOf(chartedAt(ringed, at(0.8).round.at), { star: STAR });
    const b = skyLookOf(chartedAt(ringed, at(-0.8).round.at), { star: STAR });
    expect(a.moons).toEqual(skyOf(ringed).moons);
    expect(b.moons).toEqual(a.moons);
    expect(b.rings).toEqual(a.rings);
    expect(len(a.band)).toBeCloseTo(1, 9);
    expect(b.band).toEqual(a.band);
  });

  it('turns the day: the spot under the sun goes round the pole once a period and comes back', () => {
    const { period } = dayOf(spec);
    expect(period).toBeGreaterThanOrEqual(DAY.base * DAY.least);
    expect(period).toBeLessThanOrEqual(DAY.base * DAY.most);
    const noon = noonOf(spec);
    expect(noonAt(spec, 0)).toEqual(noon);
    for (const t of [1, period / 7, period / 2, period * 0.9]) {
      const now = noonAt(spec, t);
      // (a unit way still, at the same latitude: it only goes round the pole)
      expect(len(now)).toBeCloseTo(1, 12);
      expect(now[1]).toBeCloseTo(noon[1], 12);
    }
    noonAt(spec, period).forEach((v, i) => expect(v).toBeCloseTo(noon[i], 9));
    // half a day on, it is the far side's turn
    const half = noonAt(spec, period / 2);
    expect(half[0]).toBeCloseTo(-noon[0], 9);
    expect(half[2]).toBeCloseTo(-noon[2], 9);
    // a world locked to its star, a rogue's ground and an authored one never turn
    expect(dayOf({ ...spec, astra: { ...spec.astra, locked: true } }).period).toBe(Infinity);
    expect(dayOf(planetSpecOf('hoth')).period).toBe(Infinity);
    expect(noonAt({ ...spec, astra: { ...spec.astra, locked: true } }, 999)).toEqual(noon);
  });

  it('moves the sun across the sky with the day, and the look with it', () => {
    const { period } = dayOf(spec);
    const heights = [];
    for (let i = 0; i < 48; i++) heights.push(sunOver(spec, noonAt(spec, (i * period) / 48)).h);
    // (the sun goes up and comes down once: its height changes sign twice round the day, or never at a pole)
    let crossings = 0;
    for (let i = 0; i < 48; i++) if (heights[i] >= 0 !== heights[(i + 1) % 48] >= 0) crossings++;
    expect([0, 2]).toContain(crossings);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.2);
    // the look asked at another hour is that hour's
    const early = skyLookOf(spec, { star: STAR, noon: noonAt(spec, 0) });
    const late = skyLookOf(spec, { star: STAR, noon: noonAt(spec, period / 2) });
    expect(early.sun.h).not.toBeCloseTo(late.sun.h, 3);
    expect(skyLookOf(spec, { star: STAR })).toEqual(early);
  });

  it('finds the two ways the sun is low in, and shares a sun between them', () => {
    const ways = sunWays(spec);
    for (const w of ways) expect(Math.hypot(...w)).toBeCloseTo(1, 9);
    const { period } = dayOf(spec);
    // at its rising the sun is in the first way, at its setting in the second
    let rise = null, set = null, last = sunOver(spec, noonAt(spec, 0));
    for (let i = 1; i <= 96; i++) {
      const now = sunOver(spec, noonAt(spec, (i * period) / 96));
      if (last.h < 0 && now.h >= 0) rise = now;
      if (last.h >= 0 && now.h < 0) set = last;
      last = now;
    }
    if (rise && set) {
      expect(wayShare(rise.dir, ways)).toBeLessThan(0.5);
      expect(wayShare(set.dir, ways)).toBeGreaterThan(0.5);
    }
    // always a share, and half of each straight overhead
    expect(wayShare([0, 1, 0], ways)).toBe(0.5);
    for (let a = 0; a < 7; a += 0.3) {
      const k = wayShare([Math.cos(a), 0.3, Math.sin(a)], ways);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
    }
    // a world that never turns has one way, its sun's own
    const still = { ...spec, astra: { ...spec.astra, locked: true } };
    const [a, b] = sunWays(still);
    expect(a).toEqual(b);
  });
});

describe('noonUnder', () => {
  it('is sunOver turned back: the spot under a sun put back under that sun', async () => {
    const { noonUnder, sunOver } = await import('./skyLook');
    const spec = { round: { at: [0.3, 0.8, -0.52], radius: 6e6, arrival: [4200, -1300] } };
    for (const noon of [[1, 0, 0], [0.2, 0.9, 0.4], [-0.5, -0.1, 0.86]]) {
      const n = Math.hypot(...noon);
      const want = noon.map((v) => v / n);
      const back = noonUnder(spec, sunOver(spec, want).dir);
      back.forEach((v, i) => expect(v).toBeCloseTo(want[i], 9));
    }
  });
});
