import { describe, expect, it } from 'vitest';
import { MAJOR, REGION_KINDS, REGION_SIZE, generatedRegion, isMajor, majorOf, regionBlock } from './regions';

describe('the Expanse’s regions', () => {
  it('groups sectors 3 × 3 on the level, every height alike', () => {
    expect(REGION_SIZE).toBe(3);
    expect(regionBlock([0, 0, 0])).toEqual([0, 0]);
    expect(regionBlock([2, 5, 2])).toEqual([0, 0]);
    expect(regionBlock([3, 0, -1])).toEqual([1, -1]);
    expect(generatedRegion([4, 0, 4])).toEqual(generatedRegion([5, -7, 3]));
  });

  it('is the same region every time, and different regions differ', () => {
    expect(generatedRegion([30, 0, -12])).toEqual(generatedRegion([30, 0, -12]));
    const ids = new Set();
    const feels = new Set();
    for (let x = -20; x <= 20; x++)
      for (let z = -20; z <= 20; z++) {
        const r = generatedRegion([x * 3, 0, z * 3]);
        ids.add(r.id);
        feels.add(`${r.kind} ${r.danger} ${r.richness}`);
      }
    expect(ids.size).toBe(41 * 41);
    expect(feels.size).toBeGreaterThan(800);
  });

  it('has every kind, the Quiet most and the forges fewest', () => {
    const count = Object.fromEntries(REGION_KINDS.map((k) => [k.id, 0]));
    for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) count[generatedRegion([x * 3, 0, z * 3]).kind]++;
    for (const k of REGION_KINDS) expect(count[k.id], k.id).toBeGreaterThan(0);
    expect(count.deep).toBeGreaterThan(count.forge * 3);
    const r = generatedRegion([9, 0, 9]);
    expect(r.id).toBe('R:3,3');
  });

  // (the Expanse goes on for ever: a name on every stretch of it was a page of titles)
  it('names only the major areas: one region in each block, for what it is', () => {
    const n = MAJOR.block;
    let named = 0;
    let all = 0;
    for (let bx = -8; bx < 8; bx++)
      for (let bz = -8; bz < 8; bz++) {
        const inBlock = [];
        for (let dx = 0; dx < n; dx++)
          for (let dz = 0; dz < n; dz++) {
            const r = generatedRegion([(bx * n + dx) * 3, 0, (bz * n + dz) * 3]);
            all++;
            if (r.name) inBlock.push(r);
          }
        expect(inBlock.length, `${bx},${bz}`).toBe(1);
        named++;
        const [r] = inBlock;
        expect(r.name).toMatch(new RegExp(`^The [A-Z][a-z]+ ${REGION_KINDS.find((k) => k.id === r.kind).noun}$`));
        const [, rx, rz] = /^R:(-?\d+),(-?\d+)$/.exec(r.id).map(Number);
        expect(isMajor(rx, rz)).toBe(true);
        expect(majorOf(1, bx, bz)).toEqual([rx, rz]);
      }
    expect(named / all).toBeCloseTo(1 / (n * n), 12); // (one in thirty-six)
    expect(generatedRegion([9, 0, 9])).toEqual(generatedRegion([10, 4, 11])); // (its name too, the same from every sector of it)
  });

  it('names what stands out: a forge, a haven or a graveyard far more often than a stretch of the Quiet', () => {
    const by = Object.fromEntries(REGION_KINDS.map((k) => [k.id, { all: 0, named: 0 }]));
    for (let x = -90; x < 90; x++)
      for (let z = -90; z < 90; z++) {
        const r = generatedRegion([x * 3, 0, z * 3]);
        by[r.kind].all++;
        if (r.name) by[r.kind].named++;
      }
    const share = (id) => by[id].named / by[id].all;
    expect(share('forge')).toBeGreaterThan(share('deep') * 4);
    expect(share('haven')).toBeGreaterThan(share('ice') * 1.5);
    expect(share('grave')).toBeGreaterThan(share('ice'));
    expect(share('ice')).toBeGreaterThan(share('deep'));
    // (and no kind is left out: the Quiet has a name now and then)
    expect(share('deep')).toBeGreaterThan(0);
  });

  it('names fewer from further out, each still a major area close in', () => {
    for (const span of [2, 4, 16, 256]) {
      for (const [i, j] of [[0, 0], [-1, 0], [3, -7], [-12, 5]]) {
        const [rx, rz] = majorOf(span, i, j);
        expect(majorOf(span, i, j)).toEqual([rx, rz]); // (the same every time)
        expect(isMajor(rx, rz), `${span} ${i},${j}`).toBe(true);
        // (inside the block it stands for)
        const side = span * MAJOR.block;
        expect(Math.floor(rx / side)).toBe(i);
        expect(Math.floor(rz / side)).toBe(j);
        expect(generatedRegion([rx * 3, 0, rz * 3]).name).toBeTruthy();
      }
    }
    expect(majorOf(3, 1, 1)).toEqual(majorOf(2, 1, 1)); // (a span that's no power of two: the one under it)
  });

  it('holds danger and richness to 0 … 1, more of both further out', () => {
    const mean = (ring, key) => {
      let s = 0;
      let n = 0;
      for (let i = -ring; i <= ring; i++) for (const [x, z] of [[i, ring], [i, -ring], [ring, i], [-ring, i]]) (s += generatedRegion([x * 3, 0, z * 3])[key]), n++;
      return s / n;
    };
    for (let x = -30; x <= 30; x += 3)
      for (let z = -30; z <= 30; z += 3) {
        const r = generatedRegion([x * 3, 0, z * 3]);
        for (const v of [r.danger, r.richness]) expect(v >= 0 && v <= 1).toBe(true);
      }
    expect(mean(20, 'danger')).toBeGreaterThan(mean(2, 'danger'));
    expect(mean(20, 'richness')).toBeGreaterThan(mean(2, 'richness'));
  });
});
