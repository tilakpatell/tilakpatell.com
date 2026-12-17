// A phone, hung at the middle of the Vault: a yellowed Pixel that says
// GRANBY pArsec, a mark of the site’s own (dickansh/galaxyPhone.js), its lock screen a portal. The
// Vault is a pocket of space sealed shut, a short flight out of the home
// system (deep.js's wonder of that kind; vault.js draws its skin and its
// hoops), and the
// phone is its lock: come up to the skin, or press its key beside it, or
// click it from there, and the page asks for its password
// (dickansh/PhoneOverlay.jsx). Till 2026-12-13 it floated loose just past
// the home belt, on no list; the owner asked for a proper place for it, far
// from home and locked (docs/superpowers/specs/2026-12-13-the-phones-vault-design.md).
// Laid 34,500 out, nobody found it; the same day it came in to 3,600, under
// a beacon (docs/decisions/2026-12-13-the-vault-comes-in-under-a-beacon.md),
// which the owner had taken out the day after
// (docs/decisions/2026-12-14-the-vault-has-no-beacon.md).
// The Vault is on the map as any wonder is; where its lock leads is told in
// no file but this one's few.
//
// PHONE: the Vault's id and where it is (map units), how big the handset
// is, the skin's radius, how near counts as at it (`reach`: the prompt, and
// its key), how near asks by itself (`touch`), how near its hoops and the
// handset are drawn (`show`), and how near its skin is
// (`far`: from anywhere in the home system, and well past). createPhone({ small, reduced }) → { group, update, pick, dispose }.

import * as THREE from 'three';
import { build } from '../dickansh/galaxyPhone';
import { wonderById } from './deep';
import { createVault } from './vault';

// The Vault's row: its place and its skin. The handset is as big as it was
// (scale.test.js: bigger than a station), and fits inside the skin with room
// to turn. `reach`, seven of the skin: a ship the autopilot or a jump parks at
// the Vault (ship.js's parkAt, at deep.js's VAULT_PARK: six skins out, 720,
// where it fills the view) is inside it, so arriving is enough
// to be asked for the key. `touch`, a quarter of the skin past it: a ship
// flown at the Vault is asked before it meets it. And the scene un-asks at
// 0.6 of `reach`, which is past `touch`, so backing off to the park and
// coming in again asks again. `show`: past it the hoops are under a pixel
// thick and the handset a few pixels tall, and only the skin is drawn, one
// draw, out to `far`. (phone.test.js holds each.)
const VAULT = wonderById('vault');
export const PHONE = { id: VAULT.id, at: VAULT.at, scale: 45, skin: VAULT.r, reach: VAULT.r * 7, touch: VAULT.r * 1.25, show: 2600, far: 18000 };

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

export function createPhone({ small = false, reduced = false } = {}) {
  const phone = build();
  const vault = createVault({ r: PHONE.skin, small });
  // the Vault and the handset inside it, at the Vault's place
  const group = new THREE.Group();
  group.position.set(...PHONE.at);
  const set = phone.group;
  set.scale.setScalar(PHONE.scale);
  set.rotation.set(0.12, 0.5, -0.18);
  const base = set.rotation.clone();
  group.add(vault.group, set);
  const eye = new THREE.Vector3();
  return {
    group,
    update(t, camera) {
      // from the home system and well past, its skin; from near enough to make them out, its hoops and the handset
      const off = camera ? group.getWorldPosition(eye).distanceTo(camera.position) : 0;
      group.visible = off < PHONE.far;
      if (!group.visible) return;
      const near = off < PHONE.show;
      set.visible = near;
      vault.update(reduced ? 0 : t, near);
      if (!near) return;
      // turning slowly, and bobbing, as if hung there a while ago; with motion
      // reduced the handset and the hoops hold still, and only the screen is lit
      const turn = reduced ? 0 : t;
      set.rotation.set(base.x + Math.sin(turn * 0.21) * 0.08, base.y + turn * 0.09, base.z + Math.sin(turn * 0.17) * 0.06);
      set.position.y = Math.sin(turn * 0.33) * 1.6;
      phone.update(t, camera);
    },
    pick: createPhonePicker(set, [...phone.hit, ...vault.hit]),
    dispose() {
      phone.dispose();
      vault.dispose();
    },
  };
}
