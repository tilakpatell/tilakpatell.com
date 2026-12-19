// Jesse's seat: up through the RV's roof vent, rebuilt on the real RV exterior
// GLB (HULL: roof, cab, wings and exhausts, underside culled to keep station
// budget under 150k tris) and a 1:1 Blender welded roof-hatch ring mount & heavy
// cannon (TURRET: bolted flange, knurled spade grips, perforated cooling jacket,
// baffled muzzle brake, ammo can & brass shell belt, angled tactical sight).
// (./index.js: what a station is.)

import * as THREE from 'three';
import { applyAnisotropy } from '../../../lib/three/webgpuParity';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { createRigLights } from '../rigLights';
import { cutPlates, seatPaint } from '../vehicles/falconHull';
import { barrels, grips, lampAt, owner, plating, scatterBoxes, sight } from './parts';

export const EYE = [0, 0.04, 0.42];
export const TURRET = '/models/universe/aboard/rv-roof-gun.glb';
export const HULL = '/models/universe/rv-wings.glb';

const RV_LENGTH = 9.6;
const SCREEN = { w: 0.1, h: 0.06, lift: 0.004 };
const KICK = 0.055;

function cloneTurret(gltf) {
  if (!gltf?.scene) return null;
  const copy = gltf.scene.clone(true);
  copy.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
  applyAnisotropy(copy, 16);
  return copy;
}

// Keep upper roof, cab brow, wings & exhausts; drop underside chassis/wheels to stay well under 150k tris.
function hullFrom(gltf, own) {
  if (!gltf?.scene) return null;
  gltf.scene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(gltf.scene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  if (!(rawSize.z > 0)) return null;
  const scale = RV_LENGTH / rawSize.z;
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const topY = -0.32;
  const group = new THREE.Group();
  group.name = 'rv-real-hull';
  group.scale.setScalar(scale);
  group.position.set(-rawCenter.x * scale, topY - rawBox.max.y * scale, -1.4 - rawCenter.z * scale);
  group.updateMatrix();
  const roofCutY = rawBox.min.y + rawSize.y * 0.15;
  const dropUnder = (_x, y) => (y < roofCutY ? 1 : 0);

  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material?.name || o.name || '';
    if (/glass/i.test(name)) return;
    const plates = cutPlates(o.geometry, o.matrixWorld, dropUnder);
    if (!plates) return;
    const mesh = new THREE.Mesh(own.geo(plates), own.keep(seatPaint(o.material, name)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.applyMatrix4(o.matrixWorld);
    group.add(mesh);
  });
  applyAnisotropy(group, 16);
  return group.children.length ? group : null;
}

function turretFrom(gltf, own, turn, scope) {
  const copy = cloneTurret(gltf);
  if (!copy) return null;
  const find = (name) => copy.getObjectByName(name) ?? null;
  const yoke = find('turret_yoke');
  const hands = find('grips');
  const mount = find('sight_mount');
  if (!yoke || !hands || !mount) return null;

  const gun = find('yoke_receiver_barrel') ?? yoke;
  let tip = null;
  gun.traverse((o) => {
    if (!o.isMesh || !/muzzle|heat|blued|tip/i.test(o.material?.name ?? '')) return;
    tip ??= own.keep(Object.assign(o.material.clone(), { emissive: new THREE.Color(0xffcf6a), emissiveIntensity: 0 }));
    o.material = tip;
  });

  const housing = find('sight_housing');
  if (housing) {
    const hb = new THREE.Box3().setFromObject(housing);
    const hc = hb.getCenter(new THREE.Vector3());
    scope.mesh.position.copy(hc).add(new THREE.Vector3(0.0, 0.015, 0.035));
    scope.mesh.lookAt(EYE[0], EYE[1], EYE[2]);
    turn.add(scope.mesh);
  } else {
    scope.mesh.position.set(0, 0, SCREEN.lift + 0.016);
    mount.add(scope.mesh);
  }
  for (const c of [...copy.children]) turn.add(c);
  const restZ = gun.position.z;
  const gripX = hands.rotation.x;
  return {
    yoke,
    tip,
    pull: (k) => { hands.rotation.x = gripX - 0.04 * k; },
    kick: (k, t) => { gun.position.z = restZ + k * KICK * Math.max(0, Math.sin(t * 36)); },
  };
}

function codeRv(own, inside, turn, scope, tier) {
  const roofMat = plating(own, { base: '#e8e1cf', cols: 2, rows: 6, seed: 51, rx: 1, ry: 4, grime: 0.55, scuffs: 90 });
  const brownMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.75, metalness: 0.1 }));
  const railMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xb8b8b4, roughness: 0.35, metalness: 0.85 }));
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2e2d2b, roughness: 0.8, metalness: 0.3 }));
  const roof = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.4, 0.12, 7.6)), roofMat);
  roof.position.set(0, -0.78, 0.2);
  inside.add(roof);
  const cab = new THREE.Mesh(own.geo(new THREE.BoxGeometry(2.3, 0.1, 1.6)), roofMat);
  cab.position.set(0, -1.1, -4.4);
  cab.rotation.x = 0.12;
  inside.add(cab);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.04, 0.22, 7.6)), brownMat);
    stripe.position.set(side * 1.22, -0.98, 0.2);
    inside.add(stripe);
    const wing = new THREE.Mesh(own.geo(new THREE.BoxGeometry(3.6, 0.08, 1.5)), roofMat);
    wing.position.set(side * 3, -1.15, 0.9);
    wing.rotation.set(0, side * 0.18, side * -0.06);
    inside.add(wing);
    const stack = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 16)), railMat);
    stack.position.set(side * 0.7, -0.15, 3.6);
    inside.add(stack);
  }
  inside.add(scatterBoxes(own, darkMat, {
    count: tier === 'low' ? 6 : 12,
    seed: 5,
    place: (r) => ({ at: [(r() - 0.5) * 1.8, -0.7, -2.8 + r() * 6], size: [0.1 + r() * 0.3, 0.05 + r() * 0.06, 0.1 + r() * 0.3] }),
  }));
  const ring = new THREE.Mesh(own.geo(new THREE.TorusGeometry(0.44, 0.035, 10, 48)), railMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, -0.55, 0.32);
  turn.add(ring);
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x5c5c5a, roughness: 0.4, metalness: 0.8 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.9 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.36, 0.1], apart: 0.4 });
  turn.add(hands.group);
  const yoke = new THREE.Group();
  yoke.position.set(0, -0.24, 0.08);
  turn.add(yoke);
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffcf6a, emissiveIntensity: 0, roughness: 0.3, metalness: 0.9 }));
  const gun = barrels(own, { count: 1, length: 1.5, radius: 0.045, mat: metal, tip });
  gun.group.position.set(0, 0.015, -0.41);
  yoke.add(gun.group);
  scope.mesh.position.set(0.2, 0.18, -0.12);
  scope.mesh.rotation.set(-0.5, -0.4, 0);
  yoke.add(scope.mesh);
  return { yoke, tip, pull: (k) => hands.pull(k), kick: (k, t) => gun.kick(k, t) };
}

export async function build({ tier = 'mid', load = loadGLTF } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-rv';
  const [turretFile, hullFile] = await Promise.all(
    [TURRET, HULL].map((url) => Promise.resolve(load(url)).catch(() => null)),
  );
  const hull = hullFile?.scene ? hullFrom(hullFile, own) : null;
  if (hull) inside.add(hull);
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const scope = sight(own, { w: SCREEN.w, h: SCREEN.h, colour: '#ffcf6a', title: 'ROOF GUN' });
  const modelled = turretFile?.scene ? turretFrom(turretFile, own, turn, scope) : null;
  const well = modelled ?? codeRv(own, hull ? new THREE.Group() : inside, turn, scope, tier);

  const rig = createRigLights({
    kind: 'rv',
    tier,
    over: { glass: [{ dir: [0, 1, 0], spread: -1 }], floor: 1 },
    lamps: [
      { at: [0, -0.62, 0.32], range: 1.2, share: 0.5 },
      { at: [0.2, -0.08, -0.02], range: 0.5, share: 0.25, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  lampAt(inside, [0, -0.66, 0.32], '#ffbf73', 0.18);
  return {
    kind: 'rv',
    inside,
    turn,
    eye: EYE,
    rig,
    hull,
    modelled: Boolean(modelled),
    envLook: { sky: [0.05, 0.06, 0.09], ceiling: [0.05, 0.06, 0.09], wall: [0.05, 0.05, 0.06], glow: [0.08, 0.05, 0.02], glass: { dir: [0, 1, 0], spread: -0.6 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      well.yoke.rotation.x = aim.p;
      well.pull(firing);
      well.kick(firing, t);
      if (well.tip) well.tip.emissiveIntensity = locked ? 0.2 : heat * 1.8;
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
