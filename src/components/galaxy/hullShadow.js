// The key's shadow from the ship you fly, on itself, in the galaxy: the
// universe map's own (universe/spaceLight.js, C; lib/three/light/heroShadow.js),
// so a hull's towers, trenches and wings shade what's behind them as they do on
// the map. Before it no light in the galaxy's space cast a shadow, though
// lib/three/shipLook.js's dressShip has every ship mesh casting and taking one.
//
// The box is framed round the ship's bounds in its own frame, found again when
// its meshes change and every 240 frames; glass takes the shadow and casts none
// (heroShadow's shadowRoles). The light is the galaxy's first sun, wherever the
// scene puts it; with no ship to follow the map keeps its last frame and is not
// drawn again, and the key keeps casting, so no shader is made again.
//
// A part modelled as one open sheet (a fin, a wing's skin, a greeble panel)
// casts nothing under three's default, which draws a one-sided material's back
// faces into the map: its front is toward the sun. So a material only open
// parts wear casts from both sides (openShare: the welded edges one triangle
// owns, OPEN of them or more); a closed hull keeps the back faces, and the acne
// they spare it. Measured: a 3 m sheet over a slab darkened no pixel by
// default; from both sides it casts, and with its slope's offset (SHEET_DEPTH)
// it does not acne on itself (scripts/hull-acne.mjs).
//
// The map's size is the level's (HULL_SHADOW, as the map's: 512 on Low to 4,096
// on Ultra). Measured on a smooth hull and a creased one at those sizes and
// three sun heights, the framing acnes nowhere and needs no depth offset of a
// hull's own (scripts/hull-acne.mjs; docs/superpowers/evidence/ship-pbr/).
//
//   HULL_SHADOW: the map's size by detail level
//   openShare(geometry) → the share of its edges (vertices welded by place) that one triangle alone owns
//   createHullShadow(renderer, key, level) → { follow(group) → framed? (null: the map not drawn again), dispose() }

import * as THREE from 'three';
import { createHeroShadow, heroSignature, heroSphere, shadowRoles } from '../../lib/three/light/heroShadow';

export const HULL_SHADOW = { low: 512, mid: 1024, high: 2048, ultra: 4096 };
// (a sheet's border is a large share of its edges; a closed hull's few holes, a nozzle's mouth, a tenth of a per cent)
export const OPEN = 0.02;

const shares = new WeakMap();
export function openShare(geometry) {
  if (shares.has(geometry)) return shares.get(geometry);
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const n = index ? index.count : pos.count;
  // (vertices welded by place, so a UV or normal seam is not a border)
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

// Cast from both sides, a sheet's lit face goes into the map too, and acned on
// itself up to 88% of its sunlit pixels (a 25° sun, 4,096) with the texel's
// normal offset alone; pushed back by its slope as well (polygonOffset 4/4, in
// a depth material of its own: three keeps a custom one's offset and sets only
// its side) it acned on none, at any sun or size.
export const SHEET_DEPTH = { factor: 4, units: 4 };
let sheetDepth = null;
export const sheetDepthMaterial = () =>
  (sheetDepth ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units }));

// a one-sided material that only open parts wear casts from both sides (once a
// material is seen on a closed part, never: a sheet that shares a hull's
// material keeps the back faces, since three takes the side from the material
// drawn), each such part with its slope's offset
function castBothSides(group) {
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
    if (o.isMesh && o.castShadow && !o.isSkinnedMesh && o.customDepthMaterial === undefined && [].concat(o.material).some((m) => m.userData.bothSides)) o.customDepthMaterial = sheetDepthMaterial();
  });
}
// (frames between two measures of the same ship: a part still settling, a cloak's glass)
const AGAIN = 240;

export function createHullShadow(renderer, key, level = 'high') {
  const was = { enabled: renderer.shadowMap.enabled, auto: renderer.shadowMap.autoUpdate, cast: key.castShadow };
  // (on before anything is compiled: a material made without it would be made again)
  renderer.shadowMap.enabled = true;
  const shadow = createHeroShadow(key, { size: HULL_SHADOW[level] ?? HULL_SHADOW.high });
  const bounds = { of: null, sig: 0, at: new THREE.Vector3(), r: 0, reach: 0, frames: 0 };
  const centre = new THREE.Vector3();
  const takes = (o) => shadowRoles(o.material).receive;
  return {
    shadow,
    follow(group) {
      // (with no ship the map keeps its last frame and is not drawn again: the
      // key keeps casting, so no shader is made again for the shadow's count)
      renderer.shadowMap.autoUpdate = Boolean(group);
      if (!group) return false;
      const sig = heroSignature(group);
      if (bounds.of !== group || bounds.sig !== sig || bounds.frames >= AGAIN) {
        bounds.of = group;
        bounds.sig = sig;
        bounds.frames = 0;
        heroSphere(group, bounds, takes);
        group.traverse((o) => {
          if (!o.isMesh) return;
          const { cast, receive } = shadowRoles(o.material);
          o.castShadow = cast;
          o.receiveShadow = receive;
        });
        castBothSides(group);
      }
      bounds.frames += 1;
      if (!(bounds.r > 0)) return false;
      group.updateWorldMatrix(true, false);
      centre.copy(bounds.at).applyMatrix4(group.matrixWorld);
      shadow.fit(centre, bounds.reach * group.matrixWorld.getMaxScaleOnAxis());
      return true;
    },
    dispose() {
      key.castShadow = was.cast;
      key.shadow.map?.dispose();
      key.shadow.map = null;
      renderer.shadowMap.enabled = was.enabled;
      renderer.shadowMap.autoUpdate = was.auto;
    },
  };
}
