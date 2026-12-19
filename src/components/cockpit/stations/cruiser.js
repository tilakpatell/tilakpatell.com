// Morty's seat: swung down into the space cruiser's belly gun bubble, rebuilt
// on the real Space Cruiser exterior hull (HULL: `Hull_*` saucer nodes only,
// keeping station tris under 150k) and a 1:1 Blender ribbed pod frame, contoured
// stitched-leather bucket seat, grips & twin underside fluted cannons (TURRET).
// (./index.js: what a station is.)

import * as THREE from 'three';
import { applyAnisotropy } from '../../../lib/three/webgpuParity';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { createRigLights } from '../rigLights';
import { barrels, grips, lampAt, owner, paneGlass, plating, ribbedGlass, scatterBoxes, shell, sight } from './parts';

export const EYE = [0, -0.05, 0.05];
export const TURRET = '/models/universe/aboard/cruiser-belly-turret.glb';
export const HULL = '/games/meshy/cruiser.glb';

const SAUCER_SPAN = 6.2;
const SCREEN = { w: 0.11, h: 0.07, lift: 0.004 };
const KICK = 0.045;

// Keep only the exterior saucer `Hull_*` nodes (drops cabin interior, yoke, shifter & bubble glass).
function hullFrom(gltf) {
  if (!gltf?.scene) return null;
  const group = new THREE.Group();
  group.name = 'cruiser-real-hull';
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh || !o.name.startsWith('Hull_')) return;
    const mesh = new THREE.Mesh(o.geometry, o.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.applyMatrix4(o.matrixWorld);
    group.add(mesh);
  });
  if (!group.children.length) return null;
  const b0 = new THREE.Box3().setFromObject(group);
  const s0 = b0.getSize(new THREE.Vector3());
  if (!(s0.x > 0)) return null;
  const scale = SAUCER_SPAN / Math.max(s0.x, s0.z);
  group.scale.setScalar(scale);
  group.updateMatrixWorld(true);
  const b1 = new THREE.Box3().setFromObject(group);
  const c1 = b1.getCenter(new THREE.Vector3());
  // Position saucer belly directly over the turret pod collar at y = +0.28.
  group.position.set(-c1.x, 0.28 - b1.min.y, -c1.z);
  applyAnisotropy(group, 16);
  return group;
}

function turretFrom(gltf, own, turn, scope) {
  if (!gltf?.scene) return null;
  const copy = gltf.scene.clone(true);
  copy.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.material && o.material.emissiveIntensity > 0.35) {
      const m = own.keep(o.material.clone());
      m.emissiveIntensity = 0.35;
      o.material = m;
    }
  });
  applyAnisotropy(copy, 16);
  const find = (name) => copy.getObjectByName(name) ?? null;
  const yoke = find('turret_yoke');
  const hands = find('grips');
  const mount = find('sight_mount');
  if (!yoke || !hands || !mount) return null;

  const gun = find('yoke_twin_cannons') ?? yoke;
  let tip = null;
  gun.traverse((o) => {
    if (!o.isMesh || !/muzzle|emit|core|heat|tip/i.test(o.material?.name ?? '')) return;
    tip ??= own.keep(Object.assign(o.material.clone(), { emissive: new THREE.Color(0x9df06b), emissiveIntensity: 0 }));
    o.material = tip;
  });

  const housing = find('sight_housing');
  if (housing) {
    const hb = new THREE.Box3().setFromObject(housing);
    const hc = hb.getCenter(new THREE.Vector3());
    scope.mesh.position.copy(hc).add(new THREE.Vector3(0.0, 0.01, 0.035));
    scope.mesh.lookAt(EYE[0], EYE[1], EYE[2]);
    turn.add(scope.mesh);
  } else {
    scope.mesh.position.set(0, 0, SCREEN.lift + 0.016);
    mount.add(scope.mesh);
  }
  for (const c of [...copy.children]) turn.add(c);
  // Crystal-clear spherical bubble glass behind the Blender chamfered mullions (no extra frame ribs).
  turn.add(ribbedGlass(own, { radius: 0.61, yaw: [-Math.PI, Math.PI], tilt: [0.95, 3.05], ribs: 0, rings: 0, glass: paneGlass(own) }));
  const restZ = gun.position.z;
  const gripX = hands.rotation.x;
  return {
    yoke,
    tip,
    pull: (k) => { hands.rotation.x = gripX - 0.04 * k; },
    kick: (k, t) => { gun.position.z = restZ + k * KICK * Math.max(0, Math.sin(t * 42)); },
  };
}

function codeCruiser(own, inside, turn, scope, tier) {
  const hullMat = plating(own, { base: '#8f9a8a', cols: 5, rows: 3, seed: 41, rx: 6, ry: 3, grime: 0.55, scuffs: 50 });
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x2f3430, roughness: 0.65, metalness: 0.5 }));
  const glowMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x0f1a10, emissive: 0x7dff6a, emissiveIntensity: 1.6, roughness: 0.4 }));
  inside.add(shell(own, [[0.62, 0.42], [1.2, 0.55], [2.6, 0.72], [4, 0.82], [4.6, 0.9], [4.8, 1.05]], hullMat));
  const ring = new THREE.Mesh(own.geo(new THREE.TorusGeometry(2.2, 0.07, 10, 96)), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.66;
  inside.add(ring);
  inside.add(scatterBoxes(own, darkMat, {
    count: tier === 'low' ? 12 : 24,
    seed: 9,
    place: (r) => {
      const a = r() * Math.PI * 2;
      const d = 1.1 + r() * 3.2;
      return { at: [Math.cos(a) * d, 0.5 + (d / 4.6) * 0.32, Math.sin(a) * d], size: [0.12 + r() * 0.4, 0.05, 0.1 + r() * 0.25], spin: -a };
    },
  }));
  const frame = own.mat(new THREE.MeshStandardMaterial({ color: 0x3c463a, roughness: 0.5, metalness: 0.65 }));
  turn.add(ribbedGlass(own, { radius: 0.62, yaw: [-Math.PI, Math.PI], tilt: [0.95, 3.05], ribs: 8, rings: 3, frame, tube: 0.012 }));
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x8e978c, roughness: 0.35, metalness: 0.85 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x1d1f1c, roughness: 0.9 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.33, -0.32], apart: 0.36 });
  turn.add(hands.group);
  scope.mesh.position.set(0.2, -0.24, -0.34);
  scope.mesh.rotation.set(-0.6, -0.45, 0);
  turn.add(scope.mesh);
  const yoke = new THREE.Group();
  yoke.position.set(0, -0.5, -0.05);
  turn.add(yoke);
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x55605a, roughness: 0.4, metalness: 0.8 }));
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x1a221a, emissive: 0x9df06b, emissiveIntensity: 0, roughness: 0.3 }));
  const pair = barrels(own, { count: 2, length: 1.3, radius: 0.04, apart: 0.24, mat: gunMat, tip });
  yoke.add(pair.group);
  yoke.add(new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.4, 0.16, 0.34)), gunMat));
  return { yoke, tip, glowMat, pull: (k) => hands.pull(k), kick: (k, t) => pair.kick(k, t) };
}

export async function build({ tier = 'mid', load = loadGLTF } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-cruiser';
  const [turretFile, hullFile] = await Promise.all(
    [TURRET, HULL].map((url) => Promise.resolve(load(url)).catch(() => null)),
  );
  const hull = hullFile?.scene ? hullFrom(hullFile) : null;
  if (hull) inside.add(hull);
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const scope = sight(own, { w: SCREEN.w, h: SCREEN.h, colour: '#9df06b', title: 'BELLY GUN' });
  const modelled = turretFile?.scene ? turretFrom(turretFile, own, turn, scope) : null;
  const well = modelled ?? codeCruiser(own, hull ? new THREE.Group() : inside, turn, scope, tier);

  const rig = createRigLights({
    kind: 'cruiser',
    tier,
    over: { glass: [{ dir: [0, -1, 0], spread: -0.3 }], floor: 0.15 },
    lamps: [
      { at: [0, 0.4, 0], range: 1.6, share: 0.7, accent: true },
      { at: [0, -0.12, -0.28], range: 0.5, share: 0.3, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  lampAt(inside, [0, 0.42, 0], '#9dff8a', 0.12);
  return {
    kind: 'cruiser',
    inside,
    turn,
    eye: EYE,
    rig,
    hull,
    modelled: Boolean(modelled),
    envLook: { sky: [0.03, 0.035, 0.05], ceiling: [0.06, 0.08, 0.06], glow: [0.04, 0.12, 0.05], glass: { dir: [0, -1, 0], spread: -0.2 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      well.yoke.rotation.x = aim.p;
      well.pull(firing);
      well.kick(firing, t);
      if (well.tip) well.tip.emissiveIntensity = locked ? 0.2 : heat * 1.8;
      if (well.glowMat) well.glowMat.emissiveIntensity = 1.4 + 0.25 * Math.sin(t * 2.2);
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
