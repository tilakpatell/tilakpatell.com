import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boxGeo, createBuilder, mesh } from './builder';

// a geometry’s triangles, indexed or not: each its corners (p), their normals (n) and UVs (t), and the way its winding faces
function faces(g) {
  const { position: P, normal: N, uv: U } = g.attributes;
  const at = (i) => (g.index ? g.index.getX(i) : i);
  const out = [];
  for (let i = 0; i < (g.index ? g.index.count : P.count); i += 3) {
    const p = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(P, at(i + k)));
    const n = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(N, at(i + k)));
    const t = [0, 1, 2].map((k) => new THREE.Vector2().fromBufferAttribute(U, at(i + k)));
    out.push({ p, n, t, way: p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize() });
  }
  return out;
}

// every edge of a closed surface is walked once each way (corners matched by where they stand)
function closed(g) {
  const key = (v) => `${v.toArray().map((x) => Math.round(x * 1e4))}`;
  const edges = new Map();
  for (const { p } of faces(g))
    for (let k = 0; k < 3; k++) {
      const e = `${key(p[k])}>${key(p[(k + 1) % 3])}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  for (const [e, n] of edges) {
    const [a, b] = e.split('>');
    if (n !== 1 || edges.get(`${b}>${a}`) !== 1) return false;
  }
  return true;
}

// face: the least any triangle looks away from the shape’s middle (over nought: none is inside out);
// normal: the least a corner’s normal agrees with its triangle; unit: the furthest a normal is from a length of 1
function outward(g) {
  g.computeBoundingBox();
  const mid = g.boundingBox.getCenter(new THREE.Vector3());
  const out = { face: Infinity, normal: Infinity, unit: 0 };
  for (const { p, n, way } of faces(g)) {
    out.face = Math.min(out.face, way.dot(p[0].clone().add(p[1]).add(p[2]).divideScalar(3).sub(mid).normalize()));
    for (const v of n) {
      out.normal = Math.min(out.normal, v.dot(way));
      out.unit = Math.max(out.unit, Math.abs(v.length() - 1));
    }
  }
  return out;
}

// the size of a geometry’s bounds, and the reach of its UVs
const sizeOf = (g) => new THREE.Box3().setFromBufferAttribute(g.attributes.position).getSize(new THREE.Vector3()).toArray();
const uvReach = (g) => {
  const U = g.attributes.uv;
  const us = Array.from({ length: U.count }, (_, i) => U.getX(i));
  const vs = Array.from({ length: U.count }, (_, i) => U.getY(i));
  return { u: [Math.min(...us), Math.max(...us)], v: [Math.min(...vs), Math.max(...vs)] };
};
// every triangle’s edge is as long in its UVs as in metres over the tile
function expectMetres(g, tile) {
  for (const { p, t } of faces(g)) for (let k = 0; k < 3; k++) expect(t[k].distanceTo(t[(k + 1) % 3])).toBeCloseTo(p[k].distanceTo(p[(k + 1) % 3]) / tile, 5);
}
const steel = (userData = { tile: 2 }) => Object.assign(new THREE.MeshStandardMaterial(), { userData });
const built = (put) => {
  const b = createBuilder(null);
  put(b);
  return b.finish();
};
const expectClose = (got, want, digits = 5) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], digits));

describe('a box', () => {
  it('is as big as asked about its middle, closed, every face looking out', () => {
    const g = boxGeo(2, 1, 4, 2);
    g.computeBoundingBox();
    expect([...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()]).toEqual([-1, -0.5, -2, 1, 0.5, 2]);
    expect(closed(g)).toBe(true);
    const out = outward(g);
    expect(out.face).toBeGreaterThan(0);
    expect([out.normal, out.unit]).toEqual([1, 0]);
  });

  it('lays its UVs in metres over the tile, the same texels a metre on every face', () => {
    expectMetres(boxGeo(4, 2, 6, 2), 2);
    expectMetres(boxGeo(0.3, 5, 1.1, 0.5), 0.5);
  });

  it('shifts its UVs by an amount of its own, so two boxes’ seams do not fall in line', () => {
    const a = uvReach(boxGeo(4, 2, 6, 2));
    const b = uvReach(boxGeo(4, 2.5, 6, 2));
    expect(uvReach(boxGeo(4, 2, 6, 2))).toEqual(a);
    expect(Math.abs(a.u[0] - b.u[0])).toBeGreaterThan(0.01);
    expect(Math.abs(a.v[0] - b.v[0])).toBeGreaterThan(0.01);
    // (under a tile: a shift, not a place of its own)
    for (const start of [a.u[0], a.v[0], b.u[0], b.v[0]]) expect(start >= 0 && start < 1, `${start}`).toBe(true);
  });

  it('a tile of nought lays one tile a face', () => {
    expect(new Set(boxGeo(1, 2, 3).attributes.uv.array)).toEqual(new Set([0, 1]));
  });

  it('a rounded box is as big as asked, closed and looking out, its UVs its own: one tile a face', () => {
    const g = boxGeo(2, 1, 4, 2, 0.1);
    expectClose(sizeOf(g), [2, 1, 4]);
    expect(closed(g)).toBe(true);
    const out = outward(g);
    expect(out.face).toBeGreaterThan(0);
    expect(out.normal).toBeGreaterThan(0.9);
    expect(out.unit).toBeLessThan(1e-6);
    expect(uvReach(g)).toEqual({ u: [0, 1], v: [0, 1] });
    // (a corner is cut back: no vertex stands at the sharp box’s corner)
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) expect(Math.abs(P.getX(i)) + Math.abs(P.getY(i)) + Math.abs(P.getZ(i))).toBeLessThan(3.5 - 0.1);
  });
});

describe('the builder', () => {
  it('merges every piece of a material into one mesh, lit pieces casting and taking shadows, lamps neither', () => {
    const parent = new THREE.Group();
    const b = createBuilder(parent);
    const hull = steel();
    const lamp = new THREE.MeshBasicMaterial();
    const ball = new THREE.SphereGeometry(0.5, 12, 8);
    ball.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(ball.attributes.position.count * 3), 3));
    // (every call hands the builder back; any geometry is taken, indexed or not, what the merge cannot share left off)
    expect(b.box(hull, 1, 1, 1, 0, 0.5, 0).bb(hull, 2, 3, 0, 1, 0, 1).cyl(hull, 0.1, 2, 4, 1, 0).geo(hull, ball, 0, 5, 0).box(lamp, 0.5, 0.04, 0.5, 0, 3, 0)).toBe(b);
    expect(b.count).toBe(5);
    expect(parent.children.length).toBe(0);
    const made = b.finish();
    expect(made.length).toBe(2);
    made.forEach((m, i) => expect(parent.children[i]).toBe(m));
    const lit = made.find((m) => m.material === hull);
    const glow = made.find((m) => m.material === lamp);
    expect([lit.castShadow, lit.receiveShadow]).toEqual([true, true]);
    expect([glow.castShadow, glow.receiveShadow]).toEqual([false, false]);
    expect(Object.keys(lit.geometry.attributes).sort()).toEqual(['normal', 'position', 'uv']);
    lit.geometry.computeBoundingBox();
    expectClose([...lit.geometry.boundingBox.min.toArray(), ...lit.geometry.boundingBox.max.toArray()], [-0.5, 0, -0.5, 4.1, 5.5, 1]);
    // (finished: nothing is made twice)
    expect(b.finish()).toEqual([]);
    expect(parent.children.length).toBe(2);
  });

  it('a piece that says it casts or takes no shadow is merged apart from those that do', () => {
    const hull = steel();
    const made = built((b) => b.box(hull, 1, 1, 1, 0, 0, 0).box(hull, 1, 0.01, 1, 0, 0, 0, { cast: false }).box(hull, 1, 1, 1, 2, 0, 0, { recv: false }).box(hull, 1, 1, 1, 4, 0, 0));
    expect(made.map((m) => [m.castShadow, m.receiveShadow])).toEqual([
      [true, true],
      [false, true],
      [true, false],
    ]);
    expect(made[0].geometry.attributes.position.count).toBe(72);
    // (and a lamp told to cast does)
    expect(built((b) => b.box(new THREE.MeshBasicMaterial(), 1, 1, 1, 0, 0, 0, { cast: true }))[0].castShadow).toBe(true);
  });

  it('a box takes its material’s tile, or the piece’s own, in metres whichever way it is turned', () => {
    expectMetres(built((b) => b.box(steel(), 4, 2, 6, 1, 2, 3, { ry: 0.7, rx: 0.2 }))[0].geometry, 2);
    expectMetres(built((b) => b.box(steel(), 4, 2, 6, 1, 2, 3, { tile: 0.5 }))[0].geometry, 0.5);
    expect(uvReach(built((b) => b.box(steel({}), 4, 2, 6, 0, 0, 0))[0].geometry)).toEqual({ u: [0, 1], v: [0, 1] });
    expectClose(sizeOf(built((b) => b.box(steel(), 1, 1, 1, 0, 0, 0, { round: 0.2 }))[0].geometry), [1, 1, 1]);
  });

  it('a cylinder is never under twelve sides, twenty-four unless told, closed unless left open', () => {
    const tris = (o) => built((b) => b.cyl(steel(), 0.5, 2, 0, 0, 0, o))[0].geometry.attributes.position.count / 3;
    // (a side is two triangles, and one more on each cap)
    expect(tris({})).toBe(24 * 4);
    expect(tris({ seg: 6 })).toBe(12 * 4);
    expect(tris({ seg: 3 })).toBe(12 * 4);
    expect(tris({ seg: 32 })).toBe(32 * 4);
    expect(tris({ open: true })).toBe(24 * 2);
    const g = built((b) => b.cyl(steel(), 0.5, 2, 1, 2, 3))[0].geometry;
    expect(closed(g)).toBe(true);
    expect(closed(built((b) => b.cyl(steel(), 0.5, 2, 0, 0, 0, { open: true }))[0].geometry)).toBe(false);
    expect(outward(g).face).toBeGreaterThan(0);
    expect(outward(g).normal).toBeGreaterThan(0.9);
    expectClose([...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()], [0.5, 1, 2.5, 1.5, 3, 3.5]);
    // a top of its own radius: a cone cut short, upright unless turned
    const cone = built((b) => b.cyl(steel(), 0.5, 2, 0, 0, 0, { r2: 0.1, rz: Math.PI / 2 }))[0].geometry;
    expectClose(sizeOf(cone), [2, 1, 1]);
    expect(outward(cone).face).toBeGreaterThan(0);
  });

  it('a cylinder’s side is laid in metres over the tile: its round across, its height up', () => {
    const { u, v } = uvReach(built((b) => b.cyl(steel(), 0.5, 3, 0, 0, 0, { open: true }))[0].geometry);
    expect(u[1] - u[0]).toBeCloseTo((Math.PI * 2 * 0.5) / 2, 3);
    expect(v[1] - v[0]).toBeCloseTo(3 / 2, 6);
    expect(uvReach(built((b) => b.cyl(steel({}), 0.5, 3, 0, 0, 0, { open: true }))[0].geometry)).toEqual({ u: [0, 1], v: [0, 1] });
  });

  it('a material laid by the world takes its UVs from where each piece stands, so two pieces meet with no seam', () => {
    const wall = steel({ tile: 2, worldUV: true });
    const g = built((b) => b.bb(wall, 10, 14, 0, 2, 5, 5.2).bb(wall, 14, 17, 0, 3, 5, 5.2))[0].geometry;
    const { position: P, normal: N, uv: U } = g.attributes;
    const seen = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
      // (a face looking along z is laid over x and y, one looking along x over z and y, one looking up or down over x and z)
      const [axis, want] = Math.abs(N.getZ(i)) > 0.9 ? ['z', [x / 2, y / 2]] : Math.abs(N.getX(i)) > 0.9 ? ['x', [z / 2, y / 2]] : ['y', [x / 2, z / 2]];
      seen[axis] += 1;
      expectClose([U.getX(i), U.getY(i)], want, 6);
    }
    expect(seen).toEqual({ x: 24, y: 24, z: 24 });
  });

  it('a piece turned or scaled is as big as its turn and scale make it, and still looks out', () => {
    const quarter = Math.PI / 2;
    const cases = [
      [{}, [1, 2, 3]],
      [{ ry: quarter }, [3, 2, 1]],
      [{ rx: quarter }, [1, 3, 2]],
      [{ rz: quarter }, [2, 1, 3]],
      // (y then x then z, each about the piece’s own axes: three’s 'YXZ')
      [{ ry: quarter, rx: quarter }, [2, 3, 1]],
      [{ s: 2 }, [2, 4, 6]],
      [{ sx: 2, sy: 0.5, sz: 3 }, [2, 1, 9]],
      [{ s: 2, sy: 1 }, [2, 2, 6]],
    ];
    for (const [o, want] of cases) expectClose(sizeOf(built((b) => b.box(steel(), 1, 2, 3, 5, 6, 7, o))[0].geometry), want);
    for (const o of [{ rx: 0.4, ry: 1.1, rz: -0.6 }, { sx: 2, sy: 0.5, sz: 3, ry: 0.3 }, { s: 0.25, rz: 2 }]) {
      const g = built((b) => b.box(steel(), 1, 2, 3, 5, 6, 7, o))[0].geometry;
      const out = outward(g);
      expect(closed(g)).toBe(true);
      expect(out.face).toBeGreaterThan(0);
      expect(out.normal).toBeCloseTo(1, 6);
      expect(out.unit).toBeLessThan(1e-6);
      expectClose(g.boundingBox.getCenter(new THREE.Vector3()).toArray(), [5, 6, 7]);
    }
  });

  it('a built piece stands where a mesh of its own, given the same turn, stands', () => {
    const o = { rx: 0.4, ry: 1.1, rz: -0.6, s: 1.5 };
    const hull = steel();
    const parent = new THREE.Group();
    const m = mesh(parent, boxGeo(1, 2, 3).toNonIndexed(), hull, 5, 6, 7, o);
    expect(parent.children[0]).toBe(m);
    expect([m.position.toArray(), m.rotation.order, m.scale.toArray()]).toEqual([[5, 6, 7], 'YXZ', [1.5, 1.5, 1.5]]);
    expect([m.castShadow, m.receiveShadow]).toEqual([true, true]);
    const lamp = mesh(parent, new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 0, 0, 0, { recv: true });
    expect([lamp.castShadow, lamp.receiveShadow]).toEqual([false, true]);
    m.updateMatrix();
    const want = m.geometry.clone().applyMatrix4(m.matrix).attributes.position;
    const got = built((b) => b.box(hull, 1, 2, 3, 5, 6, 7, o))[0].geometry.attributes.position;
    expect(got.count).toBe(want.count);
    expectClose([...got.array], [...want.array], 4);
  });
});
