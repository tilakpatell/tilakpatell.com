// The crate a station's goods are carried in, from the family's kit (docks
// lane 4e): the big crate standing on the floor in the MegaKit's stack
// (scripts/inside-megakit.mjs's 'crates': Prop_Crate4, a braced crate,
// with a small corner-blocked Prop_Crate3 beside it and another on it),
// so the goods before a stall and on a loader wear the kit's trim sheets
// (2,048 on high and ultra, 1,024 below) and not a box drawn in code (the
// owner, 2026-12-10: “textures and models with hd assets and not blurry
// stuff”). Each crate is a part to itself in the kit's file, so it's the
// biggest part standing on the floor; where a stack comes as one part, the
// small crate beside the big one is cut out by its box (nothing stands on
// it). Its own copy, its foot's middle at the origin.
//
//   cutCrate(parts) → { parts: [{ geometry, material }], size: [w, h, d] } | null
//     parts: insideDress.js's partsOf of the 'crates' piece (its foot's middle at the origin, metres);
//     null where nothing of it is left (a piece of another shape)
//   PICK: the one-part stack's floor crate's box, as fractions of the stack's: right of x0, under y1
//   LIFT: what a crate's own colour is set to before its good's tints it (tinted(material)): the kit's sheet is a
//     dark painted metal, which a good's colour alone would leave near black under the inside's lights
//   tinted(material) → the material, its colour LIFT, ready for an instance's colour

import * as THREE from 'three';

export const PICK = Object.freeze({ x0: 0.53, y1: 0.5 });
export const LIFT = 3.6;
export function tinted(material) {
  material.color?.setScalar(LIFT);
  return material;
}

export function cutCrate(parts) {
  if (!parts?.length) return null;
  const all = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    all.union(p.geometry.boundingBox);
  }
  const size = all.getSize(new THREE.Vector3());
  const box = new THREE.Box3();
  // (a crate a part: the biggest of those standing on the floor, and anything of the same box, its decals)
  const floor = parts.filter((p) => p.geometry.boundingBox.min.y <= all.min.y + size.y * 0.02);
  const volume = (b) => (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z);
  const big = floor.length > 1 ? floor.reduce((a, b) => (volume(b.geometry.boundingBox) > volume(a.geometry.boundingBox) ? b : a)) : null;
  if (big) {
    const within = big.geometry.boundingBox.clone().expandByScalar(0.02);
    return framed(parts.filter((p) => within.containsBox(p.geometry.boundingBox)).map(({ geometry, material }) => ({ geometry: geometry.clone(), material: material.clone() })), box);
  }
  const cutX = all.min.x + size.x * PICK.x0;
  const cutY = all.min.y + size.y * PICK.y1;
  const out = [];
  for (const { geometry: g, material } of parts) {
    const pos = g.attributes.position;
    const index = g.index ? g.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
    const keep = [];
    for (let t = 0; t + 2 < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      if (cx > cutX && cy < cutY) keep.push(a, b, c);
    }
    if (!keep.length) continue;
    // (only the vertices the kept triangles use, renumbered: the rest of the stack isn't carried)
    const remap = new Map();
    for (const i of keep) if (!remap.has(i)) remap.set(i, remap.size);
    const geometry = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const arr = new Float32Array(remap.size * attr.itemSize);
      for (const [from, to] of remap) for (let k = 0; k < attr.itemSize; k++) arr[to * attr.itemSize + k] = attr.getComponent(from, k);
      geometry.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize));
    }
    geometry.setIndex(keep.map((i) => remap.get(i)));
    out.push({ geometry, material: material.clone() });
  }
  return framed(out, box);
}

// (its own foot's middle at the origin, measured by what's kept)
function framed(out, box) {
  if (!out.length) return null;
  box.makeEmpty();
  for (const { geometry } of out) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox);
  }
  const mid = box.getCenter(new THREE.Vector3());
  for (const { geometry } of out) {
    geometry.translate(-mid.x, -box.min.y, -mid.z);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  const s = box.getSize(new THREE.Vector3());
  return { parts: out, size: [Math.max(s.x, 1e-3), Math.max(s.y, 1e-3), Math.max(s.z, 1e-3)] };
}
