// The first Death Star's dish, the part made for it (public/models/gen3d/
// station-dish*.glb: concentric steps and one eye in the middle), seated in
// the socket of his own dish on every level, in place of his bowl. His bowl
// is a shallow cone of a few hundred triangles with the dish's detail painted
// on it (the owner: "Death Star looks bad for the dish maybe make parts of it
// separately"). Every level has the same part, a lighter cut lower down
// (RULES.md, "Every level is the same picture").
//
// The numbers are measured off the files, in his scene's own frame (the hull
// a sphere of radius 10, the dish 20.5° north, toward +z):
//   DISH_SOCKET: his dish's mount, a flat ring (`Dish mount`) round his bowl
//     (`Dish`): where its plane is (`centre`), the way it faces (`axis`,
//     outward) and the radius the part is made (2.5: his bowl's is 2.475 and
//     the ring's 2.506, so the part reaches under the ring's edge and no gap
//     shows between them). His bowl's rim is at the ring's plane and its
//     middle 0.85 under it.
//   DISH_PART: the part as made: its middle (its box's: its vertices bunch
//     to one side), its axis (outward, the way its front faces; it was made
//     already turned 20.0° as his dish is, 20.4°), its radius (0.953) and its
//     front rim's height along the axis (0.075; its middle is 0.09 lower, its
//     back 0.21 under the rim).
//   DISH_LOOK: the part came out much darker than his hull (its colour map's
//     mean 0.014 in linear light, his hull's 0.214), all metal, and its colour
//     map is a mottle of noise that reads as camouflage once brightened. Its
//     colour is his hull's mean instead, its map left off, and it is painted
//     metal as his hull is (metalness 0.15 of its map); its relief is its own
//     steps and its normal and metal-rough maps.
//   DISH_FILES: the cut a level loads: Ultra 120,000 triangles (2.8 MB),
//     High 48,000 (2.3 MB), Mid 24,000 (0.76 MB, its normal and metal-rough
//     maps at 1,024), Low 7,800 (0.24 MB, at 512). Every cut is the same part
//     in the same frame (its middle, radius and front rim within 0.002).
//
// dishPlacement(socket, part) → { position, quaternion, scale }: where the
//   part goes in his scene's frame: scaled to his bowl, its axis turned onto
//   the socket's, its front rim on the mount's plane. Pure, tested.
// seatDish(root, level, load) → Promise<Object3D | null>: the part laid into
//   his loaded model (`root`, his file's scene) for the level, his bowl
//   hidden; null (and his bowl kept) when the part's file does not come.
//   The cost: one draw more and the cut's triangles and file (DISH_FILES; its
//   colour map is downloaded but not drawn), less his bowl's 1,126 triangles.

import * as THREE from 'three';
import { dressShip } from '../../lib/three/shipLook';

export const DISH_SOCKET = Object.freeze({ centre: Object.freeze([0.001, 3.357, 9.098]), axis: Object.freeze([0, 0.348, 0.937]), radius: 2.5 });
export const DISH_PART = Object.freeze({ centre: Object.freeze([0, 0.0004, 0.0099]), axis: Object.freeze([0, 0.342, 0.9397]), radius: 0.953, front: 0.075 });
export const DISH_LOOK = Object.freeze({ color: Object.freeze([0.2141, 0.2168, 0.2147]), metalness: 0.15 });
export const DISH_FILES = Object.freeze({ ultra: '/models/gen3d/station-dish.ultra.glb', high: '/models/gen3d/station-dish.hq.glb', mid: '/models/gen3d/station-dish.glb', low: '/models/gen3d/station-dish.lo.glb' });
const BOWL = /^Dish_Death/; // (his bowl's mesh, as three names it: not `Dish_mount_…`)

export function dishPlacement(socket = DISH_SOCKET, part = DISH_PART) {
  const to = new THREE.Vector3(...socket.axis).normalize();
  const from = new THREE.Vector3(...part.axis).normalize();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(from, to);
  const scale = socket.radius / part.radius;
  // the part's middle, turned and scaled, then moved so its front rim sits on the mount's plane
  const middle = new THREE.Vector3(...part.centre).applyQuaternion(quaternion).multiplyScalar(scale);
  const position = new THREE.Vector3(...socket.centre).sub(middle).addScaledVector(to, -part.front * scale);
  return { position: position.toArray(), quaternion: quaternion.toArray(), scale };
}

export async function seatDish(root, level, load) {
  const url = DISH_FILES[level];
  if (!url) return null;
  const gltf = await load(url).catch(() => null);
  if (!gltf) return null;
  const part = gltf.scene.clone(true);
  part.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.map = null;
    o.material.color.setRGB(...DISH_LOOK.color);
    o.material.metalness = DISH_LOOK.metalness;
    o.material.name = 'Death_Star_Dish_part';
  });
  dressShip(part);
  const { position, quaternion, scale } = dishPlacement();
  const seat = new THREE.Group();
  seat.name = 'Death_Star_Dish_seat';
  seat.position.fromArray(position);
  seat.quaternion.fromArray(quaternion);
  seat.scale.setScalar(scale);
  seat.add(part);
  root.updateMatrixWorld(true);
  root.traverse((o) => o.isMesh && BOWL.test(o.name) && (o.visible = false));
  root.add(seat);
  return seat;
}
