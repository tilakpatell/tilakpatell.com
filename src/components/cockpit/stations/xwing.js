// Artoo's seat: the astromech socket behind the X-wing's pilot, rebuilt on real
// hero GLBs and a 1:1 Blender machined turret collar (TURRET: beveled silver
// dome band, royal-blue anodized panels, holo-scope bezel, twin fluted laser
// cannon yoke; HULL: the real X-wing exterior; LUKE: the real pilot seated in
// the cockpit ahead; R2: the real R2-D2 dome nestled in the socket). (./index.js:
// what a station is.)
//
// If any file fails to load, a compact procedural stand-in takes its place so
// offline tests and degraded loads never throw.

import * as THREE from 'three';
import { applyAnisotropy } from '../../../lib/three/webgpuParity';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { createRigLights } from '../rigLights';
import { glassMat } from '../kit';
import { barrels, lampAt, owner, plating, scatterBoxes, shell, sight } from './parts';

export const EYE = [0, 0.02, 0];
export const TURRET = '/models/universe/aboard/xwing-artoo-turret.glb';
export const HULL = '/models/universe/xwing-traffic.glb';
export const LUKE = '/models/galaxy/crew/luke.glb';
export const R2 = '/models/galaxy/surface/r2d2.glb';

const FOIL = 0.23;
const XWING_LENGTH = 13.4;
const LUKE_HEIGHT = 1.72;
const R2_HEIGHT = 1.09;
const SCREEN = { w: 0.13, h: 0.08, lift: 0.004 };
const KICK = 0.045;

// Clone a loaded GLTF scene into a station group, sharing cached geometries/maps.
function cloneReal(gltf, { cast = true, receive = true } = {}) {
  if (!gltf?.scene) return null;
  const copy = gltf.scene.clone(true);
  copy.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    o.receiveShadow = receive;
    if (o.material) {
      const m = o.material.clone();
      if (/window|glass|canopy/i.test(m.name ?? '') || /window|glass|canopy/i.test(o.name ?? '')) {
        m.transparent = true;
        m.opacity = Math.min(m.opacity ?? 0.22, 0.24);
        m.depthWrite = false;
        if ('roughness' in m) m.roughness = 0.06;
        if ('metalness' in m) m.metalness = 0.08;
      }
      o.material = m;
    }
  });
  applyAnisotropy(copy, 16);
  return copy;
}

function fitToAxis(obj, axis, targetSize) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const cur = size[axis];
  if (!(cur > 0)) return box;
  const s = targetSize / cur;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

function hullFrom(hullFile, lukeFile) {
  const group = new THREE.Group();
  group.name = 'xwing-real-hull';
  const ship = cloneReal(hullFile);
  if (!ship) return null;
  // Orient nose toward -z (xwing-traffic.glb faces +z), scale to canon 13.4 m, shift forward so canopy/Luke sit ahead of Artoo.
  ship.rotation.y = Math.PI;
  const b0 = fitToAxis(ship, 'z', XWING_LENGTH);
  const c0 = b0.getCenter(new THREE.Vector3());
  ship.position.set(-c0.x, -b0.max.y + 0.12, -c0.z - 0.95);
  group.add(ship);

  const luke = cloneReal(lukeFile);
  if (luke) {
    luke.name = 'luke-pilot';
    const bl = fitToAxis(luke, 'y', LUKE_HEIGHT);
    const cl = bl.getCenter(new THREE.Vector3());
    // Seated facing forward (-z) inside the canopy just ahead of Artoo's socket.
    luke.rotation.y = Math.PI;
    luke.position.set(-cl.x, -bl.max.y - 0.18, -1.55 - cl.z);
    group.add(luke);
  }
  return group;
}

function turretFrom(turretFile, r2File, own, turn, scope) {
  const copy = cloneReal(turretFile);
  if (!copy) return null;
  const find = (name) => copy.getObjectByName(name) ?? null;
  const yoke = find('turret_yoke');
  const mount = find('r2_scope_mount');
  if (!yoke || !mount) return null;

  const barrelsNode = find('yoke_barrels') ?? yoke;
  let tip = null;
  barrelsNode.traverse((o) => {
    if (!o.isMesh || !/muzzle|heat|blued|tip/i.test(o.material?.name ?? '')) return;
    tip ??= own.keep(Object.assign(o.material.clone(), { emissive: new THREE.Color(0x7fd4ff), emissiveIntensity: 0 }));
    o.material = tip;
  });

  // Real R2-D2 nestled inside the astromech collar (rim around y = -0.44).
  const r2 = cloneReal(r2File);
  if (r2) {
    r2.name = 'r2d2-dome';
    const br = fitToAxis(r2, 'y', R2_HEIGHT);
    const cr = br.getCenter(new THREE.Vector3());
    r2.rotation.y = Math.PI;
    r2.position.set(-cr.x, -br.max.y - 0.14, -cr.z);
    turn.add(r2);
  }

  // Mount live R2 TURRET scope screen cleanly proud of the Blender bezel facing the eye.
  const housing = find('r2_scope_housing');
  if (housing) {
    const hb = new THREE.Box3().setFromObject(housing);
    const hc = hb.getCenter(new THREE.Vector3());
    scope.mesh.position.copy(hc).add(new THREE.Vector3(0, 0.01, 0.025));
    scope.mesh.lookAt(EYE[0], EYE[1], EYE[2]);
    turn.add(scope.mesh);
  } else {
    scope.mesh.position.set(0, 0, SCREEN.lift + 0.016);
    mount.add(scope.mesh);
  }
  for (const c of [...copy.children]) turn.add(c);
  const restZ = barrelsNode.position.z;
  return {
    yoke,
    tip,
    kick(k, t) {
      barrelsNode.position.z = restZ + k * KICK * Math.max(0, Math.sin(t * 42));
    },
  };
}

// Compact procedural fallback (offline tests / missing files only).
function codeXwing(own, inside, turn, scope, tier) {
  const hullMat = plating(own, { base: '#c9c6bd', cols: 5, rows: 3, seed: 31, rx: 3, ry: 2, grime: 0.45, scuffs: 60 });
  const darkMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.7, metalness: 0.45 }));
  const redMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xb3352b, roughness: 0.6, metalness: 0.2 }));
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x55575a, roughness: 0.4, metalness: 0.8 }));
  const spine = new THREE.Mesh(own.geo(new THREE.BoxGeometry(1.25, 0.7, 3.2)), hullMat);
  spine.position.set(0, -0.65, 0.6);
  inside.add(spine);
  const noseGeo = own.geo(new THREE.CylinderGeometry(0.28, 0.62, 6.5, 4, 1));
  noseGeo.rotateY(Math.PI / 4);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.scale.set(1.2, 0.85, 1);
  nose.position.set(0, -0.62, -4.2);
  inside.add(nose);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.02, 0.1, 4.2)), redMat);
    stripe.position.set(side * 0.55, -0.55, -3.3);
    stripe.rotation.y = side * -0.05;
    inside.add(stripe);
  }
  const canopy = new THREE.Group();
  canopy.position.set(0, -0.28, -1.35);
  canopy.scale.set(1, 1, 2.2);
  inside.add(canopy);
  canopy.add(shell(own, [[0, 0.32], [0.18, 0.31], [0.38, 0.22], [0.48, 0.02], [0.5, -0.1]], own.mat(glassMat({ opacity: 0.1, rim: 0.22, tint: '#58697a' })), { segments: 12 }));
  const wingGeo = own.geo(new THREE.BoxGeometry(4.6, 0.07, 1.4));
  wingGeo.translate(2.3, 0, 0);
  for (const side of [-1, 1]) {
    for (const up of [1, -1]) {
      const root = new THREE.Group();
      root.position.set(side * 0.62, -0.62 + up * 0.18, 1.1);
      root.rotation.z = side * up * FOIL;
      root.scale.x = side;
      inside.add(root);
      root.add(new THREE.Mesh(wingGeo, hullMat));
      const cannon = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(0.04, 0.06, 4, 12)), gunMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(4.62, 0, -1.6);
      root.add(cannon);
    }
  }
  inside.add(scatterBoxes(own, darkMat, {
    count: tier === 'low' ? 10 : 20,
    seed: 12,
    place: (r) => ({ at: [(r() - 0.5) * 1.1, -0.29, (r() - 0.3) * 3], size: [0.08 + r() * 0.3, 0.03, 0.06 + r() * 0.3] }),
  }));
  const domeMat = own.mat(new THREE.MeshStandardMaterial({ color: 0xd9dbe0, roughness: 0.3, metalness: 0.75 }));
  turn.add(shell(own, [[0.36, -0.52], [0.35, -0.42], [0.32, -0.34], [0.27, -0.3]], domeMat, { segments: 32 }));
  scope.mesh.position.set(0.2, -0.27, -0.3);
  scope.mesh.rotation.set(-0.7, -0.5, 0);
  turn.add(scope.mesh);
  const yoke = new THREE.Group();
  yoke.position.set(0, 0.3, 0.22);
  turn.add(yoke);
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0x7fd4ff, emissiveIntensity: 0, roughness: 0.3 }));
  const pair = barrels(own, { count: 2, length: 1.2, radius: 0.022, apart: 0.42, mat: gunMat, tip });
  yoke.add(pair.group);
  yoke.add(new THREE.Mesh(own.geo(new THREE.BoxGeometry(0.5, 0.08, 0.24)), domeMat));
  return { yoke, tip, kick: (k, t) => pair.kick(k, t) };
}

export async function build({ tier = 'mid', load = loadGLTF } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-xwing';
  const [turretFile, hullFile, lukeFile, r2File] = await Promise.all(
    [TURRET, HULL, LUKE, R2].map((url) => Promise.resolve(load(url)).catch(() => null)),
  );
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const scope = sight(own, { w: SCREEN.w, h: SCREEN.h, colour: '#7fd4ff', title: 'R2 TURRET' });

  const hull = hullFile?.scene ? hullFrom(hullFile, lukeFile) : null;
  if (hull) inside.add(hull);
  const modelled = turretFile?.scene ? turretFrom(turretFile, r2File, own, turn, scope) : null;
  const well = modelled ?? codeXwing(own, hull ? new THREE.Group() : inside, turn, scope, tier);

  const rig = createRigLights({
    kind: 'xwing',
    tier,
    over: { glass: [{ dir: [0, 1, 0], spread: -0.2 }], floor: 0.6 },
    lamps: [
      { at: [0.2, -0.24, -0.26], range: 0.8, share: 0.4, accent: true },
      { at: [-0.2, -0.3, -0.1], range: 0.7, share: 0.3 },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  const eyeLamp = lampAt(turn, [-0.2, -0.36, -0.24], '#ff3b30', 0.05);
  lampAt(turn, [0.22, -0.36, -0.22], '#5cc8ff', 0.05);
  return {
    kind: 'xwing',
    inside,
    turn,
    eye: EYE,
    rig,
    hull,
    modelled: Boolean(modelled),
    envLook: { sky: [0.03, 0.035, 0.06], wall: [0.06, 0.06, 0.065], ceiling: [0.04, 0.045, 0.06], glow: [0.02, 0.05, 0.09], glass: { dir: [0, 1, 0], spread: -0.1 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      well.yoke.rotation.x = aim.p;
      well.kick(firing, t);
      if (well.tip) well.tip.emissiveIntensity = locked ? 0.2 : heat * 2;
      eyeLamp.material.opacity = 0.5 + 0.4 * Math.sin(t * (firing ? 18 : 3));
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
