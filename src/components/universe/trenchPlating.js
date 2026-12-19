// The trench run's walls and floor in the space hull's own plating: the
// owner, of the trench from inside, "make sure trench is bit more high res
// inside". The trench run's model (public/models/universe/trench.glb)
// dresses its channel (`Hullplates2`, 25,465 triangles a section) in one
// 128-pixel colour map tiled some 120 times, with no normal, roughness or
// metal map: from inside the trench it is a soft repeat with no relief.
// Here it wears the tiled PBR set every built thing in space wears
// (lib/three/hull/materials.js, docs/assets/space-hull.md: colour, normal,
// and occlusion, roughness and metalness), at the level's size (4K on High
// and Ultra, the set's native, 2K on Mid, 1K on Low: the same picture, made
// to run), its relief read again finer (`fine`), over the model's own tone;
// and the occlusion the model bakes in each vertex (its `_AO`, which three
// never reads) is laid on as a soft vertex colour, so its corners and the
// feet of its blocks are darker.
//
// TRENCH_PLATING: the numbers. `repeat`: the set's tile on the model's own
//   UVs (an eighth of them: a tile about 0.45 units on the galaxy's station,
//   so a 4K texel is 0.0001 units, finer than a 3,840 × 2,160 screen's pixel
//   from the chase camera, 1.1 units back). `tone`: the old map's mean, in
//   linear light, raised 1.6 times so the channel is as bright as it was
//   (the set's colour, its occlusion and the model's darken it: measured
//   off the dive, old against new). `ao`: how much of the baked occlusion
//   is laid on (0 none).
// plates(material) → whether a material of the model's is the channel's.
// platingUrls(level) → { color, normal, arm }: the files for a level.
// aoColours(geometry) → the geometry with a `color` attribute from its
//   `_AO` (1 − ao × (1 − v)), white where it has none (the plated material
//   reads vertex colours, and a missing attribute reads as black). Tested.
// platedMaterial(old, maps) → a HullMaterial in the old one's place: the
//   maps (each a copy, the loaded one shared with others), repeated, its
//   tone the old map's.

import * as THREE from 'three';
import { HullMaterial, hullMapUrl } from '../../lib/three/hull/materials';

export const TRENCH_PLATING = Object.freeze({
  repeat: 1 / 8,
  tone: Object.freeze([0.4262, 0.4359, 0.4581].map((v) => v * 1.6)), // (the old map's mean, raised for the set's darker plates, its occlusion and the model's: the channel as bright as before)
  ao: 0.3,
  fine: 4,
  metalness: 0.15, // (the channel's old material's, trench.js: painted plate, not bare metal; at the set's 0.5 it read as dark mirrors under space's dark sky)
  grime: 0, // (clean: the owner liked the trench as it is, and the ring's weathering was taken off at his word)
});

export const plates = (m) => /^Hullplates/i.test(m?.name ?? '');

export const platingUrls = (level) => Object.fromEntries(['color', 'normal', 'arm'].map((role) => [role, hullMapUrl('plating', role, level)]));

export function aoColours(geometry, k = TRENCH_PLATING.ao) {
  // (three's loader names a custom attribute in lower case: the file's `_AO` is `_ao`)
  const ao = geometry.getAttribute('_ao') ?? geometry.getAttribute('_AO');
  const n = geometry.getAttribute('position')?.count ?? ao?.count ?? 0;
  const c = new Float32Array(n * 3).fill(1);
  if (ao) for (let i = 0; i < ao.count; i++) c.fill(1 - k * (1 - ao.getX(i)), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geometry;
}

const tiled = (t, colour) => {
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.setScalar(TRENCH_PLATING.repeat);
  if (colour) c.colorSpace = THREE.SRGBColorSpace;
  c.needsUpdate = true;
  return c;
};

export function platedMaterial(old, { color, normal, arm }) {
  const m = new HullMaterial({
    name: `${old.name}-plated`,
    color: new THREE.Color().setRGB(...TRENCH_PLATING.tone, THREE.LinearSRGBColorSpace),
    vertexColors: true,
    grime: TRENCH_PLATING.grime,
    fine: TRENCH_PLATING.fine,
  });
  const ao = tiled(arm, false);
  Object.assign(m, { map: tiled(color, true), normalMap: tiled(normal, false), aoMap: ao, roughnessMap: ao, metalnessMap: ao, roughness: 1, metalness: TRENCH_PLATING.metalness });
  return m;
}
