// You, seen from behind: the site's third person, where every world opens
// (V, or the Menu's item, is your own eyes: lib/viewMode). The castle's play
// is first person through and through: the wand is held in the camera's
// frame, a spell flies where the camera looks, a foe's bolt is tested under
// it, a prompt is asked from where it stands. So the step still leaves the
// camera at your eye, and only the picture is taken from behind: frame()
// moves the camera back for the draw (rules/behind.js, never through a
// wall) and hands back what puts it at the eye again, before the next
// step. The wand stays where the step put it, out in front of the figure.
//
// The figure is one of the school's six students (cast/figures.js's
// studentFor), the same one every visit: its seed is kept in this browser
// (ownSeed, `tp-hogwarts-you`), walking at your pace, astride the broom when you fly
// and getting on and off it (play/ride.js), in your house's trim (cast/house.js):
// dressed again when you are sorted.
//
//   ownSeed(store) → this browser's seed for your body (made once, kept in `store`, a localStorage-like)
//   createYou({ rt, scene, camera, house, seed, wand }) → (house(): your house's id, or null; wand(): what the
//     wand carries, play/wandfx.js's carried(), put in your hand for the picture: play/hold.js) { group, seen ('third' | 'first'), turn() → seen,
//     frame(dt, on) → restore(), dispose() }
//   on: what the step left this frame; null when you stand held (a
//     lesson's hold: the camera glides in to your eye), false when the
//     camera is the world's own (the arrival's shots, a check's view: cut
//     there, no glide over someone else's shot):
//     { feet: [x, y, z], yaw, vx, vz, world }            on foot
//     { seat: Object3D (the broom's group), world }     on the broom (getting on or off it
//       as its userData.ride says, its broom userData.broom: play/broom.js; your standing
//       hips told back to it as userData.hips, for it to come under you at)

import * as THREE from 'three';
import { figure, studentFor } from '../cast/figures';
import { BEHIND, NEAR, behindOf } from '../rules/behind';
import { easeView, hidden, isFirst, otherView } from '../../../lib/viewMode';
import { holdWand } from './hold';
import { baseFor, seatOn } from './ride';

const NOTHING = () => {};
const SEAT_DROP = 0.5; // (m under the seat, until the figure has loaded and can be sat properly)

const SEED_KEY = 'tp-hogwarts-you';
export function ownSeed(store = typeof localStorage === 'undefined' ? null : localStorage) {
  if (!store) return 0; // (no storage: the first of them, every time, never a new one a call)
  try {
    const had = Number.parseInt(store.getItem(SEED_KEY) ?? '', 10);
    if (Number.isFinite(had) && had >= 0) return had;
    const made = Math.floor(Math.random() * 1e6);
    store.setItem(SEED_KEY, String(made));
    return made;
  } catch {
    return 0; // (no storage: the first of them, every time)
  }
}

export function createYou({ rt, scene, camera, house = () => null, seed = ownSeed(), wand = null }) {
  const body = studentFor(seed);
  let seen = 'third';
  let k = null; // (the blend: 0 behind, 1 at the eyes)
  // (the group the world holds stays the same one; the figure in it is made again for a new house)
  const group = new THREE.Group();
  group.name = 'hogwarts:you';
  group.visible = false;
  scene.add(group);
  let dressed = house?.() ?? null;
  let boom = null; // (how far back the camera stands, m: in at once to clear a wall, out again over a moment)
  let fig = figure(body, { rt, seed: 3, house: dressed });
  group.add(fig.group);
  const redress = () => {
    const now = house?.() ?? null;
    if (now === dressed) return;
    dressed = now;
    const next = figure(body, { rt, seed: 3, house: now });
    // (the old one kept until the new one has loaded, so you never stand there as nobody)
    next.ready.then((ok) => {
      if (!ok || dressed !== now) return next.dispose();
      group.remove(fig.group);
      fig.dispose();
      fig = next;
      group.add(fig.group);
    });
  };
  const f = new THREE.Vector3();
  const u = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const was = new THREE.Quaternion();
  let lastYaw = null;
  let turn = 0; // (rad/s, + left: how fast you’re turning, for the figure to lean into it)
  let putBack = NOTHING; // (the wand, put back at your eye: play/hold.js)
  const restore = () => {
    putBack();
    putBack = NOTHING;
    camera.position.copy(eye);
    camera.quaternion.copy(was);
  };
  return {
    group,
    get seen() {
      return seen;
    },
    turn() {
      seen = otherView(seen);
      return seen;
    },
    frame(dt, on) {
      const first = isFirst(seen) || !on;
      k = on === false ? 1 : easeView(k ?? (first ? 1 : 0), first, dt);
      redress();
      if (k >= 1) {
        group.visible = false;
        boom = null;
        return NOTHING;
      }
      eye.copy(camera.position);
      was.copy(camera.quaternion);
      f.set(0, 0, -1).applyQuaternion(was);
      u.set(0, 1, 0).applyQuaternion(was);
      const v = behindOf(eye.toArray(), f.toArray(), u.toArray(), on?.world ?? null, on?.seat ? BEHIND.ride : BEHIND.foot);
      // (a post or a doorway’s edge passing behind you pulled the camera in, and it was thrown back out the frame
      // after: it comes in at once, never through a thing, and lets out again over a moment)
      boom = boom == null || v.room < boom ? v.room : boom + (v.room - boom) * (1 - Math.exp(-dt * 4));
      const s = (1 - k * k * (3 - 2 * k)) * (v.room > 1e-6 ? Math.min(1, boom / v.room) : 0);
      camera.position.set(eye.x + (v.pos[0] - eye.x) * s, eye.y + (v.pos[1] - eye.y) * s, eye.z + (v.pos[2] - eye.z) * s);
      camera.up.copy(u);
      camera.lookAt(v.look[0], v.look[1], v.look[2]);
      camera.up.set(0, 1, 0);
      const show = Boolean(on) && !hidden(k) && boom > NEAR;
      group.visible = show;
      if (show) {
        if (on.seat) {
          // (the group where the seat is, and the figure sat in it after its clip: play/ride.js)
          const ride = on.seat.userData.ride ?? null;
          group.quaternion.copy(on.seat.quaternion);
          group.position.copy(on.seat.position);
          fig.set({ base: baseFor(ride), speed: 0, side: 0 });
          fig.tick(dt);
          const body = seatOn(fig, { broom: on.seat.userData.broom ?? null, ride });
          if (body) on.seat.userData.hips = body.hips;
          else fig.group.position.set(0, -SEAT_DROP, 0);
          putBack = holdWand(fig, wand?.(), { eye, riding: true });
          lastYaw = null;
          turn = 0;
        } else {
          fig.group.position.set(0, 0, 0);
          group.position.set(on.feet[0], on.feet[1], on.feet[2]);
          // (the walk looks along (−sin, −cos); the cast faces +z)
          group.rotation.set(0, on.yaw + Math.PI, 0);
          // Resolve travel in the camera's horizontal frame. The shared rig
          // reverses its stride on a backstep and turns its hips on a sidestep.
          const cos = Math.cos(on.yaw);
          const sin = Math.sin(on.yaw);
          const vx = on.vx ?? 0;
          const vz = on.vz ?? 0;
          const dy = lastYaw == null || !(dt > 0) ? 0 : Math.atan2(Math.sin(on.yaw - lastYaw), Math.cos(on.yaw - lastYaw)) / dt;
          lastYaw = on.yaw;
          turn += (Math.max(-6, Math.min(6, dy)) - turn) * (1 - Math.exp(-(dt || 0) * 8));
          fig.set({ base: null, speed: -vx * sin - vz * cos, side: vx * cos - vz * sin, turn });
          fig.tick(dt);
          putBack = holdWand(fig, wand?.(), { eye });
        }
      }
      return restore;
    },
    dispose() {
      dressed = undefined;
      fig.dispose();
      group.removeFromParent();
    },
  };
}
