import { describe, expect, it } from 'vitest';
import { creased, facing } from './normals';

const at = (n, i) => [...n.slice(i * 3, i * 3 + 3)].map((v) => Math.round(v * 1000) / 1000);

describe('a figure’s normals, smooth to a crease', () => {
  it('gives a flat square its faces’ own normal', () => {
    // a square in the ground as two triangles, wound to face up
    const position = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1];
    const n = creased(position, [0, 2, 1, 0, 3, 2]);
    for (let i = 0; i < 4; i++) expect(at(n, i)).toEqual([0, 1, 0]);
  });
  it('is smooth across a seam: two vertices at one place share the faces round it', () => {
    // a shallow ridge along z, its crest split in two as a uv seam splits it
    const position = [-1, 0, 0, 0, 0.2, 0, 0, 0.2, 1, -1, 0, 1, 0, 0.2, 0, 1, 0, 0, 1, 0, 1, 0, 0.2, 1];
    const n = creased(position, [0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
    // (the crest’s two sides have one normal between them, near upright; the feet lean their own way)
    expect(at(n, 1)).toEqual(at(n, 4));
    expect(at(n, 2)).toEqual(at(n, 7));
    expect(n[1 * 3 + 1]).toBeGreaterThan(0.99);
    expect(n[0]).toBeLessThan(0);
    expect(n[5 * 3]).toBeGreaterThan(0);
  });
  it('keeps the two sides of a sheet with no thickness apart', () => {
    // the same triangle twice at the same places, one facing up and one down: a cloak’s outside and its lining
    const position = [0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const n = creased(position, [0, 2, 1, 3, 4, 5]);
    for (let i = 0; i < 3; i++) expect(at(n, i)).toEqual([0, 1, 0]);
    for (let i = 3; i < 6; i++) expect(at(n, i)).toEqual([0, -1, 0]);
  });
  it('leaves a pleat’s folded triangle out of its neighbours’ normals', () => {
    // a floor, and at one of its places a sliver folded back under it
    const position = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, -0.001, 1];
    const n = creased(position, [0, 2, 1, 0, 3, 2, 4, 5, 6]);
    for (let i = 0; i < 4; i++) expect(at(n, i)).toEqual([0, 1, 0]);
    expect(n[4 * 3 + 1]).toBeLessThan(-0.99);
  });
  it('writes into the array it is given and leaves a vertex no face uses as it was', () => {
    const position = [0, 0, 0, 1, 0, 0, 1, 0, 1, 9, 9, 9];
    const out = new Float32Array(12).fill(0.5);
    expect(creased(position, Uint16Array.from([0, 2, 1]), { out })).toBe(out);
    expect(at(out, 0)).toEqual([0, 1, 0]);
    expect(at(out, 3)).toEqual([0.5, 0.5, 0.5]);
  });
});

describe('the triangles an ink hull may draw', () => {
  const position = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1];
  const up = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  it('keeps a triangle that faces the way its place’s normals do', () => {
    expect([...facing(position, up, Uint16Array.from([0, 2, 1, 0, 3, 2]))]).toEqual([0, 2, 1, 0, 3, 2]);
  });
  it('drops one folded under: its back would be drawn on the cloth', () => {
    const kept = facing(position, up, Uint16Array.from([0, 2, 1, 0, 2, 3]));
    expect(kept).toBeInstanceOf(Uint16Array);
    expect([...kept]).toEqual([0, 2, 1]);
  });
  it('drops a triangle with no area', () => {
    expect(facing(position, up, [0, 0, 1]).length).toBe(0);
  });
});
