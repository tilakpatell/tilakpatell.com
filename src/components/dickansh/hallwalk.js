// Walking the picture hall: your own two feet on its terrace, seen through
// your own eyes, the popcorn in your hand, and whoever else is in there with
// you, each a person with a tub of their own and their name over them
// (./people.js).
//
// createHallWalk({ hall, camera, scene }) → { on, start(), stop(), look(dx, dy),
//   stick(x, y), munch(), state(), others(list), talking(names), update(dt, t),
//   dispose }
// `hall` is the picture hall's group (./talkies.js): the floor plan
// (./hall.js) is in its metres. state() is where you are, for the room
// ({ x, z, face, moving }); others(list) is who the room says is there.

import * as THREE from 'three';
import { typing } from '../games/pad';
import { EYE, START, headingOf, stepWalk } from './hall';
import { createPeople } from './people';
import { makeBucket } from './popcorn';

const KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
const MUNCH = 0.9; // seconds, the tub to your face and back

export function createHallWalk({ hall, camera, scene }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const held = { f: 0, b: 0, l: 0, r: 0, run: 0 };
  const stickAt = { x: 0, y: 0 };
  const h = { x: START.x, z: START.z, yaw: START.yaw, pitch: 0, moving: false };
  const v = new THREE.Vector3();
  let on = false;
  let stride = 0;
  let munching = 0;

  // the tub in your hand: it rides with the camera, low and to the right
  const bucket = makeBucket({ keep });
  bucket.scale.setScalar(0.8);
  bucket.rotation.y = -Math.PI / 2; // (the name toward you)
  const hand = new THREE.Group();
  hand.add(bucket);
  hand.visible = false;
  camera.add(hand);

  const people = createPeople();
  people.group.visible = false;
  hall.add(people.group);

  const onKey = (down) => (e) => {
    const k = KEYS[e.code];
    if (!k || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    held[k] = down ? 1 : 0;
    e.preventDefault();
  };
  const keyDown = onKey(true);
  const keyUp = onKey(false);
  const letGo = () => Object.keys(held).forEach((k) => (held[k] = 0));

  return {
    get on() {
      return on;
    },
    start() {
      if (on) return;
      on = true;
      // (a step to one side of the door or the other, so friends don't arrive inside each other)
      Object.assign(h, { x: START.x + (Math.random() - 0.5) * 2.6, z: START.z - Math.random() * 0.8, yaw: START.yaw, pitch: 0, moving: false });
      scene.add(camera); // (so what the camera carries is drawn)
      hand.visible = true;
      people.group.visible = true;
      window.addEventListener('keydown', keyDown);
      window.addEventListener('keyup', keyUp);
      window.addEventListener('blur', letGo);
    },
    stop() {
      if (!on) return;
      on = false;
      letGo();
      stickAt.x = stickAt.y = 0;
      hand.visible = false;
      people.group.visible = false;
      scene.remove(camera);
      camera.rotation.order = 'XYZ';
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', letGo);
    },
    // a drag: the eyes turn with it
    look(dx, dy) {
      h.yaw -= dx * 0.0042;
      h.pitch = Math.max(-0.9, Math.min(0.9, h.pitch - dy * 0.0034));
    },
    // the touch stick: right and forward, each −1…1
    stick(x, y) {
      stickAt.x = x;
      stickAt.y = y;
    },
    munch() {
      if (on && munching <= 0) munching = MUNCH;
    },
    // (the way you face, as the room says it: nought along +x, turning toward −z)
    state: () => ({ x: h.x, z: h.z, face: Math.atan2(Math.cos(h.yaw), -Math.sin(h.yaw)), moving: h.moving }),
    others: (list) => people.set(list),
    talking: (names) => people.talking(names),
    update(dt, t) {
      if (!on) return;
      const fwd = held.f - held.b + stickAt.y;
      const right = held.r - held.l + stickAt.x;
      const move = headingOf(h.yaw, Math.max(-1, Math.min(1, fwd)), Math.max(-1, Math.min(1, right)));
      const next = stepWalk(h, { ...move, run: held.run === 1 }, dt);
      Object.assign(h, next);
      if (h.moving) stride += dt * (held.run ? 11 : 8);
      const bob = h.moving ? Math.sin(stride) * 0.035 : 0;
      hall.updateMatrixWorld();
      camera.position.copy(hall.localToWorld(v.set(h.x, EYE + bob, h.z)));
      camera.rotation.order = 'YXZ';
      camera.rotation.set(h.pitch, h.yaw + hall.rotation.y, 0);
      // the tub: swinging a little with your step, up to your face for a handful
      munching = Math.max(0, munching - dt);
      const up = munching > 0 ? Math.sin((1 - munching / MUNCH) * Math.PI) : 0;
      hand.position.set(0.3 - up * 0.2, -0.4 + up * 0.22 + Math.abs(Math.sin(stride * 0.5)) * (h.moving ? 0.012 : 0) + Math.sin(t * 1.3) * 0.003, -0.62 + up * 0.22);
      hand.rotation.set(0.12 + up * 0.5, -0.25, 0.04 - up * 0.2);
      people.update(dt, t, h);
    },
    dispose() {
      this.stop();
      camera.remove(hand);
      hall.remove(people.group);
      people.dispose();
      for (const d of disposables) d.dispose?.();
    },
  };
}
