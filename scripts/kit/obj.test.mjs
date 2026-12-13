import { describe, expect, it } from 'vitest';
import { parseObj } from './obj.mjs';

const OBJ = `# a quad in one material, a triangle in another
o Thing
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
vt 0 0
vt 1 0
vt 1 1
vn 0 0 1
usemtl Trunk
f 1/1/1 2/2/1 3/3/1 4/3/1
usemtl Leaves
f -4/1/1 -3/2/1 -2/3/1
`;

describe('an OBJ read for the kit', () => {
  it('reads positions, UVs and normals', () => {
    const o = parseObj(OBJ);
    expect(o.positions).toHaveLength(4);
    expect(o.uvs).toHaveLength(3);
    expect(o.normals).toEqual([[0, 0, 1]]);
  });
  it('fans a quad into two triangles, in the material it was drawn in', () => {
    const [trunk, leaves] = parseObj(OBJ).groups;
    expect(trunk.material).toBe('Trunk');
    expect(trunk.corners.map(([v]) => v)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(leaves.material).toBe('Leaves');
  });
  it('counts a negative index back from the last vertex', () => {
    const [, leaves] = parseObj(OBJ).groups;
    expect(leaves.corners.map(([v]) => v)).toEqual([0, 1, 2]);
  });
});
