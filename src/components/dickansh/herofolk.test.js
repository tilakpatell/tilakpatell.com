import { describe, expect, it } from 'vitest';
import { createFolk } from './herofolk';

const tris = (folk) => {
  let n = 0;
  folk.group.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const g = o.geometry;
    n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * o.count;
  });
  return n;
};

describe('the party’s people', () => {
  it('draws the same people, a part of the body a draw, in about half the triangles when coarse', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ x: i, z: 0, kind: 'disco', seed: i, hold: i === 3 ? 'dhol' : i === 5 ? 'camera' : null }));
    const fine = createFolk(rows);
    const coarse = createFolk(rows, { coarse: true });
    const draws = (f) => f.group.children.filter((o) => o.isInstancedMesh).length;
    expect(draws(coarse)).toBe(draws(fine));
    expect(tris(coarse)).toBeLessThan(tris(fine) * 0.6);
    fine.dispose();
    coarse.dispose();
  });
});
