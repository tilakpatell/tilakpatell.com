import { describe, expect, it } from 'vitest';
import { CHARACTERS, FIB_512, MARK_WIDTH, ROLL, TERRAIN, groundOf, markFade } from './characters';
import { chartOf } from './sphere';
import { randomDirs } from './fixtures/generated';

const mid = ([a, b]) => (a + b) / 2;
const step4 = (dir, R, a) => chartOf(dir, R).toDir(Math.cos(a) * 4, Math.sin(a) * 4);

describe('the terrain characters', () => {
  it('are the eight the spec names', () => {
    expect(CHARACTERS).toEqual(['continents', 'archipelago', 'canyons', 'mesas', 'dunes', 'craters', 'ridges', 'plateaus']);
    expect(FIB_512).toHaveLength(512);
  });

  it.each(CHARACTERS)('%s: finite, within −190…1150 m, never more than 60 m in 4 m, at 15 km and 60 km', (kind) => {
    for (const R of [15000, 60000]) {
      const g = groundOf({ kind, sea: mid(TERRAIN[kind].sea), peaks: TERRAIN[kind].peaks[1] }, 11, R);
      for (const [i, d] of randomDirs(1000, 3).entries()) {
        const { h, land } = g(d);
        expect(Number.isFinite(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(-190);
        expect(h).toBeLessThanOrEqual(1150);
        expect(land).toBeGreaterThanOrEqual(0);
        expect(land).toBeLessThanOrEqual(1);
        expect(Math.abs(g(step4(d, R, i)).h - h), `${kind} ${R}`).toBeLessThanOrEqual(60);
      }
    }
  });

  it('puts the sea where it says: the share under 0 within 0.05 of `sea`', () => {
    for (const kind of ['continents', 'archipelago']) for (const sea of TERRAIN[kind].sea) {
      const g = groundOf({ kind, sea, peaks: mid(TERRAIN[kind].peaks) }, 5, 30000);
      const under = randomDirs(2000, 9).filter((d) => g(d).h < 0).length / 2000;
      expect(Math.abs(under - sea), `${kind} ${sea}`).toBeLessThanOrEqual(0.05);
    }
  });

  it('gives each its mark: ridges stand tall, craters dig in, dunes stay low', () => {
    const hs = (kind, peaks) => randomDirs(1500, 4).map((d) => groundOf({ kind, sea: 0.05, peaks }, 21, 25000)(d).h).sort((a, b) => a - b);
    expect(hs('ridges', 1000)[Math.floor(1500 * 0.95)]).toBeGreaterThanOrEqual(350);
    const cr = hs('craters', 200);
    expect(cr[Math.floor(1500 * 0.05)]).toBeLessThanOrEqual(cr[750] - 60);
    const du = hs('dunes', 40);
    expect(du[1499] - du[750]).toBeLessThanOrEqual(200);
  });

  it('marks its rock and its silt, each 0…1, and says how much of the hills each kind keeps', () => {
    expect(Object.keys(ROLL).sort()).toEqual([...CHARACTERS].sort());
    for (const kind of CHARACTERS) {
      const g = groundOf({ kind, sea: mid(TERRAIN[kind].sea), peaks: mid(TERRAIN[kind].peaks) }, 13, 30000);
      for (const d of randomDirs(600, 6)) {
        const { rock, sed } = g(d);
        expect(rock, kind).toBeGreaterThanOrEqual(0);
        expect(rock, kind).toBeLessThanOrEqual(1);
        expect(sed, kind).toBeGreaterThanOrEqual(0);
        expect(sed, kind).toBeLessThanOrEqual(1);
      }
    }
  });

  // the steepest of eight ways out of a point, metres a metre over 8 m
  const steep = (g, d, R) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.abs(g(chartOf(d, R).toDir(Math.cos(k * 0.785) * 8, Math.sin(k * 0.785) * 8)).h - g(d).h) / 8));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

  it.each(['mesas', 'canyons', 'craters', 'plateaus'])('%s: its rock is where the land is a wall, not where it lies flat', (kind) => {
    const R = 25000;
    const g = groundOf({ kind, sea: 0.02, peaks: TERRAIN[kind].peaks[1] }, 31, R);
    const walls = [], flats = [];
    for (const d of randomDirs(6000, 8)) {
      const { rock } = g(d);
      if (rock > 0.6) walls.push(steep(g, d, R));
      else if (rock === 0) flats.push(steep(g, d, R));
    }
    expect(walls.length, kind).toBeGreaterThan(20);
    expect(flats.length, kind).toBeGreaterThan(500);
    expect(mean(walls), kind).toBeGreaterThan(3 * mean(flats));
  });

  it('cuts valleys through its ranges that lie low and silt, under crests that are rock', () => {
    const R = 25000;
    const g = groundOf({ kind: 'ridges', sea: 0, peaks: 900 }, 9, R);
    const floors = [], crests = [];
    for (const d of randomDirs(8000, 2)) {
      const { h, rock, sed } = g(d);
      if (sed > 0.8) floors.push(h);
      if (rock > 0.5) crests.push(h);
    }
    expect(floors.length).toBeGreaterThan(40);
    expect(crests.length).toBeGreaterThan(40);
    floors.sort((a, b) => a - b);
    crests.sort((a, b) => a - b);
    // (nine valley floors in ten lie under nine crests in ten, by 150 m and more at the middle)
    expect(floors[Math.floor(floors.length * 0.9)]).toBeLessThan(crests[Math.floor(crests.length * 0.1)]);
    expect(crests[crests.length >> 1] - floors[floors.length >> 1]).toBeGreaterThan(150);
  });

  it('drains: a through valley’s floor falls only as its range does', () => {
    // over the land's own lift (the same seed with no peaks), every silted floor stands an eighth
    // of the range's height at most, wherever the crests beside it reach: along a floor nothing
    // rises but the range itself
    const R = 25000;
    const peaks = 900;
    const g = groundOf({ kind: 'ridges', sea: 0, peaks }, 9, R);
    const bare = groundOf({ kind: 'ridges', sea: 0, peaks: 0 }, 9, R);
    let floors = 0;
    for (const d of randomDirs(8000, 5)) {
      const { h, sed } = g(d);
      if (sed <= 0.99) continue;
      floors++;
      expect(h - bare(d).h).toBeLessThanOrEqual(peaks * 0.12);
    }
    expect(floors).toBeGreaterThan(20);
  });

  it('blows its dunes one way: long backs and short slip faces, pans between', () => {
    const R = 25000;
    const g = groundOf({ kind: 'dunes', sea: 0, peaks: 50 }, 4, R);
    let gentle = 0, sharp = 0, pans = 0, n = 0;
    for (const d of randomDirs(4000, 12)) {
      const s = steep(g, d, R);
      if (g(d).sed > 0.8) pans++;
      if (s > 0.28) sharp++;
      else if (s > 0.02) gentle++;
      n++;
    }
    // (a slip face is a fifth of a dune's length: far more of the sea is back than face)
    expect(sharp).toBeGreaterThan(n * 0.01);
    expect(gentle).toBeGreaterThan(sharp * 3);
    expect(pans).toBeGreaterThan(n * 0.03);
  });

  it('rims its craters: a crest over the plain round a floor under it', () => {
    const g = groundOf({ kind: 'craters', sea: 0, peaks: 140 }, 21, 25000);
    const hs = randomDirs(4000, 7).map((d) => g(d).h).sort((a, b) => a - b);
    const median = hs[2000];
    expect(hs[Math.floor(4000 * 0.98)]).toBeGreaterThan(median + 25);
    expect(hs[Math.floor(4000 * 0.02)]).toBeLessThan(median - 60);
  });

  it('fades a mark for a sampler coarser than the mark is wide: whole down to its width, gone from four widths up', () => {
    expect(Object.keys(MARK_WIDTH).sort()).toEqual([...CHARACTERS].sort());
    for (const kind of CHARACTERS) {
      const w = MARK_WIDTH[kind];
      expect(markFade(kind, 0)).toBe(1);
      expect(markFade(kind, 8)).toBe(1);
      expect(markFade(kind, w)).toBe(1);
      expect(markFade(kind, 4 * w)).toBe(0);
      expect(markFade(kind, 100 * w)).toBe(0);
      let last = 1;
      for (let g = w; g <= 4 * w; g += w / 8) {
        const k = markFade(kind, g);
        expect(k).toBeLessThanOrEqual(last);
        last = k;
      }
    }
  });
});
