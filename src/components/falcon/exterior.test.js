import { describe, expect, it } from 'vitest';
import { readHull } from './exterior';

// A decoder that copies: the streams here are stored plain, so the reader’s
// own sums are what is tested, not meshopt’s.
const plain = {
  decodeVertexBuffer: (out, count, size, source) => out.set(source.subarray(0, count * size)),
  decodeIndexBuffer: (out, count, size, source) => out.set(source.subarray(0, count * size)),
};

function file(vertices, indices) {
  const bytes = new Uint8Array(12 + vertices.length * 16 + indices.length * 4);
  new Uint32Array(bytes.buffer, 0, 3).set([vertices.length, indices.length, vertices.length * 16]);
  const view = new DataView(bytes.buffer);
  vertices.forEach((v, i) => {
    const at = 12 + i * 16;
    v.position.forEach((p, j) => view.setInt16(at + j * 2, Math.round(p * 3400), true));
    bytes[at + 6] = v.id;
    bytes[at + 7] = v.tint;
    v.normal.forEach((n, j) => view.setInt8(at + 8 + j, n));
    bytes[at + 11] = v.cavity;
  });
  indices.forEach((n, i) => view.setUint32(12 + vertices.length * 16 + i * 4, n, true));
  return bytes.buffer;
}

describe('the hull file', () => {
  const vertices = [
    { position: [1, 0.5, -8.5], id: 1, tint: 200, normal: [0, 127, 0], cavity: 255 },
    { position: [-6, -1.2, 5.1], id: 27, tint: 12, normal: [-127, 0, 0], cavity: 40 },
    { position: [0, 0, 0], id: 4, tint: 0, normal: [0, 0, 127], cavity: 0 },
  ];
  const geo = readHull(file(vertices, [0, 1, 2, 2, 1, 0]), plain);

  it('reads positions in metres, to a third of a millimetre', () => {
    const p = geo.attributes.position;
    expect(p.count).toBe(3);
    vertices.forEach((v, i) => v.position.forEach((x, j) => expect(p.array[i * 3 + j]).toBeCloseTo(x, 3)));
  });

  it('keeps each normal packed, to be read as a unit vector', () => {
    const n = geo.attributes.normal;
    expect(n.normalized).toBe(true);
    expect([...n.array]).toEqual([0, 127, 0, -127, 0, 0, 0, 0, 127]);
    expect(n.getY(0)).toBeCloseTo(1, 5);
  });

  it('hands the shader each vertex’s surface, tint and cavity as they are', () => {
    const s = geo.attributes.surface;
    expect(s.normalized).toBe(false);
    expect([...s.array]).toEqual([1, 200, 255, 27, 12, 40, 4, 0, 0]);
  });

  it('reads the triangles after the vertex block', () => {
    expect([...geo.index.array]).toEqual([0, 1, 2, 2, 1, 0]);
  });
});
