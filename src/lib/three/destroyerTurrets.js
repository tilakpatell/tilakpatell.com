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
import { HARDPOINTS, HEAVY_BATTERIES, TURRET } from '../capital/destroyerHardpoints';

export { HARDPOINTS, TURRET, HEAVY_BATTERIES };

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
  // (where the file names its mouths, Muzzle_0 … Muzzle_7 under its Barrels (scripts/capital-house-metres.mjs), those;
  // else the grid above, laid on the barrels' box)
  gun.updateMatrixWorld(true);
  const named = Array.from({ length: cols * rows }, (_, i) => barrels.getObjectByName(`Muzzle_${i}`));
  const mouth = named.every(Boolean)
    ? named.map((m) => m.getWorldPosition(new THREE.Vector3()))
    : Array.from({ length: cols * rows }, (_, i) => new THREE.Vector3(mid.x + ((i % cols) - (cols - 1) / 2) * ((span.max.x - span.min.x) / cols), mid.y + ((rows - 1) / 2 - Math.floor(i / cols)) * ((span.max.y - span.min.y) / rows), span.min.z));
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
    // (the house and its barrels stand TURRET.ahead metres ahead of the axis they turn about, so the house's tail
    // clears her superstructure's flank: the capital ships manager's ruling 2, #3001 7801614720)
    const seat = new THREE.Group();
    seat.name = 'Turret seat';
    seat.position.z = -TURRET.ahead / k;
    seat.add(h, pitch);
    yaw.add(seat);
    for (const o of [h, b]) o.castShadow = o.receiveShadow = true;
    mount.add(yaw);
    mount.userData.gun = { yaw, seat, pitch, house: h, barrels: b, rest: b.position.clone(), metre: 1 / k, mouth, dark: false, saved: null, toJSON: numbers };
    n++;
  }
  return n;
}

// What a copy of the gun takes: Object3D.copy carries userData through JSON, and the objects themselves would be
// written out whole, their maps as pictures, at every mount of every copy (Ultra's 4,096 maps held /galaxy's page
// for minutes). The copy keeps the numbers; gunOf finds its own objects.
function numbers() {
  return { rest: this.rest, metre: this.metre, mouth: this.mouth, dark: false, saved: null };
}

// Re-bind userData.gun to this mount's own children when a Destroyer template has been cloned (galaxy/models.js, breakUp).
export function gunOf(mount) {
  const g = mount?.userData?.gun;
  if (!g) return null;
  if (g.yaw?.parent === mount) return g;
  const yaw = mount.getObjectByName('Turret yaw');
  const seat = yaw?.getObjectByName('Turret seat') ?? null;
  const holder = seat ?? yaw;
  const pitch = holder?.getObjectByName('Turret pitch');
  const barrels = pitch?.children[0] ?? null;
  const house = holder?.children.find((o) => o !== pitch) ?? null;
  if (!yaw || !pitch || !barrels) return null;
  const own = { ...g, yaw, seat, pitch, house, barrels, dark: false, saved: null };
  mount.userData.gun = own;
  return own;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function aimTurret(mount, yaw = 0, pitch = 0) {
  const gun = gunOf(mount);
  if (!gun || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;
  const p = clamp(pitch, TURRET.pitch[0], TURRET.pitch[1]);
  gun.yaw.rotation.y = yaw;
  gun.pitch.rotation.x = p; // (the barrels lie along −Z: a turn about +X lifts their muzzles)
  return [yaw, p];
}
export function recoilTurret(mount, k = 0) {
  const gun = gunOf(mount);
  if (!gun) return false;
  gun.barrels.position.copy(gun.rest);
  gun.barrels.position.z += clamp(Number.isFinite(k) ? k : 0, 0, 1) * TURRET.recoil * gun.metre;
  return true;
}

const charMat = (m) => {
  const c = m.clone();
  if (c.color) c.color.multiplyScalar(0.18);
  if (c.emissive) c.emissive.setScalar(0);
  return c;
};

export function setTurretOut(mount, out = true) {
  const gun = gunOf(mount);
  if (!gun) return false;
  const want = Boolean(out);
  if (want === Boolean(gun.dark)) {
    if (want) gun.pitch.rotation.x = TURRET.pitch[0];
    return true;
  }
  if (want) {
    const saved = [];
    for (const root of [gun.house, gun.barrels]) {
      root?.traverse?.((o) => {
        if (!o.isMesh || !o.material) return;
        saved.push([o, o.material]);
        o.material = Array.isArray(o.material) ? o.material.map(charMat) : charMat(o.material);
      });
    }
    gun.saved = saved;
    gun.dark = true;
    gun.pitch.rotation.x = TURRET.pitch[0];
  } else {
    for (const [o, orig] of gun.saved ?? []) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m?.dispose?.();
      o.material = orig;
    }
    gun.saved = null;
    gun.dark = false;
  }
  return true;
}

const spot = new THREE.Vector3();
export function muzzleOf(mount, barrel = 0, out = new THREE.Vector3()) {
  const gun = gunOf(mount);
  if (!gun || !mount.parent) return null;
  // the mouth in the file's frame → the pitch group's (which sits at the pivot) → up through the yaw and the mount
  spot.copy(gun.mouth[((Math.trunc(barrel) % gun.mouth.length) + gun.mouth.length) % gun.mouth.length]).sub(gun.pitch.position).add(gun.barrels.position).sub(gun.rest);
  gun.pitch.updateMatrix();
  if (gun.seat) gun.seat.updateMatrix();
  gun.yaw.updateMatrix();
  mount.updateMatrix();
  out.copy(spot).applyMatrix4(gun.pitch.matrix);
  if (gun.seat) out.applyMatrix4(gun.seat.matrix);
  return out.applyMatrix4(gun.yaw.matrix).applyMatrix4(mount.matrix);
}

export async function loadTurrets(root, level = detailLevel(), load = loadGLTF) {
  try {
    const file = await load(turretFile(level));
    return file ? mountTurrets(root, cloneScene(file)) : 0;
  } catch {
    return 0;
  }
}
