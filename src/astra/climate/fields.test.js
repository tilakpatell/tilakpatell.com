import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LIFE_FIELDS, lifeFields } from './fields.js';
import { BIOMES } from './biomefield.js';

const deg = Math.PI / 180;
const at = (lat, lon) => [Math.cos(lat * deg) * Math.cos(lon * deg), Math.sin(lat * deg), Math.cos(lat * deg) * Math.sin(lon * deg)];
const WORLD = { seed: 11, radiusKm: 6371, kelvin: 288, tilt: 23.44, gravity: 9.81 };
// One continent, 60° W to 60° E, 70° S to 70° N, 200 m up, in a sea 3 km deep.
const heightFn = (d) => (Math.abs(Math.atan2(d[2], d[0]) / deg) > 60 || Math.abs(Math.asin(d[1]) / deg) > 70 ? -3000 : 200);
const life = lifeFields(WORLD, heightFn, { face: 48 });

describe('climate fields for the engine', () => {
  it('decides nothing with an inexact function', () => {
    const code = readFileSync(new URL('./fields.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|exp|pow|log|cbrt|hypot)|\*\*/);
  });

  it('fills every field it names, and the biome weights sum to one', () => {
    const out = life.fieldsFn(at(48, -40), 2);
    expect(Object.keys(out).sort()).toEqual([...LIFE_FIELDS].sort());
    for (const n of LIFE_FIELDS) expect(Number.isFinite(out[n])).toBe(true);
    expect(BIOMES.reduce((s, b) => s + out[`w_${b}`], 0)).toBeCloseTo(1, 9);
    expect(BIOMES[out.biome]).toBeDefined();
  });

  it('gives the same numbers for the same place, whatever order the chunks ask in', () => {
    const a = at(12, 20), b = at(-35, -10);
    const first = [life.fieldsFn(a, 8), life.fieldsFn(b, 8)];
    const again = lifeFields(WORLD, heightFn, { face: 48 });
    expect(again.fieldsFn(b, 8)).toEqual(first[1]);
    expect(again.fieldsFn(a, 8)).toEqual(first[0]);
  });

  it('is the same forest at every level: the fine stands average to what a coarse vertex carries', () => {
    // a patch 3 km across in a temperate forest, sampled finely, against the same patch at a 1 km footprint
    const base = at(48, -50), e = [-Math.sin(-50 * deg), 0, Math.cos(-50 * deg)];
    const north = [-Math.sin(48 * deg) * Math.cos(-50 * deg), Math.cos(48 * deg), -Math.sin(48 * deg) * Math.sin(-50 * deg)];
    let fine = 0, n = 0;
    const coarse = life.fieldsFn(base, 1000);
    for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) {
      const s = 1.5 / 6371 * (i / 40), t = 1.5 / 6371 * (j / 40);
      const d = [base[0] + s * e[0] + t * north[0], base[1] + s * e[1] + t * north[1], base[2] + s * e[2] + t * north[2]];
      const l = Math.hypot(...d);
      fine += life.fieldsFn(d.map((v) => v / l), 2).canopy; n++;
    }
    expect(coarse.canopy).toBe(coarse.canopyMean);
    expect(coarse.canopyMean).toBeGreaterThan(0.4);
    expect(fine / n).toBeGreaterThan(coarse.canopyMean - 0.15);
    expect(fine / n).toBeLessThan(coarse.canopyMean + 0.15);
  });

  it('opens meadows in the clearings and keeps the sea bare', () => {
    let clearing = null, stand = null;
    const base = at(48, -50);
    for (let k = 0; k < 4000 && !(clearing && stand); k++) {
      const d = [base[0] + (k % 63) * 2e-5, base[1] + Math.floor(k / 63) * 2e-5, base[2]];
      const l = Math.hypot(...d), o = life.fieldsFn(d.map((v) => v / l), 2);
      if (o.canopy < 0.05 && !clearing) clearing = o;
      if (o.canopy > 0.95 && !stand) stand = o;
    }
    expect(clearing && stand).toBeTruthy();
    expect(clearing.grass).toBeGreaterThan(stand.grass);
    const sea = life.fieldsFn(at(0, 150), 2);
    expect(sea.canopy + sea.grass + sea.shrub + sea.stems).toBe(0);
  });

  it('spreads a savanna’s trees one by one, never in stands with wide clearings', () => {
    const base = at(13, -20);
    let lo = 1, hi = 0, n = 0;
    for (let k = 0; k < 400; k++) {
      const d = [base[0] + (k % 20) * 3e-5, base[1] + Math.floor(k / 20) * 3e-5, base[2]];
      const l = Math.hypot(...d), o = life.fieldsFn(d.map((v) => v / l), 2);
      if (o.w_savanna < 0.5) continue;
      n++; lo = Math.min(lo, o.canopy); hi = Math.max(hi, o.canopy);
    }
    expect(n).toBeGreaterThan(100);
    expect(hi - lo).toBeLessThan(0.05);
    expect(lo).toBeGreaterThan(0.05);
  });

  it('knows a desert from a rainforest and frost from none', () => {
    const desert = life.fieldsFn(at(26, 20), 2), rain = life.fieldsFn(at(1, -40), 2), cold = life.fieldsFn(at(66, 0), 2);
    expect(desert.canopyMean).toBeLessThan(0.05);
    expect(desert.wet).toBeLessThan(0.15);
    expect(rain.canopyMean).toBeGreaterThan(0.6);
    expect(rain.frost).toBe(0);
    expect(cold.frost).toBeGreaterThan(0.3);
  });
});
