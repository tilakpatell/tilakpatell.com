// Rick’s portal gun in the cruiser, from its model (the wardrobe’s own,
// credited in data/modelCredits.json), for both renderers: a copy turned and
// sized into the frame ./cruiser.js’s drawn gun is built in, so the hand’s
// fist (./cruiserHands.js) closes round its grip, the cradle on the dash
// takes it and the shot leaves from its emitter. The drawn gun stays for a
// load that fails.
//
//   PORTAL_GUN_URL: the file (in ./cruiser.js’s prefetch, both twins)
//   GUN_GRIP: where the gun’s grip sits from the fist’s (the hand’s
//     userData.grip), as both twins’ holster places it
//   portalGunModel(gltf, Standard) → Group | null: the copy, its emitter along
//     +z, its glass bulb up (+y), the middle of its raked grip on the fist’s
//     bar; maps, emission and light from the file, on the renderer’s
//     `Standard`; the glass a faint shell (userData.noInk); userData.tip at
//     the emitter’s mouth; userData.lift, how far it sits up off the cradle
//     (it lies on its side there, and it is wider than the drawn one)
//   loadPortalGun({ Standard, fallback, load }) → Promise<Group>: the model’s,
//     or `fallback()` (the drawn gun) when the file doesn’t load

import * as THREE from 'three';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';

export const PORTAL_GUN_URL = '/models/wardrobe/portalgun.glb';
export const GUN_GRIP = Object.freeze(new THREE.Vector3(0.015, 0, -0.015));

// The file’s gun, as its scene stands: a metre long along z, its emitter’s
// mouth at the front (−z), the glass bulb on top towards it, the grip at the
// back (+z) raked down and back. Turned half round (the emitter to +z),
// scaled and moved so the grip’s middle (GRIP_AT) lies on the fist’s bar
// by the middle finger (ON_BAR: the hand’s grip point 9 mm along the bar,
// in the gun’s frame, GUN_GRIP and the hand’s scale of 1.25 undone), three
// fingers round it, the little one under its end, the barrel level over
// the knuckles and clear of the first finger.
const SCALE = 0.2;
const GRIP_AT = new THREE.Vector3(0, -0.24, 0.38);
const MOUTH = new THREE.Vector3(0, -0.047, -0.5);
const ON_BAR = new THREE.Vector3(0, (0.009 - GUN_GRIP.x) / 1.25, -GUN_GRIP.z / 1.25);
const LIFT = 0.017;

// the file’s point `p` in the gun’s frame
const fitted = (p) => p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).multiplyScalar(SCALE);

export function portalGunModel(gltf, Standard) {
  let body = false;
  gltf?.scene?.traverse((o) => {
    if (o.isMesh && o.name.startsWith('Gun_')) body = true;
  });
  if (!body) return null;
  const model = cloneScene(gltf);
  const own = new Map();
  // the file’s look on the renderer’s own material: its maps, its emission
  // (the fluid, the emitter’s lights and the dial glowing), both sides
  const finish = (m) => {
    if (own.has(m)) return own.get(m);
    const tuned = new Standard({
      name: m.name, color: m.color, map: m.map, side: m.side,
      roughness: m.roughness, roughnessMap: m.roughnessMap, metalness: m.metalness, metalnessMap: m.metalnessMap,
      normalMap: m.normalMap, normalScale: m.normalScale,
      emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    });
    own.set(m, tuned);
    m.dispose();
    return tuned;
  };
  // the bulb’s glass: clear in the file (nothing at all, drawn as three
  // draws it), so a faint pale shell the fluid shows through, unlined
  const glass = new Standard({ name: 'glass', color: 0xe6fff4, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (/Glass/.test(o.name)) {
      o.material.dispose();
      o.material = glass;
      o.userData.noInk = true;
    } else o.material = finish(o.material);
  });
  const fit = new THREE.Group();
  fit.name = 'portal-gun-model';
  fit.add(model);
  fit.rotation.y = Math.PI;
  fit.scale.setScalar(SCALE);
  fit.position.copy(ON_BAR).sub(fitted(GRIP_AT));
  const gun = new THREE.Group();
  gun.name = 'portal-gun';
  gun.add(fit);
  // the emitter’s mouth, where the shot leaves and the flash sits
  const tip = new THREE.Object3D();
  tip.position.copy(fit.position).add(fitted(MOUTH));
  gun.add(tip);
  gun.userData.tip = tip;
  gun.userData.lift = LIFT;
  return gun;
}

export async function loadPortalGun({ Standard, fallback, load = loadGLTF }) {
  const gltf = await Promise.resolve()
    .then(() => load(PORTAL_GUN_URL))
    .catch(() => null);
  return portalGunModel(gltf, Standard) ?? fallback();
}
