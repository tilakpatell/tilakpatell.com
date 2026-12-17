import { describe, expect, it } from 'vitest';
import { gltfOfGlb, boundsOf } from './glb.mjs';

// a GLB of nothing but its JSON chunk, as the reader needs no more
const glb = (json) => {
  const text = Buffer.from(JSON.stringify(json));
  const pad = Buffer.alloc((4 - (text.length % 4)) % 4, 0x20);
  const chunk = Buffer.concat([text, pad]);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + chunk.length, 8);
  head.writeUInt32LE(chunk.length, 12);
  head.write('JSON', 16, 'ascii');
  return Buffer.concat([head, chunk]);
};
const box = (min, max, extra = {}) => ({ type: 'VEC3', componentType: 5126, count: 8, min, max, ...extra });

describe('gltfOfGlb', () => {
  it('reads the JSON chunk', () => {
    expect(gltfOfGlb(glb({ asset: { version: '2.0' } })).asset.version).toBe('2.0');
  });
  it('refuses what is not a GLB', () => {
    expect(() => gltfOfGlb(Buffer.from('not a glb at all, no'))).toThrow(/GLB/);
  });
});

describe('boundsOf', () => {
  const mesh = { meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [box([-1, 0, -2], [1, 3, 2])] };

  it('measures a mesh at the root', () => {
    const b = boundsOf({ ...mesh, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }] });
    expect(b.size).toEqual([2, 3, 4]);
  });

  it('carries a node’s scale, rotation and translation down to its children', () => {
    const b = boundsOf({
      ...mesh,
      scenes: [{ nodes: [0] }],
      // a quarter turn about x (z up as made, to y up) and 0.01 (centimetres to metres)
      nodes: [{ children: [1], rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], scale: [0.01, 0.01, 0.01], translation: [5, 0, 0] }, { mesh: 0 }],
    });
    expect(b.size.map((n) => +n.toFixed(6))).toEqual([0.02, 0.04, 0.03]);
    expect(+b.min[0].toFixed(6)).toBe(4.99);
  });

  it('takes a matrix where a node has one', () => {
    const m = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1];
    expect(boundsOf({ ...mesh, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, matrix: m }] }).size).toEqual([4, 6, 8]);
  });

  it('reads a normalized accessor as the GPU does', () => {
    const q = { ...mesh, accessors: [box([-32767, 0, 0], [32767, 32767, 0], { componentType: 5122, normalized: true })] };
    expect(boundsOf({ ...q, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }] }).size).toEqual([2, 1, 0]);
  });

  it('uses every root scene node when the file names no scene', () => {
    const b = boundsOf({ ...mesh, nodes: [{ mesh: 0 }, { mesh: 0, translation: [10, 0, 0] }] });
    expect(b.size[0]).toBe(12);
  });

  it('says so when there is nothing to measure', () => {
    expect(boundsOf({ scenes: [{ nodes: [] }], nodes: [] })).toBeNull();
  });

  it('marks a skinned model, measured at its mesh node', () => {
    const b = boundsOf({ ...mesh, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, skin: 0 }], skins: [{ joints: [0] }] });
    expect(b.skinned).toBe(true);
  });
});
