// A ship's open sheets in its own shadow (the galaxy's hull shadow and the
// universe map's hero shadow: lib/three/light/heroShadow.js's framing, on the
// classic renderer). Moved here from src/components/galaxy/hullShadow.js so both
// share it.
//
//   OPEN: the share of a geometry's edges one triangle alone must own for it to count as open
//   openShare(geometry) → that share, its vertices welded by place (cached by geometry)
//   SHEET_DEPTH, sheetDepthMaterial(material) → an open material's own depth material, pushed back by its slope
//   castBothSides(group) → a one-sided material only open casters wear casts from both sides, each such mesh with its depth material
//
import * as THREE from 'three';

// A part modelled as one open sheet (a fin, a wing's skin, a panel) casts
// nothing under three's default, which draws a one-sided material's back faces
// into the map: its front is toward the sun. A 3 m sheet over a slab darkened no
// pixel so (scripts/hull-acne.mjs). So a material only open parts wear (OPEN or
// more of its edges, vertices welded by place, owned by one triangle) casts
// from both sides. Its lit face then goes into the map too and acned on itself,
// up to 88% of it (a 25° sun, 4,096), on the texel's normal offset alone; in a
// depth material of its own pushed back by its slope (SHEET_DEPTH: three keeps
// a custom one's offset and sets only its side) it acned on none, at any sun or
// size. A closed hull keeps the back faces and three's own depth pass, and so
// does a sheet that shares a closed part's material: three takes the shadow's
// side from the material drawn, even over a custom depth material.
export const OPEN = 0.02;
export const SHEET_DEPTH = { factor: 4, units: 4 };
// (one a material: three writes the drawn material's map and cut-out onto a
// custom depth material at each draw but makes its shader once, so a grille
// sharing a plain sheet's would cast solid. A depth material is the mesh's,
// not each of its materials': a mesh with an array of them takes its first
// open one's for every group, so its groups' cut-outs share one shader and its
// closed groups take the offset too, their side still the back faces)
const sheetDepths = new WeakMap();
export function sheetDepthMaterial(material) {
  if (!sheetDepths.has(material)) sheetDepths.set(material, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units }));
  return sheetDepths.get(material);
}

const shares = new WeakMap();
export function openShare(geometry) {
  if (shares.has(geometry)) return shares.get(geometry);
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const n = index ? index.count : pos.count;
  const ids = new Map();
  const id = (i) => {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k);
  };
  const edges = new Map();
  for (let t = 0; t + 2 < n; t += 3) {
    const v = [0, 1, 2].map((j) => id(index ? index.getX(t + j) : t + j));
    for (let j = 0; j < 3; j++) {
      const a = v[j];
      const b = v[(j + 1) % 3];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  let alone = 0;
  for (const c of edges.values()) if (c === 1) alone++;
  const share = edges.size ? alone / edges.size : 0;
  shares.set(geometry, share);
  return share;
}

export function castBothSides(group) {
  const open = new Map();
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    const isOpen = openShare(o.geometry) >= OPEN;
    for (const m of [].concat(o.material)) if (m.side === THREE.FrontSide && (m.shadowSide == null || m.userData.bothSides)) open.set(m, (open.get(m) ?? true) && isOpen);
  });
  for (const [m, only] of open) {
    if (!only) continue;
    m.shadowSide = THREE.DoubleSide;
    m.userData.bothSides = true;
  }
  group.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.customDepthMaterial !== undefined) return;
    const both = [].concat(o.material).find((m) => m.userData.bothSides);
    if (both) o.customDepthMaterial = sheetDepthMaterial(both);
  });
}
