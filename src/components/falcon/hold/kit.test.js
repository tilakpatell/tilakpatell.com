import { describe, expect, it } from 'vitest';
import { SEED, createKit, place, seeded } from './kit';

describe('the hold’s seeded numbers', () => {
  it('are the same run every time, between 0 and 1', () => {
    const a = seeded();
    const b = seeded(SEED);
    const run = Array.from({ length: 200 }, () => a());
    expect(run).toEqual(Array.from({ length: 200 }, () => b()));
    expect(run[0]).toBe(((1664525 * SEED + 1013904223) >>> 0) / 4294967296);
    expect(Math.min(...run)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...run)).toBeLessThan(1);
    expect(new Set(run).size).toBe(200);
  });
});

describe('the hold’s kit', () => {
  it('puts a piece where at() stands, turned with it', () => {
    const k = createKit({ bake: true });
    const m = k.mat(0xffffff);
    k.at(2, 0, 0, Math.PI / 2, () => k.box(m, 1, 0, 0, 0.1, 0.1, 0.1));
    const g = k.batches.get(m)[0];
    g.computeBoundingBox();
    // a quarter turn about Y takes local +X to world −Z
    expect(g.boundingBox.min.x).toBeCloseTo(1.95, 5);
    expect(g.boundingBox.max.z).toBeCloseTo(-0.95, 5);
    // and at() leaves the space as it found it
    k.box(m, 0, 0, 0, 0.1, 0.1, 0.1);
    const back = k.batches.get(m)[1];
    back.computeBoundingBox();
    expect(back.boundingBox.max.x).toBeCloseTo(0.05, 5);
  });

  it('batches by finish, in the order each is first used, with every piece indexed', () => {
    const k = createKit({ bake: true });
    const [a, b] = [k.mat(0x111111), k.mat(0x222222)];
    k.cyl(b, 0, 0, 0, 0.1, 1);
    k.box(a, 0, 0, 0, 1, 1, 1);
    k.ring(b, 0, 0, 0, 1, 0.05);
    k.wire(a, 0.02, [[0, 0, 0], [0, 1, 0], [1, 1, 0]]);
    expect([...k.batches.keys()]).toEqual([b, a]);
    expect(k.batches.get(b)).toHaveLength(2);
    for (const list of k.batches.values()) for (const g of list) expect(g.index).toBeTruthy();
  });

  it('draws two random numbers for a mapped piece’s corner of its scan, and none for a plain one', () => {
    const k = createKit({ bake: true });
    const fresh = seeded();
    k.box(k.mat(0x333333), 0, 0, 0, 1, 1, 1);
    expect(k.rnd()).toBe(fresh());
    const plate = {};
    k.plate = plate;
    const mapped = k.mat(0xffffff);
    mapped.map = plate;
    k.box(mapped, 0, 0, 0, 1.75, 1.75, 0.1);
    fresh();
    fresh();
    expect(k.rnd()).toBe(fresh());
    // a plate repeats every 1.75 m: a 1.75 m piece spans one whole repeat
    const uv = k.batches.get(mapped)[0].attributes.uv;
    const us = [...Array(uv.count)].map((_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(1, 5);
  });

  it('counts a light where it stands and a lens in the order made', () => {
    const k = createKit({ bake: true });
    const first = k.glow(0xffffff, 6);
    const second = k.glow(0xff0000, 2);
    expect(k.emissives).toEqual([first, second]);
    k.at(1, 2, 3, 0, () => k.illuminate(0, 0, 1, 0xffffff, 2, 3));
    expect(k.lights[0].position.toArray()).toEqual([1, 2, 4]);
    expect(k.scene.children).toContain(k.lights[0]);
  });

  it('makes no canvas and no sprite without a document', () => {
    const k = createKit({ bake: true });
    expect(k.canvas(64, () => { throw new Error('drawn'); })).toBe(null);
    k.halo(k.glow(0xffffff, 1), 0, 0, 0, 1, 1, 1);
    expect(k.scene.children).toHaveLength(0);
  });

  it('places by a turn about Y first', () => {
    const m = place(1, 2, 3, 0, Math.PI, 0);
    expect(m.elements[12]).toBe(1);
    expect(m.elements[0]).toBeCloseTo(-1, 6);
  });
});
