// The kit at run time: the Quaternius packs' family files (public/kit/<pack>/,
// scripts/kit/README.md) loaded once, their materials one a name for the
// whole pack, and their models drawn through keyed instanced pools.
// Shared loader and pool logic live in ./kitCore.js so kitNodes.js reaches no GLSL.
//
//   loadKit(pack, { load, base, house, wind, manifest, puffs = true, puffWind, tint })
//   kitMaterial(def, { house, wind, tint }) → a new material for a manifest entry
//   createPool(kit, name, { bands, reach, dissolve, cap, shadows, puff, lod1, wait })

import * as THREE from 'three';
import { faceless, wind as windOn } from './foliage';
import { CUT, WEIGHT, createKitLoader, createPool } from './kitCore';
import { puffFor } from './puffs';
import { REF, measureMap, recolour } from './recolour';

export { createPool };

export function kitMaterial(def = {}, { house = null, wind = null, tint = null } = {}) {
  const opts = def.leaf ? { alphaTest: CUT, side: THREE.DoubleSide } : {};
  // (a skinned pack's material, its maps whole: scripts/model-skins.mjs): physically lit, every map worn
  const full = Boolean(def.maps?.mr);
  const m = house ? house.material(full ? { standard: true, ...opts } : opts) : full ? new THREE.MeshStandardMaterial(opts) : new THREE.MeshLambertMaterial(opts);
  if (tint?.recolour != null) recolour(m, tint.recolour);
  else if (tint != null) m.color.set(tint);
  if (def.leaf) faceless(m);
  if (def.wind) windOn(m, { kind: def.wind, weight: WEIGHT, time: wind?.time, ...(wind?.dir ? { dir: wind.dir } : {}) });
  return m;
}

function dressMr(m, def, src) {
  if (def.maps?.mr && m.isMeshStandardMaterial) {
    m.roughness = src.roughness ?? m.roughness;
    m.metalness = src.metalness ?? m.metalness;
    m.roughnessMap = src.roughnessMap ?? null;
    m.metalnessMap = src.metalnessMap ?? null;
    m.aoMap = src.aoMap ?? null;
  }
}

const DEPS = { kitMaterial, puffFor, REF, measureMap, floatWeight: false, dressExtra: dressMr };

export function loadKit(pack, opts = {}) {
  return createKitLoader(DEPS, pack, opts);
}
