// A marble bust on a fluted pedestal (the owner’s “and stuff”: the
// founders and the old masters looking down a library or a corridor): the
// pedestal turned and fluted, the bust’s shoulders cut off square as a
// sculptor leaves them, a neck, the head an egg with a brow, a nose, a
// chin, and hair carved as a cap; all into the room’s kit in one marble,
// merged with its statics. An invented face, as the pictures’ are.
//
//   bust(kit, { at: [x, y, z], ry, h })  (the drawn one, into the kit: where the model can't be had)
//   busts(kit, spots, { tier, load }) → { group, ready, dispose() }: the model (world/heroes.js's `bust`, a long-
//     bearded scholar in marble on his fluted pedestal) at every spot [{ at, ry }], one draw however many; the
//     drawn one where there is no loader; none on low, as before

import * as THREE from 'three';
import { modelUrl, standModel } from '../parts/model';

export function busts(kit, spots, { tier = kit.tier, load = null } = {}) {
  const group = new THREE.Group();
  group.name = 'busts';
  if (tier === 'low') return { group, ready: Promise.resolve(false), dispose() {} };
  if (!load) {
    for (const s of spots) bust(kit, s);
    return { group, ready: Promise.resolve(false), dispose() {} };
  }
  for (const s of spots) kit.solid(s.at[0], s.at[2], 0.4);
  let model = null;
  let gone = false;
  const ready = Promise.resolve(load(modelUrl('bust', tier)))
    .then((gltf) => {
      if (gone || !gltf?.scene) return false;
      model = standModel(gltf.scene, spots.map((s) => ({ at: s.at, ry: s.ry ?? 0 })));
      group.add(model.group);
      return true;
    })
    .catch(() => false);
  return {
    group,
    ready,
    dispose() {
      gone = true;
      model?.dispose();
    },
  };
}

export function bust(kit, { at, ry = 0, h = 1.15 }) {
  // (low only gets cheaper: no bust there)
  if (kit.tier === 'low') return;
  const seg = 20;
  // (marble wears the kit’s stone scan, faintly: a grain and a vein, never one flat white)
  const marble = kit.paint('#e6e0d4', { rough: 0.38, scan: 'stone', metres: 0.8, strength: 0.22 });
  const veined = kit.paint('#b8b0a2', { rough: 0.5, scan: 'stone', metres: 1.0, strength: 0.35 });
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const P = (x, y, z) => [at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z];
  const put = (mat, geo, x, y, z, { sx = 1, sy = 1, sz = 1, rx = 0 } = {}) => kit.add(mat, geo, { at: P(x, y, z), ry, rx, scale: [sx, sy, sz] });
  // the pedestal: a square foot, a turned and fluted shaft, a square top
  kit.box(veined, at[0], at[1], at[2], 0.56, 0.12, 0.56, { ry });
  put(veined, new THREE.LatheGeometry([[0.2, 0], [0.17, 0.06], [0.15, 0.1], [0.13, h - 0.3], [0.15, h - 0.24], [0.18, h - 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), seg), 0, 0.12, 0);
  kit.box(veined, at[0], at[1] + h - 0.08, at[2], 0.46, 0.08, 0.46, { ry });
  const y = h;
  // the bust: shoulders and chest, cut square at the foot, the neck, the head
  put(marble, new THREE.SphereGeometry(0.23, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, y, 0, { sy: 0.9, sz: 0.55 });
  put(marble, new THREE.CylinderGeometry(0.2, 0.2, 0.06, seg), 0, y + 0.03, 0, { sz: 0.55 });
  put(marble, new THREE.CylinderGeometry(0.055, 0.065, 0.12, seg), 0, y + 0.24, 0.01);
  put(marble, new THREE.SphereGeometry(0.1, seg, 12), 0, y + 0.39, 0.015, { sx: 0.88, sy: 1.12, sz: 1.0 });
  put(marble, new THREE.SphereGeometry(0.05, seg, 8), 0, y + 0.31, 0.06, { sx: 1.2, sz: 0.9 });
  put(marble, new THREE.ConeGeometry(0.022, 0.07, 6), 0, y + 0.385, 0.105, { rx: Math.PI / 2 + 0.25 });
  put(marble, new THREE.BoxGeometry(0.15, 0.022, 0.04), 0, y + 0.43, 0.08);
  put(veined, new THREE.SphereGeometry(0.106, seg, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, y + 0.41, -0.01, { sx: 0.95, sz: 1.05 });
  kit.solid(at[0], at[2], 0.4);
}
