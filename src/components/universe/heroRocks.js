// The hero rocks: measured asteroids baked ahead of time to a ladder of levels (scripts/asteroid-bake.mjs,
// public/models/universe/rocks/<id>.json), worn by a belt's nearest rocks in place of the pushed balls they were.
// One rock is the same rock on every level: a weaker chip takes a lower rung of the same ladder and its smaller maps.
//
// HERO_LEVEL: the rung a belt's close rocks wear, by the quality level (lib/device's detail)
// HERO_DEAL: the rocks a belt's four shapes wear, in shape order: four different bodies, so the near rocks are not
//   one asteroid
// heroUrl(id, level) → the file
// heroSteps(detail) → [first, then]: the levels a belt wears its heroes at, in order: the lowest rung first (with the
//   far one: 1.2 MB for the four bodies, so the stand-ins go at once), then the level's own, or null where that is it
// heroFrom(gltf) → { geometry, normalMap, aoMap } | null: the level's mesh in floats, its node's transform baked in
//   (the file's positions are whole numbers scaled by their node), with its tangents; and its baked maps
// HERO_FAR: the rung every far rock wears, whatever the tier
// loadHero(id, { detail, far, loader }) → Promise of the same with `far`, the far rung's (or null; not fetched at
//   `far: false`), or null where the file did not come
// heroMaterial(hero, { color, still }) → the rock's own material for one: its baked normal and occlusion maps, the
//   airless light (no environment fill) and rock.js's regolith (craters, boulders), none of the noise's pits, cracks or grit; `still`, rock.js's, for
//   a rock that moves

import * as THREE from 'three';
import { loadGLTF } from '../../lib/three/gltfCache';
import { rockMaterial } from '../../lib/three/rock';

// (24 close rocks at most, belt.js: 3,600,000 triangles on Ultra, 720,000 on High, 138,000 on Mid, 28,000 on Low)
export const HERO_LEVEL = Object.freeze({ ultra: 150000, high: 30000, mid: 6000, low: 1200 });

// (Lutetia, from Rosetta's camera, for the most common shape (two rocks in five); then Eros and Itokawa from their
// missions' shape models; and Bennu's rubble pile for shape 3, the belt's boulder, one rock in forty and the biggest.
// Every one is a measured body: frag-a, the baker's generated fragment, wore the first until 2026-12-16)
export const HERO_DEAL = Object.freeze(['lutetia', 'eros', 'itokawa', 'bennu']);

export const heroUrl = (id, level) => `/models/universe/rocks/${id}-${level}.glb`;

export const heroSteps = (detail) => {
  const level = HERO_LEVEL[detail] ? detail : 'high';
  return level === 'low' ? ['low', null] : ['low', level];
};

const floats = (attr) => {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, attr.itemSize);
};

export function heroFrom(gltf) {
  const scene = gltf?.scene;
  if (!scene) return null;
  scene.updateMatrixWorld(true);
  let mesh = null;
  scene.traverse((o) => {
    if (o.isMesh && !mesh) mesh = o;
  });
  if (!mesh) return null;
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, floats(attr));
  if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index);
  // (applyMatrix4 turns the normals and the tangents with the positions: the bake's frame is kept)
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingSphere();
  const material = [mesh.material].flat()[0];
  return { geometry, normalMap: material?.normalMap ?? null, aoMap: material?.aoMap ?? null };
}

// (the far batches: every tier, the ladder's last rung, 246 triangles and its own 512-pixel maps)
export const HERO_FAR = 250;

// loadBody(id, { detail, loader }) → the same as loadHero's close part at the body's rung for the level (BODY_LEVEL) or, where its ladder
//   stops short of it (a source of fewer triangles than the rung: Pallas has no 150,000), the next one down; null where
//   none came
// (a big body, Ceres or Vesta, is a few of them, each seen filling the frame: never the far rocks' coarse rungs, whose
// facets show on a body that size. 30,000 triangles on Low and Mid, the most the ladder has from High up)
export const BODY_LEVEL = Object.freeze({ ultra: 150000, high: 150000, mid: 30000, low: 30000 });

export async function loadBody(id, { detail = 'high', loader } = {}) {
  const rungs = Object.values(HERO_LEVEL).sort((a, b) => b - a);
  const from = BODY_LEVEL[detail] ?? BODY_LEVEL.high;
  for (const rung of rungs.filter((r) => r <= from)) {
    const hero = heroFrom(await loadGLTF(heroUrl(id, rung), { loader }));
    if (hero) return { ...hero, rung };
  }
  return null;
}

export async function loadHero(id, { detail = 'high', far: withFar = true, loader } = {}) {
  const [close, far] = await Promise.all([loadGLTF(heroUrl(id, HERO_LEVEL[detail] ?? HERO_LEVEL.high), { loader }), withFar ? loadGLTF(heroUrl(id, HERO_FAR), { loader }) : null]);
  const near = heroFrom(close);
  return near ? { ...near, far: withFar ? heroFrom(far) : null } : null;
}

export function heroMaterial(hero, { color = null, still = false, albedo = null } = {}) {
  // (its surface rock.js's regolith: craters at every scale and boulders over the baked shape, none of the noise's
  // cracks, grit or pits: docs/decisions/2026-12-16-a-hero-rocks-surface-is-regolith-made-from-scratch.md)
  const material = rockMaterial({ paint: 0, still, regolith: true, albedo });
  material.flatShading = false;
  material.normalMap = hero.normalMap;
  material.aoMap = hero.aoMap;
  // (an airless rock out in space, the belt's or a storm's: its sun alone lights it, no sky fill; belt.js's BELT_ENV)
  material.envMapIntensity = 0;
  if (color) material.color.set(color);
  return material;
}
