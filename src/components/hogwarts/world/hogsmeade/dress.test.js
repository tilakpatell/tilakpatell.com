import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBuckets } from './buckets';
import { display, lantern, snowSlab } from './dress';
import { KIND } from './lettering';

const mats = () => new Proxy({}, { get: (t, k) => (t[k] ??= new THREE.MeshBasicMaterial()) });
const built = (fn) => {
  const bk = createBuckets();
  const M = mats();
  const out = fn(bk.frame(), M);
  const group = new THREE.Group();
  const stats = bk.build(group, { shadows: false });
  const box = new THREE.Box3().setFromObject(group);
  bk.dispose();
  return { ...stats, box, M, out };
};
const bay = { x: 0, w: 2.2, y0: 0.7, h: 1.9, back: 3, depth: 0.48 };

describe('what the village’s shops show', () => {
  it('builds every shop’s window out of things, inside the bay, on a budget', () => {
    for (const id of Object.keys(KIND)) {
      const b = built((F, M) => display(F, M, { id, ...bay, seed: id.length }));
      // (things on shelves, not a picture: more than the wall, the floor and the glass)
      expect(b.triangles, id).toBeGreaterThan(300);
      expect(b.triangles, id).toBeLessThan(9000);
      expect(b.box.min.z, id).toBeGreaterThan(bay.back - 0.05);
      expect(b.box.max.z, id).toBeLessThan(bay.back + bay.depth + 0.2);
      expect(b.box.min.x, id).toBeGreaterThan(bay.x - bay.w / 2 - 0.2);
      expect(b.box.max.x, id).toBeLessThan(bay.x + bay.w / 2 + 0.2);
    }
  });

  it('shows the same window every visit, and a sparer one on a phone', () => {
    const a = built((F, M) => display(F, M, { id: 'honeydukes', ...bay, seed: 4 }));
    const b = built((F, M) => display(F, M, { id: 'honeydukes', ...bay, seed: 4 }));
    const spare = built((F, M) => display(F, M, { id: 'honeydukes', ...bay, seed: 4, spare: true }));
    expect(a.triangles).toBe(b.triangles);
    expect(spare.triangles).toBeLessThan(a.triangles * 0.7);
  });
});

describe('the lamps and the snow', () => {
  it('builds a lantern round its light', () => {
    const l = built((F, M) => lantern(F, M, 2, 3.2, 5));
    expect(l.out[0]).toBe(2);
    expect(l.out[2]).toBe(5);
    expect(l.out[1]).toBeGreaterThan(3.2);
    expect(l.out[1]).toBeLessThan(l.box.max.y);
    expect(l.triangles).toBeLessThan(600);
  });

  it('lays snow on a roof slab, down its slope, with icicles under the eave when asked', () => {
    const slab = { len: 8, L: 5, a: 0.9, at: [0, 9, 0] };
    const plain = built((F, M) => snowSlab(F, M, slab));
    const iced = built((F, M) => snowSlab(F, M, { ...slab, icicles: true, seed: 3 }));
    expect(plain.draws).toBe(1);
    expect(iced.draws).toBe(2);
    // (it starts at the ridge and falls with the slab: its foot L·sin(a) below, and the icicles under that)
    expect(plain.box.max.y).toBeGreaterThan(9);
    expect(plain.box.min.y).toBeLessThan(9 - 5 * Math.sin(0.9) + 0.4);
    expect(iced.box.min.y).toBeLessThan(plain.box.min.y);
  });
});
