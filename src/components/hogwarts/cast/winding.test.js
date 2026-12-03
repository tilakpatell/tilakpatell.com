import { describe, expect, it } from 'vitest';
import { rewind } from './winding';

// a square in the ground, its normals up, as two triangles
const position = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1];
const up = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];

describe('a figure’s triangles wound the way its normals face', () => {
  it('leaves a triangle that agrees with its normals', () => {
    const index = [0, 2, 1, 0, 3, 2];
    expect(rewind(position, up, index)).toBe(0);
    expect(index).toEqual([0, 2, 1, 0, 3, 2]);
  });
  it('turns the one wound backwards, and only that one', () => {
    const index = [0, 2, 1, 0, 2, 3];
    expect(rewind(position, up, index)).toBe(1);
    expect(index).toEqual([0, 2, 1, 0, 3, 2]);
    // (done once: a second pass finds nothing)
    expect(rewind(position, up, index)).toBe(0);
  });
  it('reads normals of any length, a model’s packed bytes among them', () => {
    const bytes = Int8Array.from(up.map((v) => v * 127));
    const index = Uint16Array.from([0, 1, 2]);
    expect(rewind(Float32Array.from(position), bytes, index)).toBe(1);
    expect([...index]).toEqual([0, 2, 1]);
  });
});
