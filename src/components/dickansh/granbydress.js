// The neighbours’ houses dressed from the city kit (Quaternius’s Downtown City
// MegaKit, public/kit/city/, CC0): each front door a real one, a panelled
// pair in a wooden frame with its fanlight. (Its AC unit was left out: its
// file is 768 KB for a 136-triangle box.) The houses themselves,
// their plastered walls, windows and roofs, are ./granbyhorizon.js’s and
// ./granbyct.js’s; this puts the kit’s pieces where their doors are.
// One instanced draw a part for every house; the kit’s LOD1 on low and mid.
//
// dressPlan(houses, court) → [{ name, x, y, z, yaw }] (pure:
//   houses, ./granbyhorizonplan.js’s; court, ./granbyplan.js’s COURT.houses;
//   yaw turns the piece’s +z, its front, out of its wall)
// dressHouses(scene, houses, court, { detail }) → { ready, dispose }

import * as THREE from 'three';
import { loadKit } from '../../lib/three/kit';
import { lotOf } from './granbyplan';

const SILL = 0.6; // a house’s plinth (./granbyhorizon.js, ./granbyct.js)
const OUT = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const yawOf = ([ox, oz]) => Math.atan2(ox, oz);

// a front door: the frame, and the pair of doors in it (the kit’s door is a
// metre wide and stands left of its own origin: the second a metre along)
function door(out, [x, y, z], list) {
  const yaw = yawOf(out);
  list.push({ name: 'DoorFrame_Wooden', x, y, z, yaw });
  list.push({ name: 'Door_1', x, y, z, yaw });
  // (the piece’s +x turned by yaw: cos, −sin)
  list.push({ name: 'Door_1', x: x + Math.cos(yaw), y, z: z - Math.sin(yaw), yaw });
}

export function dressPlan(houses = [], court = []) {
  const list = [];
  for (const h of houses) {
    const out = OUT[h.face];
    const half = out[0] ? h.w / 2 : h.d / 2;
    door(out, [h.x + out[0] * (half + 0.02), SILL, h.z + out[1] * (half + 0.02)], list);
  }
  for (const h of court) {
    const lot = lotOf(h);
    const out = [lot.s, 0];
    const [dx, dz] = lot.door;
    door(out, [dx + lot.s * 0.02, SILL, dz], list);
  }
  return list;
}

export function dressHouses(scene, houses, court, { detail = 'high' } = {}) {
  const lod = detail === 'low' || detail === 'mid';
  const kit = loadKit('city', { puffs: false });
  const group = new THREE.Group();
  group.name = 'house dressing';
  scene.add(group);
  let gone = false;
  const meshes = [];
  const byName = dressPlan(houses, court).reduce((o, it) => ((o[it.name] ??= []).push(it), o), {});
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const ready = kit.manifest
    .then(() =>
      Promise.all(
        Object.entries(byName).map(async ([name, items]) => {
          const parts = lod ? await kit.lod1(name).catch(() => kit.model(name).then((it) => it.parts)) : (await kit.model(name)).parts;
          if (gone) return;
          for (const part of parts) {
            const mesh = new THREE.InstancedMesh(part.geometry, part.material, items.length);
            items.forEach((it, i) => {
              m.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(UP, it.yaw), s.set(1, 1, 1));
              mesh.setMatrixAt(i, m.multiply(part.local));
            });
            mesh.computeBoundingSphere();
            mesh.name = name;
            group.add(mesh);
            meshes.push(mesh);
          }
        }),
      ),
    )
    .then(() => !gone)
    .catch(() => false);
  return {
    group,
    ready,
    dispose() {
      gone = true;
      for (const mesh of meshes) mesh.dispose();
      group.removeFromParent();
      kit.dispose();
    },
  };
}
