// A phone, floating just outside the home system, that nothing mentions:
// a yellowed Pixel that says SAMSUNG gAlaxy
// (dickansh/galaxyPhone.js), its lock screen a portal. It's on no list (not
// the universes, the wonders, the nav map, the mini-map, the beacons or the
// tour) and nothing crashes into it: click it, or fly up to it, and the page
// asks for its password (dickansh/PhoneOverlay.jsx).
//
// PHONE: where it is (map units), how big, how near counts as at it, and how
// near flies you into it. createPhone() → { group, update, pick, dispose }.

import * as THREE from 'three';
import { build } from '../dickansh/galaxyPhone';
import { HOME_OUT } from './layout';
import { SUN_SCALE } from './scale';

// Just beyond the belt, above the disc where the flight ceiling lifts (out
// with the home system as it grew about its sun: scale.js's SUN_SCALE, and
// as its ring moved out of the sun's glow: layout.js's HOME_OUT).
// The gap between routes leaves room to reach it without interrupting trips.
const AT = { angle: 2.44, out: 470 * SUN_SCALE * HOME_OUT, up: 60 * SUN_SCALE };
export const PHONE = { at: [Math.cos(AT.angle) * AT.out, AT.up, Math.sin(AT.angle) * AT.out], scale: 45, reach: 110, touch: 45 }; // (reach: about a planet's, 1.9 of half its height)

export function createPhonePicker(group, hit) {
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  const hits = [];
  return (px, py, { w, h }, camera) => {
    group.updateWorldMatrix(true, true);
    point.setFromMatrixPosition(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    // Keep the distant handset tappable when its center is on screen.
    if (-point.z >= camera.near && -point.z <= camera.far) {
      point.applyMatrix4(camera.projectionMatrix);
      const onScreen = Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1;
      const centerX = (1 + point.x) * w / 2;
      const centerY = (1 - point.y) * h / 2;
      if (onScreen && Math.hypot(px - centerX, py - centerY) <= 22) return true;
    }
    pointer.set(2 * px / w - 1, 1 - 2 * py / h);
    ray.setFromCamera(pointer, camera);
    hits.length = 0;
    ray.intersectObjects(hit, false, hits);
    return hits.some((intersection) => {
      const depth = -point.copy(intersection.point).applyMatrix4(camera.matrixWorldInverse).z;
      return depth >= camera.near && depth <= camera.far;
    });
  };
}

export function createPhone() {
  const phone = build();
  const { group } = phone;
  group.position.set(...PHONE.at);
  group.scale.setScalar(PHONE.scale);
  group.rotation.set(0.12, 0.5, -0.18);
  const base = group.rotation.clone();
  return {
    group,
    update(t, camera) {
      // turning slowly, and bobbing, as if dropped out here a while ago
      group.rotation.set(base.x + Math.sin(t * 0.21) * 0.08, base.y + t * 0.09, base.z + Math.sin(t * 0.17) * 0.06);
      group.position.y = PHONE.at[1] + Math.sin(t * 0.33) * 1.6;
      phone.update(t, camera);
    },
    pick: createPhonePicker(group, phone.hit),
    dispose: () => phone.dispose(),
  };
}
