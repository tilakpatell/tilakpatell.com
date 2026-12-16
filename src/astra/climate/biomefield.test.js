import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BIOMES, biomeAt, standAt } from './biomefield.js';

// Real places' climate normals (°C: year, warmest month, coldest; mm a year; dry months by Köppen's P < 2T).
const PLACES = {
  rainforest: { place: 'Manaus', tMean: 27.4, tWarm: 28.6, tCold: 26.6, precip: 2300, dry: 1, h: 90 },
  savanna: { place: 'Kano', tMean: 26.5, tWarm: 31, tCold: 22, precip: 870, dry: 7, h: 480 },
  desert: { place: 'Riyadh', tMean: 26.6, tWarm: 36, tCold: 15, precip: 100, dry: 12, h: 610 },
  grassland: { place: 'Denver', tMean: 10.4, tWarm: 23.2, tCold: -0.8, precip: 390, dry: 2, h: 1610 },
  temperate: { place: 'Freiburg', tMean: 11, tWarm: 19.5, tCold: 2, precip: 950, dry: 0, h: 280 },
  boreal: { place: 'Yellowknife', tMean: -4.3, tWarm: 17, tCold: -25.6, precip: 290, dry: 0, h: 200 },
  tundra: { place: 'Utqiaġvik', tMean: -11, tWarm: 4.7, tCold: -25, precip: 140, dry: 0, h: 10 },
  alpine: { place: 'Jungfraujoch', tMean: -7.5, tWarm: 1.5, tCold: -14, precip: 1800, dry: 0, h: 3500 },
  ice: { place: 'Summit Camp', tMean: -30, tWarm: -10, tCold: -42, precip: 250, dry: 0, h: 3200 },
};

describe('biomefield', () => {
  it('decides nothing with an inexact function', () => {
    const code = readFileSync(new URL('./biomefield.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan|exp|pow|log|cbrt|hypot)|\*\*/);
  });

  for (const [id, c] of Object.entries(PLACES)) {
    it(`calls ${c.place}’s climate ${id}`, () => {
      const b = biomeAt({ ...c, lapse: 6.5 });
      expect(b.id).toBe(id);
      const sum = BIOMES.reduce((s, k) => s + b.w[k], 0);
      expect(sum).toBeCloseTo(1, 9);
    });
  }

  it('grows trees where it should, and only there', () => {
    const forest = biomeAt({ ...PLACES.temperate, lapse: 6.5 });
    const rain = biomeAt({ ...PLACES.rainforest, lapse: 6.5 });
    const boreal = biomeAt({ ...PLACES.boreal, lapse: 6.5 });
    const desert = biomeAt({ ...PLACES.desert, lapse: 6.5 });
    const tundra = biomeAt({ ...PLACES.tundra, lapse: 6.5 });
    expect(rain.canopy).toBeGreaterThan(0.85);
    expect(rain.treeHeight).toBeGreaterThan(30);
    expect(forest.canopy).toBeGreaterThan(0.6);
    expect(boreal.stems).toBeGreaterThan(forest.stems);
    expect(boreal.treeHeight).toBeLessThan(forest.treeHeight);
    expect(desert.canopy).toBe(0);
    expect(tundra.canopy).toBe(0);
    expect(biomeAt({ ...PLACES.savanna, lapse: 6.5 }).grassHeight).toBeGreaterThan(0.6);
  });

  it('puts the treeline where the warmest month falls to 10 °C, and thins the trees toward it', () => {
    const b = biomeAt({ ...PLACES.temperate, lapse: 6.5 });
    expect(b.treeline).toBeCloseTo(280 + (19.5 - 10) / 6.5 * 1000, 6);
    const up = (dz) => { const d = 6.5 * dz / 1000; return biomeAt({ ...PLACES.temperate, tMean: 11 - d, tWarm: 19.5 - d, tCold: 2 - d, h: 280 + dz, lapse: 6.5 }); };
    const below = up(900), near = up(1250), above = up(1900);
    expect(below.canopy).toBeGreaterThan(near.canopy);
    expect(near.canopy).toBeGreaterThan(above.canopy);
    expect(near.treeHeight).toBeLessThan(below.treeHeight);
    expect(above.canopy).toBe(0);
    expect(above.id).toBe('alpine');
  });

  it('blends across an ecotone instead of a line', () => {
    let last = null, jumps = 0;
    for (let p = 150; p <= 1100; p += 25) {
      const b = biomeAt({ tMean: 10, tWarm: 19, tCold: 1, precip: p, dry: 1, h: 300, lapse: 6.5 });
      if (last !== null && Math.abs(b.canopy - last) > 0.12) jumps++;
      last = b.canopy;
    }
    expect(jumps).toBe(0);
  });

  it('clears no forest on steep cliffs, and none on flat ground for steepness', () => {
    const c = { ...PLACES.temperate, lapse: 6.5 };
    expect(biomeAt(c, { slope: 50 }).canopy).toBe(0);
    expect(biomeAt(c, { slope: 5 }).canopy).toBeCloseTo(biomeAt(c, { slope: 0 }).canopy, 9);
  });

  it('cuts stands and clearings whose share of the land is the canopy asked', () => {
    let s = 9;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 * 2 - 1; };
    for (const canopy of [0.2, 0.5, 0.85]) {
      let sum = 0, edges = 0;
      const N = 20000;
      for (let i = 0; i < N; i++) { const st = standAt(rnd(), rnd(), rnd(), 6000, 3, canopy); sum += st.cover; edges += st.edge > 0.5 ? 1 : 0; }
      expect(sum / N).toBeCloseTo(canopy, 1);
      expect(edges / N).toBeGreaterThan(0.005);
    }
    expect(standAt(0.3, 0.4, 0.5, 6000, 3, 0.6)).toEqual(standAt(0.3, 0.4, 0.5, 6000, 3, 0.6));
  });
});
