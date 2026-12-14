import { describe, expect, it } from 'vitest';
import { readCabin } from './cockpit';

// One block of the cabin file. Counts that keep every array on its own
// alignment, as the real file’s are: n even, so the int16s start even.
function block(id, vertices, indices) {
  const n = vertices.length;
  const size = 12 + n * 6 + n * 3 + n * 3 + n * 4 + indices.length * 4;
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  [id, n, indices.length].forEach((v, i) => view.setUint32(i * 4, v, true));
  let at = 12;
  for (const v of vertices) for (const p of v.position) (view.setInt16(at, Math.round(p * 10000), true), (at += 2));
  for (const v of vertices) for (const c of v.normal) view.setInt8(at++, c);
  for (const v of vertices) for (const c of v.colour) bytes[at++] = c;
  for (const v of vertices) for (const c of v.uv) (view.setInt16(at, Math.round(c * 4096), true), (at += 2));
  for (const i of indices) (view.setUint32(at, i, true), (at += 4));
  return bytes;
}
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out.buffer;
};

describe('the cabin file', () => {
  const quad = [
    { position: [0.5, 1.24, -1.86], normal: [0, 127, 0], colour: [255, 128, 0], uv: [0, 0] },
    { position: [-0.5, 1.24, -1.86], normal: [0, 127, 0], colour: [255, 128, 0], uv: [1.5, 0] },
    { position: [-0.5, 1.24, 1], normal: [0, 127, 0], colour: [0, 0, 64], uv: [1.5, -2] },
    { position: [0.5, 1.24, 1], normal: [0, 127, 0], colour: [0, 0, 64], uv: [0, -2] },
  ];
  const meshes = readCabin(join(block(2, quad, [0, 1, 2, 0, 2, 3]), block(0, quad.slice(0, 2).concat(quad.slice(0, 2)), [0, 1, 2])));

  it('files each block under its finish, whatever order they come in', () => {
    expect(Object.keys(meshes)).toEqual(['0', '2']);
    expect(meshes[2].index.count).toBe(6);
    expect(meshes[0].index.count).toBe(3);
  });

  it('reads positions to a tenth of a millimetre and texture coordinates past one, for a tiled scan', () => {
    const g = meshes[2];
    quad.forEach((v, i) => {
      v.position.forEach((p, j) => expect(g.attributes.position.array[i * 3 + j]).toBeCloseTo(p, 4));
      v.uv.forEach((c, j) => expect(g.attributes.uv.array[i * 2 + j]).toBeCloseTo(c, 3));
    });
  });

  it('squares the stored colours back to light', () => {
    const c = meshes[2].attributes.color.array;
    expect(c[0]).toBeCloseTo(1, 6);
    expect(c[1]).toBeCloseTo((128 / 255) ** 2, 6);
    expect(c[8]).toBeCloseTo((64 / 255) ** 2, 6);
  });

  it('keeps normals packed and unit', () => {
    expect(meshes[2].attributes.normal.normalized).toBe(true);
    expect(meshes[2].attributes.normal.getY(3)).toBeCloseTo(1, 5);
  });

  it('reads nothing from an empty file', () => {
    expect(readCabin(new ArrayBuffer(0))).toEqual([]);
  });
});
