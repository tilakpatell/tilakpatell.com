import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BEVEL, chamferBox, createBuilder, plainBox } from './builder';

// every edge of a closed surface is walked once each way
function closed(g) {
  const ix = g.index.array;
  const edges = new Map();
  for (let i = 0; i < ix.length; i += 3)
    for (const [a, b] of [
      [ix[i], ix[i + 1]],
      [ix[i + 1], ix[i + 2]],
      [ix[i + 2], ix[i]],
    ])
      edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
  for (const [k, n] of edges) {
    const [a, b] = k.split('>');
    if (n !== 1 || edges.get(`${b}>${a}`) !== 1) return false;
  }
  return true;
}

// the least of every triangle’s normal · the way out from the middle, each a unit
function outward(g) {
  const P = g.attributes.position;
  const ix = g.index.array;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let least = Infinity;
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(P, ix[i]);
    b.fromBufferAttribute(P, ix[i + 1]);
    c.fromBufferAttribute(P, ix[i + 2]);
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const mid = a.clone().add(b).add(c).normalize();
    least = Math.min(least, n.dot(mid));
  }
  return least;
}

describe('a chamfered box', () => {
  it('is 24 vertices and 44 triangles, closed, every face looking out, as big as asked', () => {
    const g = chamferBox(2, 1, 4, { bevel: 0.05, tile: 2 });
    expect(g.attributes.position.count).toBe(24);
    expect(g.index.count / 3).toBe(44);
    expect(closed(g)).toBe(true);
    expect(outward(g)).toBeGreaterThan(0);
    g.computeBoundingBox();
    expect(g.boundingBox.min.toArray()).toEqual([-1, -0.5, -2]);
    expect(g.boundingBox.max.toArray()).toEqual([1, 0.5, 2]);
  });

  it('keeps each face’s own normal at its corners, so a chamfer is shaded from one face to the next', () => {
    const g = chamferBox(1, 1, 1, { bevel: 0.1 });
    const N = g.attributes.normal;
    const P = g.attributes.position;
    for (let i = 0; i < N.count; i++) {
      const n = [N.getX(i), N.getY(i), N.getZ(i)];
      expect(n.filter((v) => Math.abs(v) === 1).length).toBe(1);
      expect(n.filter((v) => v === 0).length).toBe(2);
      // (and the vertex lies on that face)
      const a = n.findIndex((v) => v !== 0);
      expect([P.getX(i), P.getY(i), P.getZ(i)][a]).toBeCloseTo(n[a] * 0.5, 6);
    }
  });

  it('lays its UVs in metres over the tile, the same texels a metre on every face', () => {
    const g = chamferBox(4, 2, 6, { bevel: 0, tile: 2 });
    const P = g.attributes.position;
    const U = g.attributes.uv;
    const ix = g.index.array;
    // (bevel 0: the six faces alone)
    expect(ix.length / 3).toBe(12);
    for (let i = 0; i < ix.length; i += 3) {
      const d = Math.hypot(P.getX(ix[i]) - P.getX(ix[i + 1]), P.getY(ix[i]) - P.getY(ix[i + 1]), P.getZ(ix[i]) - P.getZ(ix[i + 1]));
      const t = Math.hypot(U.getX(ix[i]) - U.getX(ix[i + 1]), U.getY(ix[i]) - U.getY(ix[i + 1]));
      expect(t).toBeCloseTo(d / 2, 5);
    }
  });

  it('a tile of nought lays one tile a face; a chamfer too big for the box is cut to fit', () => {
    const g = chamferBox(1, 2, 3, { bevel: 0, tile: 0 });
    const U = g.attributes.uv;
    for (let i = 0; i < U.count; i++) {
      expect([0, 1]).toContain(Math.round(U.getX(i) * 1e6) / 1e6);
      expect([0, 1]).toContain(Math.round(U.getY(i) * 1e6) / 1e6);
    }
    const thin = chamferBox(1, 0.02, 1, { bevel: 0.5 });
    expect(closed(thin)).toBe(true);
    expect(outward(thin)).toBeGreaterThan(0);
  });

  it('a plain box carries the same metres', () => {
    const g = plainBox(4, 2, 6, { tile: 2 });
    const U = g.attributes.uv;
    // (+x face: 6 m by 2 m over a 2 m tile: 3 by 1)
    const us = [0, 1, 2, 3].map((i) => U.getX(i));
    const vs = [0, 1, 2, 3].map((i) => U.getY(i));
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(3, 6);
    expect(Math.max(...vs) - Math.min(...vs)).toBeCloseTo(1, 6);
  });
});

describe('the builder', () => {
  const steel = () => Object.assign(new THREE.MeshStandardMaterial(), { userData: { tile: 2 } });

  it('merges every piece of a material into one mesh, lit pieces casting and taking shadows, lamps neither', () => {
    const parent = new THREE.Group();
    const b = createBuilder(parent);
    const hull = steel();
    const lamp = new THREE.MeshBasicMaterial();
    b.box(hull, 1, 1, 1, 0, 0.5, 0).span(hull, 2, 3, 0, 1, 0, 1).tube(hull, 0.1, 2, 4, 1, 0).box(lamp, 0.5, 0.04, 0.5, 0, 3, 0);
    expect(b.count).toBe(4);
    const made = b.finish();
    expect(made.length).toBe(2);
    expect(parent.children.length).toBe(2);
    const lit = made.find((m) => m.material === hull);
    const glow = made.find((m) => m.material === lamp);
    expect([lit.castShadow, lit.receiveShadow]).toEqual([true, true]);
    expect([glow.castShadow, glow.receiveShadow]).toEqual([false, false]);
    lit.geometry.computeBoundingBox();
    expect(lit.geometry.boundingBox.max.x).toBeCloseTo(4.1, 5);
    expect(b.finish()).toEqual([]);
  });

  it('a piece that says it casts nothing is merged apart from those that do', () => {
    const b = createBuilder(null);
    const hull = steel();
    b.box(hull, 1, 1, 1, 0, 0, 0).box(hull, 1, 0.01, 1, 0, 0, 0, { cast: false });
    expect(
      b
        .finish()
        .map((m) => m.castShadow)
        .sort(),
    ).toEqual([false, true]);
  });

  it('a thin slab and the lightest level are plain boxes; a tube is never under twelve sides', () => {
    const count = (make) => {
      const b = createBuilder(null, make.opts);
      make.put(b);
      return b.finish()[0].geometry.index.count / 3;
    };
    const hull = steel();
    expect(count({ put: (b) => b.box(hull, 1, 1, 1, 0, 0, 0) })).toBe(44);
    expect(count({ put: (b) => b.box(hull, 1, BEVEL * 2, 1, 0, 0, 0) })).toBe(12);
    expect(count({ opts: { bevel: 0 }, put: (b) => b.box(hull, 1, 1, 1, 0, 0, 0) })).toBe(12);
    expect(count({ put: (b) => b.tube(hull, 0.1, 1, 0, 0, 0, { sides: 6 }) })).toBe(12 * 4);
  });

  it('a material laid by the world takes its UVs from where each piece stands', () => {
    const wall = Object.assign(new THREE.MeshStandardMaterial(), { userData: { tile: 2, worldUV: true } });
    const b = createBuilder(null, { bevel: 0 });
    b.span(wall, 10, 14, 0, 2, 5, 5.2);
    const g = b.finish()[0].geometry;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      if (Math.abs(N.getZ(i)) < 0.9) continue;
      expect(U.getX(i)).toBeCloseTo(P.getX(i) / 2, 6);
      expect(U.getY(i)).toBeCloseTo(P.getY(i) / 2, 6);
    }
  });

  it('a mirrored piece still looks out', () => {
    const b = createBuilder(null);
    b.box(steel(), 1, 2, 3, 0, 0, 0, { sx: -1 });
    expect(outward(b.finish()[0].geometry)).toBeGreaterThan(0);
  });
});
