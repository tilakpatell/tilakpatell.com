// Chewie's seat: the Falcon's dorsal quad-laser well, as it was modelled 1:1
// in Blender (TURRET: the drum and its quilted pads, the round porthole's
// ribbed frame and gasket, the consoles either side with their conduits, the
// grips on their cross-bar, the sight on its arm, the yoke and its two
// barrels); and below the porthole the Falcon's own top hull out to its rim,
// the mandibles ahead, the cockpit's tube out to the right and the dish on the
// left, cut from the same ship the map flies (HULL), which stays put as the
// well turns. (./index.js: what a station is.)
//
// The file's nodes, in the station's frame and metres (the turret's pivot at
// the origin, −z ahead): canopy_frame, console_left, console_right (and their
// _conduits), turret_drum, grips (it pulls as the guns fire), sight_mount (the
// live sight's screen lies on its bezel, facing its +y, the eye), yoke (it
// pitches) holding yoke_housing, barrel_left and barrel_right (each kicks back
// as it fires). Everything but the hull turns with the guns.
//
// If the turret's file never comes, the well is built in code as it was
// (codeWell); if the hull's never comes, nothing stands in for it.
//
//   build({ tier, load }) → Promise<station>; `load(url)` → a glTF or null
//   WELL: where the pivot stands in the hull's file (its metres, nose +z)
//   wellPlates(x, y, z) → the bits cutPlates drops a hull triangle by

import * as THREE from 'three';
import { SMALL } from '../../../lib/heroFile';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { createRigLights } from '../rigLights';
import { cutPlates, seatPaint } from '../vehicles/falconHull';
import { barrels, capGlass, grips, owner, plating, ribbedGlass, sight } from './parts';

export const EYE = [0, 0, 0.05];
export const TURRET = '/models/universe/aboard/falcon-gunner-turret.glb';
// The small file on every level: the large one keeps 281,000 triangles above
// the rim, past a station's 150,000 (the design's A4); this keeps 65,000, and
// is the file the fleet already flies.
export const HULL = SMALL;
// The file's turret ring is a flat round deck 2.75 m across at 2.05 m, its
// middle 3.4 m aft of the file's origin. The drum's foot (0.91 m under the
// pivot) stands on it, so the porthole's lowest edge looks out just over it.
export const WELL = Object.freeze({ x: 0, y: 2.98, z: -3.4 });
// what of the hull is cut away: the file's own turret and guns, which the
// well stands in (inside 2.2 m of the pivot and over the deck), and all that
// lies under the saucer's rim, which the seat never sees
const OWN_GUNS = { r: 2.2, over: 2.12 - WELL.y };
const UNDER = -0.2 - WELL.y;
export const wellPlates = (x, y, z) => (Math.hypot(x, z) < OWN_GUNS.r && y > OWN_GUNS.over ? 1 : 0) | (y < UNDER ? 2 : 0);

const SCREEN = { w: 0.152, h: 0.104, lift: 0.001 };
const KICK = 0.05;
// The file's bare metals, read as brushed gunmetal and not as bronze: the
// well's tungsten strip and its quilted brown pads are all a metal mirrors, so
// each is copied at load (the file and the cache's copy untouched) with its
// base colour lifted a little and cooled, and the porthole lets in a cool
// fill off the stars (STARFILL) to edge the rivets, spokes and jackets.
export const GUNMETAL = Object.freeze({ names: /^(CorellianGunmetal|CorellianDarkMetal|MachinedAluminum|AG2GBarrelSteel)$/, tint: [1.1, 1.15, 1.22] });
export const STARFILL = Object.freeze({ colour: 0xc4d6ff, intensity: 0.9, range: 2.6, at: [0, 0.15, -0.75] });

// the hull, from the file the map flies, in the station's frame: turned to
// face −z and lowered so the turret's pivot is at the origin
function hullFrom(gltf, own) {
  const group = new THREE.Group();
  group.name = 'hull';
  group.rotation.y = Math.PI;
  group.position.set(WELL.x, -WELL.y, WELL.z);
  group.updateMatrix();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material?.name || o.name || '';
    if (/window/i.test(name)) return;
    const plates = cutPlates(o.geometry, group.matrix.clone().multiply(o.matrixWorld), wellPlates);
    if (!plates) return;
    // (the cut is the station's, the paint a copy whose maps the cache keeps)
    const mesh = new THREE.Mesh(own.geo(plates), own.keep(seatPaint(o.material, name)));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.applyMatrix4(o.matrixWorld);
    group.add(mesh);
  });
  return group.children.length ? group : null;
}

// the well from its file: its nodes put in `turn`, the moving parts found by
// name, the muzzles' heat a material of the station's own
function wellFrom(gltf, own, turn, scope) {
  const copy = gltf.scene.clone(true);
  const find = (name) => copy.getObjectByName(name) ?? null;
  const yoke = find('yoke');
  const barrelsOf = ['barrel_left', 'barrel_right'].map(find).filter(Boolean);
  const hands = find('grips');
  const mount = find('sight_mount');
  if (!yoke || barrelsOf.length !== 2 || !hands || !mount) return null;
  const cooled = new Map();
  copy.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (!m || !GUNMETAL.names.test(m.name ?? '')) return;
    if (!cooled.has(m)) {
      const c = own.keep(m.clone());
      c.color.multiply(new THREE.Color().setRGB(...GUNMETAL.tint));
      cooled.set(m, c);
    }
    o.material = cooled.get(m);
  });
  // (the muzzles glow as they heat: a copy of their blued steel, the station's)
  let tip = null;
  for (const b of barrelsOf)
    b.traverse((o) => {
      if (!o.isMesh || !/muzzle/i.test(o.material?.name ?? '')) return;
      tip ??= own.keep(Object.assign(o.material.clone(), { emissive: new THREE.Color(0xff4a3d), emissiveIntensity: 0 }));
      o.material = tip;
    });
  // the sight's screen on its bezel, facing the eye
  scope.mesh.geometry.rotateX(-Math.PI / 2);
  scope.mesh.position.set(0, SCREEN.lift, 0);
  mount.add(scope.mesh);
  for (const c of [...copy.children]) turn.add(c);
  const rest = barrelsOf.map((b) => b.position.z);
  const grip = hands.rotation.x;
  return {
    yoke,
    tip,
    pull(k) {
      hands.rotation.x = grip - 0.035 * k;
    },
    kick(k, t) {
      barrelsOf.forEach((b, i) => {
        b.position.z = rest[i] + k * KICK * Math.max(0, Math.sin(t * 40 + i * 1.7));
      });
    },
  };
}

// the well as it was built in code, for a turret's file that never came
function codeWell(own, turn, scope) {
  const frame = own.mat(new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.6, metalness: 1 }));
  turn.add(ribbedGlass(own, { radius: 1, yaw: [-1.35, 1.35], tilt: [0.12, 2.05], ribs: 8, rings: 3, frame }));
  const wallMat = plating(own, { base: '#55524c', cols: 4, rows: 2, seed: 8, rx: 6, ry: 1, grime: 0.6 });
  wallMat.side = THREE.DoubleSide;
  const drum = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.03, 1.03, 1.9, 48, 1, true, Math.PI + 1.35, Math.PI * 2 - 2.7)), wallMat);
  drum.position.y = 0.07;
  turn.add(drum);
  const sill = new THREE.Mesh(own.geo(new THREE.CylinderGeometry(1.03, 0.98, 0.56, 48, 1, true)), wallMat);
  sill.position.y = -0.7;
  turn.add(sill);
  turn.add(new THREE.Mesh(own.geo(new THREE.SphereGeometry(1.03, 32, 12, 0, Math.PI * 2, 0, 0.14)), wallMat));
  const metal = own.mat(new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.35, metalness: 1 }));
  const rubber = own.mat(new THREE.MeshStandardMaterial({ color: 0x1b1a19, roughness: 0.9, metalness: 0 }));
  const hands = grips(own, { metal, rubber, at: [0, -0.32, -0.5], apart: 0.42 });
  turn.add(hands.group);
  scope.mesh.position.set(0.32, -0.34, -0.6);
  scope.mesh.rotation.set(-0.45, -0.45, 0);
  turn.add(scope.mesh);
  const yoke = new THREE.Group();
  yoke.position.set(0, 0.62, 0.1);
  turn.add(yoke);
  const gunMat = own.mat(new THREE.MeshStandardMaterial({ color: 0x4b4a47, roughness: 0.45, metalness: 1 }));
  const tip = own.mat(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 1, emissive: 0xff4a3d, emissiveIntensity: 0 }));
  const pairs = [-1, 1].map((side) => {
    const b = barrels(own, { count: 2, length: 2.4, radius: 0.06, apart: 0.22, mat: gunMat, tip });
    b.group.position.set(side * 0.62, 0, 0);
    yoke.add(b.group);
    return b;
  });
  yoke.add(new THREE.Mesh(own.geo(new THREE.BoxGeometry(1.5, 0.32, 0.7)), gunMat));
  return {
    yoke,
    tip,
    pull: (k) => hands.pull(k),
    kick: (k, t) => pairs.forEach((b) => b.kick(k, t)),
  };
}

export async function build({ tier = 'mid', load = loadGLTF } = {}) {
  const own = owner();
  const inside = new THREE.Group();
  inside.name = 'station-falcon';
  const [turretFile, hullFile] = await Promise.all([TURRET, HULL].map((url) => Promise.resolve(load(url)).catch(() => null)));
  // ── the hull, fixed ──
  const hull = hullFile?.scene ? hullFrom(hullFile, own) : null;
  if (hull) inside.add(hull);

  // ── the well, turning with the guns ──
  const turn = new THREE.Group();
  turn.name = 'turn';
  inside.add(turn);
  const scope = sight(own, { w: SCREEN.w, h: SCREEN.h, colour: '#ffb347', title: 'QUAD LASERS', crt: true });
  const modelled = turretFile?.scene ? wellFrom(turretFile, own, turn, scope) : null;
  const well = modelled ?? codeWell(own, turn, scope);
  // (the porthole's pane, behind the frame's gasket; the code's well has its own)
  if (modelled) turn.add(capGlass(own));
  // (the stars' cool light in at the porthole, turning with it: GUNMETAL)
  const starfill = new THREE.PointLight(STARFILL.colour, STARFILL.intensity, STARFILL.range, 2);
  starfill.name = 'starfill';
  starfill.position.set(...STARFILL.at);
  turn.add(starfill);

  // ── the light: the drum's strip lamp over the seat, the consoles' glow ──
  const rig = createRigLights({
    kind: 'falcon',
    tier,
    over: { glass: [{ dir: [0, 0, -1], spread: 0.35 }], floor: 0.2 },
    lamps: [
      { at: [0, 0.38, 0.55], range: 2.4, share: 0.8 },
      { at: [-0.62, -0.38, -0.5], range: 0.9, share: 0.35, accent: true },
      { at: [0.62, -0.38, -0.5], range: 0.9, share: 0.35, accent: true },
      { at: [0.3, -0.25, -0.5], range: 0.6, share: 0.25, accent: true },
    ],
    shadows: tier === 'high' || tier === 'ultra',
  });
  inside.add(rig.group);
  return {
    kind: 'falcon',
    inside,
    turn,
    eye: EYE,
    rig,
    hull,
    modelled: Boolean(modelled),
    envLook: { sky: [0.03, 0.035, 0.06], wall: [0.03, 0.028, 0.026], glow: [0.1, 0.07, 0.03], glass: { dir: [0, 0, -1], spread: 0.35 } },
    update(dt, t, { aim, heat = 0, locked = false, firing = 0, read = null }) {
      turn.rotation.y = aim.y;
      well.yoke.rotation.x = aim.p;
      well.pull(firing);
      well.kick(firing, t);
      if (well.tip) well.tip.emissiveIntensity = locked ? 0.2 : heat * 1.6;
      scope.tick(t, read);
    },
    dispose() {
      rig.dispose();
      own.dispose();
    },
  };
}
