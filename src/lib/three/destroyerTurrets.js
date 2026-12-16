// The Imperial II's eight heavy turrets. The owner's hull has them modelled
// as stacks of drums with no gun: four a side along the superstructure's
// flank (the file's `cyl` instances 3 to 34, four to a stack). A hardpoint
// is an empty mount at a stack's top, in the hull's metres (+Y up, −Z to the
// bow). On it sits a gun house of our own (public/models/imperial/turrets/,
// made with Meshy: scripts/meshy-imperial.mjs's `turret`, cut by
// scripts/imperial-turret.mjs), an addition to his model that changes none
// of it: a house that turns and eight barrels that pitch and recoil.
//
//   HARDPOINTS                    id → [x, y, z]: 'port-1' … 'port-4', 'starboard-1' … 'starboard-4', bow to stern
//   turretAt(root, id)            the mount (made once), or null for any other id
//   TURRET                        the gun house's size on the hull, its limits and its recoil
//   turretFile(level)             the cut for a detail level
//   mountTurrets(root, gun)       a gun house on every hardpoint, from the loaded file's scene → how many it mounted
//   aimTurret(mount, yaw, pitch)  turns the house and pitches the barrels (radians; yaw 0 to the bow, + to port;
//                                 pitch held within TURRET.pitch) → the [yaw, pitch] it took
//   recoilTurret(mount, k)        the barrels run back k · TURRET.recoil metres (k 0 … 1)
//   muzzleOf(mount, barrel, out) the mouth of barrel 0 … 7 (two rows of four, the upper row first, port to starboard;
//                                 any whole number, taken round), in the hull's metres, as the gun is
//                                 laid now: where a bolt leaves, so fire comes off the barrels and not out of the plating
//   HEAVY_BATTERIES               the hull's own table for the capital rules (lib/capital/batteries.js's createBattery):
//                                 its eight heavy turbolasers, each at its hardpoint, facing its own beam
//   loadTurrets(root, level?)     loads the cut and mounts it; a file that will not load leaves the hull as it was
import * as THREE from 'three';
import { detailLevel } from '../detail';
import { cloneScene, loadGLTF } from './gltfCache';

const STACKS = [[207, 59.4, 162], [209, 62.2, 209], [211, 65, 256], [213, 67.8, 303]];
export const HARDPOINTS = Object.freeze(Object.fromEntries(STACKS.flatMap(([x, y, z], i) => [[`port-${i + 1}`, Object.freeze([-x, y, z])], [`starboard-${i + 1}`, Object.freeze([x, y, z])]])));
export function turretAt(root, id) {
  if (!root?.isObject3D || !Object.hasOwn(HARDPOINTS, id)) return null;
  const name = `Hardpoint ${id}`;
  let mount = root.children.find((o) => o.name === name);
  if (!mount) {
    mount = new THREE.Group();
    mount.name = name;
    mount.position.fromArray(HARDPOINTS[id]);
    mount.userData.hardpoint = id;
    root.add(mount);
  }
  return mount;
}

// The house is 26 m on its longer side: inside the 30 m top drum of his stack. Eight barrels, an Imperial II's
// octuple barbette.
export const TURRET = Object.freeze({ barrels: Object.freeze([4, 2]), span: 26, pitch: Object.freeze([-0.09, 1.05]), recoil: 2.4 });
export const turretFile = (level = detailLevel()) => `/models/imperial/turrets/turbolaser${level === 'low' || level === 'mid' ? '.lo' : ''}.glb`;

export function mountTurrets(root, gun) {
  const house = gun?.getObjectByName?.('House');
  const barrels = gun?.getObjectByName?.('Barrels');
  if (!root?.isObject3D || !house || !barrels) return 0;
  const top = gun.getObjectByName('Imperial_turbolaser') ?? gun.getObjectByName('Imperial turbolaser') ?? gun;
  const pivot = new THREE.Vector3().fromArray(top.userData?.pitchAt ?? [0, 0.31, -0.55]);
  // (its longer side: the house is longer than it is wide, and must stand inside the drum both ways)
  const footprint = new THREE.Box3().setFromObject(house).getSize(new THREE.Vector3());
  const width = Math.max(footprint.x, footprint.z) || 1;
  const k = TURRET.span / width;
  // (the barrels' mouths, in the file's frame: eight, in two rows of four across the barrels' forward end, the
  // upper row first, each row from port to starboard)
  const span = new THREE.Box3().setFromObject(barrels);
  const mid = span.getCenter(new THREE.Vector3());
  const [cols, rows] = TURRET.barrels;
  const mouth = Array.from({ length: cols * rows }, (_, i) => new THREE.Vector3(mid.x + ((i % cols) - (cols - 1) / 2) * ((span.max.x - span.min.x) / cols), mid.y + ((rows - 1) / 2 - Math.floor(i / cols)) * ((span.max.y - span.min.y) / rows), span.min.z));
  let n = 0;
  for (const id of Object.keys(HARDPOINTS)) {
    const mount = turretAt(root, id);
    if (mount.userData.gun) continue;
    const yaw = new THREE.Group();
    yaw.name = 'Turret yaw';
    yaw.scale.setScalar(k);
    const h = house.clone();
    const pitch = new THREE.Group();
    pitch.name = 'Turret pitch';
    pitch.position.copy(pivot);
    const b = barrels.clone();
    b.position.sub(pivot); // (where the file has them, seen from the pitch axis)
    pitch.add(b);
    yaw.add(h, pitch);
    for (const o of [h, b]) o.castShadow = o.receiveShadow = true;
    mount.add(yaw);
    mount.userData.gun = { yaw, pitch, barrels: b, rest: b.position.clone(), metre: 1 / k, mouth };
    n++;
  }
  return n;
}

// An Imperial II carries eight heavy turbolaser turrets, four a side of the superstructure: the owner's eight
// stacks. Each lays its fire over its own beam (yaw 0 the bow, +π/2 starboard), a half circle wide, from just
// under level to steeply up; it cannot fire down through the deck or across the tower.
export const HEAVY_BATTERIES = Object.freeze(Object.entries(HARDPOINTS).map(([id, at]) => Object.freeze({ id, kind: 'heavy', at, facing: at[0] > 0 ? Math.PI / 2 : -Math.PI / 2, arc: Object.freeze({ yaw: Math.PI / 2, up: TURRET.pitch[1], down: -TURRET.pitch[0] }) })));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function aimTurret(mount, yaw = 0, pitch = 0) {
  const gun = mount?.userData?.gun;
  if (!gun || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;
  const p = clamp(pitch, TURRET.pitch[0], TURRET.pitch[1]);
  gun.yaw.rotation.y = yaw;
  gun.pitch.rotation.x = p; // (the barrels lie along −Z: a turn about +X lifts their muzzles)
  return [yaw, p];
}
export function recoilTurret(mount, k = 0) {
  const gun = mount?.userData?.gun;
  if (!gun) return false;
  gun.barrels.position.copy(gun.rest);
  gun.barrels.position.z += clamp(Number.isFinite(k) ? k : 0, 0, 1) * TURRET.recoil * gun.metre;
  return true;
}

const spot = new THREE.Vector3();
export function muzzleOf(mount, barrel = 0, out = new THREE.Vector3()) {
  const gun = mount?.userData?.gun;
  if (!gun || !mount.parent) return null;
  // the mouth in the file's frame → the pitch group's (which sits at the pivot) → up through the yaw and the mount
  spot.copy(gun.mouth[((Math.trunc(barrel) % gun.mouth.length) + gun.mouth.length) % gun.mouth.length]).sub(gun.pitch.position).add(gun.barrels.position).sub(gun.rest);
  gun.pitch.updateMatrix();
  gun.yaw.updateMatrix();
  mount.updateMatrix();
  return out.copy(spot).applyMatrix4(gun.pitch.matrix).applyMatrix4(gun.yaw.matrix).applyMatrix4(mount.matrix);
}

export async function loadTurrets(root, level = detailLevel(), load = loadGLTF) {
  try {
    const file = await load(turretFile(level));
    return file ? mountTurrets(root, cloneScene(file)) : 0;
  } catch {
    return 0;
  }
}
