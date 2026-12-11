import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cutCrate } from './kitCrate';

// the MegaKit's stack as inside-megakit.mjs lays it: a big crate, a small one beside it, a small one on the big,
// in two materials (its sheet and its decal), the whole stack's foot's middle at the origin
function stack() {
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  const merged = (list) => {
    const out = list[0].toNonIndexed();
    const pos = [];
    for (const g of list) pos.push(...g.toNonIndexed().attributes.position.array);
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.deleteAttribute('normal');
    out.deleteAttribute('uv');
    return out;
  };
  const sheet = merged([box(1.12, 1.12, 1.12, -0.62, 0, 0), box(1, 1, 1, 0.6, 0, 0.04), box(1, 1, 1, -0.66, 1.12, -0.02)]);
  const decal = merged([box(0.5, 0.1, 0.01, -0.62, 0.5, 0.57), box(0.4, 0.1, 0.01, 0.6, 0.45, 0.55)]);
  const all = new THREE.Box3();
  for (const g of [sheet, decal]) {
    g.computeBoundingBox();
    all.union(g.boundingBox);
  }
  const mid = all.getCenter(new THREE.Vector3());
  for (const g of [sheet, decal]) g.translate(-mid.x, -all.min.y, -mid.z);
  return [
    { geometry: sheet, material: new THREE.MeshStandardMaterial({ name: 'MI_Trim_01' }) },
    { geometry: decal, material: new THREE.MeshStandardMaterial({ name: 'MI_Decal_Red' }) },
  ];
}

// the kit's file as it comes: each crate a part to itself, all of one sheet
function crates() {
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  const list = [box(1.12, 1.12, 1.12, -0.62, 0, 0), box(1, 1, 1, 0.6, 0, 0.04), box(1, 1, 1, -0.66, 1.12, -0.02)];
  const all = new THREE.Box3();
  for (const g of list) {
    g.computeBoundingBox();
    all.union(g.boundingBox);
  }
  const mid = all.getCenter(new THREE.Vector3());
  return list.map((g) => ({ geometry: g.translate(-mid.x, -all.min.y, -mid.z), material: new THREE.MeshStandardMaterial({ name: 'MI_Trim_02' }) }));
}

describe('the crate taken from the kit’s stack', () => {
  it('takes the big braced crate on the floor, a part to itself, whole', () => {
    const crate = cutCrate(crates());
    expect(crate.parts).toHaveLength(1);
    for (const v of crate.size) expect(v).toBeCloseTo(1.12, 5);
    expect(crate.parts[0].geometry.index.count).toBe(36);
    const b = new THREE.Box3().setFromBufferAttribute(crate.parts[0].geometry.attributes.position);
    expect(b.min.y).toBeCloseTo(0, 5);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5);
  });
});

describe('the crate cut out of a stack that comes as one part', () => {
  it('keeps the small crate on the floor beside the big one, and its decal, and nothing of the other two', () => {
    const crate = cutCrate(stack());
    expect(crate.parts).toHaveLength(2);
    expect(crate.parts.map((p) => p.material.name)).toEqual(['MI_Trim_01', 'MI_Decal_Red']);
    expect(crate.size[0]).toBeCloseTo(1, 5);
    expect(crate.size[1]).toBeCloseTo(1, 5);
    expect(crate.size[2]).toBeCloseTo(1, 1); // (its decal a hair proud of its front)
    // (a box's twelve triangles kept of the sheet's thirty-six)
    expect(crate.parts[0].geometry.index.count).toBe(36);
  });

  it('stands its foot’s middle at the origin', () => {
    const crate = cutCrate(stack());
    const b = new THREE.Box3();
    for (const p of crate.parts) {
      p.geometry.computeBoundingBox();
      b.union(p.geometry.boundingBox);
    }
    // (the box of the kept triangles; the decal sticks out a hair at the front)
    expect(b.min.y).toBeCloseTo(0, 5);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 2);
  });

  it('leaves the stack it was cut from as it was', () => {
    const parts = stack();
    const before = parts[0].geometry.attributes.position.array.slice();
    cutCrate(parts);
    expect(parts[0].geometry.attributes.position.array).toEqual(before);
    expect(parts[0].geometry.index).toBeNull();
  });

  it('is nothing where there is nothing to cut', () => {
    expect(cutCrate(null)).toBeNull();
    expect(cutCrate([])).toBeNull();
  });
});
