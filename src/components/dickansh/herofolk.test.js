import { describe, expect, it } from 'vitest';
import { DRUMMER, TROUPE, guestOf } from './herodress';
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

  it('dresses people as the video has them, each piece one draw for all who wear it, coarse too', () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => ({ x: i, z: 0, kind: 'wave', seed: i, hold: 'flag', ...TROUPE })),
      { x: 0, z: 2, kind: 'dhol', seed: 1, hold: 'dhol', ...DRUMMER },
      ...Array.from({ length: 20 }, (_, i) => ({ x: i, z: 4, kind: 'disco', seed: i, ...guestOf(i) })),
    ];
    const fine = createFolk(rows);
    const coarse = createFolk(rows, { coarse: true });
    const meshes = (f) => f.group.children.filter((o) => o.isInstancedMesh);
    expect(meshes(coarse).length).toBe(meshes(fine).length);
    expect(tris(coarse)).toBeLessThan(tris(fine) * 0.62);
    // the skirts carry each one's border and gold, and someone wears each piece
    const silks = meshes(fine).filter((o) => o.geometry.attributes.aBorder);
    expect(silks.length).toBe(3);
    for (const o of silks) expect(o.geometry.attributes.aButa.count).toBeGreaterThanOrEqual(o.count);
    const bell = silks.find((o) => o.geometry.type === 'LatheGeometry' && o.count >= 4);
    expect(bell).toBeTruthy();
    fine.update(1.3);
    fine.dispose();
    coarse.dispose();
  });
});
