import { describe, expect, it } from 'vitest';
import { parseObj } from './obj.mjs';

const QUAD = `# a unit square facing +z, and a triangle in another material with no normals
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
vn 0 0 1
usemtl hull
f 1//1 2//1 3//1 4//1
usemtl glass
f 1 2 -1
`;

describe('an OBJ as triangles', () => {
  it('splits a polygon into a fan, with its corners’ normals', () => {
    const o = parseObj(QUAD);
    expect(o.count).toBe(3);
    expect(Array.from(o.pos.slice(0, 9))).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 0]);
    expect(Array.from(o.pos.slice(9, 18))).toEqual([0, 0, 0, 1, 1, 0, 0, 1, 0]);
    expect(Array.from(o.nrm.slice(0, 3))).toEqual([0, 0, 1]);
    expect(o.materials).toEqual(['hull', 'glass']);
  });

  it('counts a negative index back from the end, and gives a face with no normals its own', () => {
    const o = parseObj(QUAD);
    expect(Array.from(o.pos.slice(18, 27))).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    expect(Array.from(o.nrm.slice(18, 21))).toEqual([0, 0, 1]);
  });

  it('leaves out the materials it is told to', () => {
    expect(parseObj(QUAD, { skip: (m) => m === 'glass' }).count).toBe(2);
  });
});
