// Walking Granby Ct as your own crew from the universe, as the picture hall
// walks it (./hallwalk.js): the one who steps out of the ship you fly there
// (./crew.js), on the universe's keys and paces, seen over the right
// shoulder or, with V, out of your own eyes. The ground is ./partywalk.js's:
// the lawn and the party, the house through its front doors and up its
// stairs, the court outside the gate. The camera keeps on your side of a
// wall: in a room it comes in closer rather than out through the plaster.
//
// createGranbyWalk({ scene, camera, walk, reduced }) → { on, start(at),
//   stop(), look(dx, dy), stick(x, y), jump(down), first() → bool,
//   update(dt, t), state() → { x, z, y, place }, dispose }
// `scene` is the party's (its metres are the plan's); `walk` is partyWalk's.

import { typing } from '../games/pad';
import { CAM, METRE, chaseView, createJump, easeView } from '../universe/shared/foot';
import { createCrew } from './crew';
import { blocked, groundAt } from './granbyplan';
import { forwardOf } from './hall';
import { pose, stand } from './hallwalk';
import { placeOf, strideOn } from './partywalk';

// the universe's keys on foot (its scene's FOOT_KEYS): A and D turn, Q and E step aside
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyQ: 'stepL', KeyE: 'stepR', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump' };
const EASE = 12; // a second: the camera's follow
const UP = [0, 1, 0];
const NEAR = 0.6; // metres: the closest the camera comes in behind you
const ROOM = 0.25; // and how far it keeps off a wall

// how far along from the head toward where the camera wants to be it can go
// without being in a wall (0…1): checked at steps along the way, as a body
// a little narrower than a walker's, around the camera's own height
export function clearTo(head, pos, walk, steps = 14) {
  let k = 1;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const x = head[0] + (pos[0] - head[0]) * u;
    const y = head[1] + (pos[1] - head[1]) * u;
    const z = head[2] + (pos[2] - head[2]) * u;
    // (a "walker" whose knees to the top of their head reach a span round the camera)
    if (blocked(x, z, y - 1.2, ROOM, walk)) {
      k = (i - 1) / steps;
      break;
    }
  }
  return k;
}

export function createGranbyWalk({ scene, camera, walk, reduced = false }) {
  const crew = createCrew();
  const held = { up: 0, down: 0, left: 0, right: 0, stepL: 0, stepR: 0, run: 0, jump: 0 };
  const jump = createJump(); // (Space as a press: once a press, not again on every landing)
  const stickAt = { x: 0, y: 0 };
  let h = { ...walk.start, y: 0, vy: 0, speed: 0, side: 0 };
  const cam = { pitch: 0.18, first: false, prev: null };
  let on = false;
  let gone = false;
  let me = null; // your own figure, stood
  let asked = 0;
  let touchJump = false;

  const wear = async () => {
    const n = (asked += 1);
    const next = await crew.mine().catch(() => null);
    if (!next || gone || n !== asked) return;
    const made = await crew.make(next.id, next.look).catch(() => null);
    if (!made || gone || n !== asked) return made?.fig.dispose?.();
    me = stand(made.fig, made.spec);
    me.holder.visible = on && !cam.first;
    me.holder.traverse((o) => o.isMesh && (o.castShadow = true));
    scene.add(me.holder);
  };

  const onKey = (down) => (e) => {
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (down && e.code === 'KeyV' && !e.repeat) {
      api.first();
      e.preventDefault();
      return;
    }
    const k = KEYS[e.code];
    if (!k) return;
    held[k] = down ? 1 : 0;
    e.preventDefault();
  };
  const keyDown = onKey(true);
  const keyUp = onKey(false);
  const letGo = () => {
    Object.keys(held).forEach((k) => (held[k] = 0));
    touchJump = false;
  };

  const api = {
    get on() {
      return on;
    },
    // in at a place ({ x, z, yaw }; the plan's start, inside the gate, if none)
    start(at = walk.start) {
      if (on) return;
      on = true;
      h = { x: at.x, z: at.z, yaw: at.yaw ?? 0, y: at.y ?? 0, vy: 0, speed: 0, side: 0 };
      cam.prev = null;
      jump.reset();
      if (me) me.holder.visible = !cam.first;
      else wear();
      window.addEventListener('keydown', keyDown);
      window.addEventListener('keyup', keyUp);
      window.addEventListener('blur', letGo);
    },
    stop() {
      if (!on) return;
      on = false;
      letGo();
      stickAt.x = stickAt.y = 0;
      if (me) me.holder.visible = false;
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', letGo);
    },
    // a drag, as the universe's on foot: round with dx, up and down with dy
    look(dx, dy) {
      h = { ...h, yaw: h.yaw - dx * 0.006 };
      cam.pitch = Math.min(CAM.pitch[1], Math.max(CAM.pitch[0], cam.pitch + dy * 0.004));
    },
    // the touch stick: right and forward, each −1…1 (forward walks, sideways turns)
    stick(x, y) {
      stickAt.x = x;
      stickAt.y = y;
    },
    // the touch jump, held
    jump(down) {
      touchJump = Boolean(down);
    },
    // V: out of your own eyes, or back over the shoulder
    first() {
      cam.first = !cam.first;
      if (me) me.holder.visible = on && !cam.first;
      return cam.first;
    },
    get firstPerson() {
      return cam.first;
    },
    state: () => ({ x: h.x, z: h.z, y: h.y, place: placeOf(h.x, h.z, h.y) }),
    update(dt) {
      if (!on) return;
      jump.hold(held.jump === 1 || touchJump);
      const input = {
        move: Math.max(-1, Math.min(1, held.up - held.down + stickAt.y)),
        turn: Math.max(-1, Math.min(1, held.right - held.left + stickAt.x)),
        strafe: held.stepR - held.stepL,
        run: held.run === 1 || Math.abs(stickAt.y) > 0.92,
        press: jump.press,
      };
      h = strideOn(walk, h, input, dt);
      const f = forwardOf(h.yaw);
      if (me) {
        // (in the air: how far over what's under you, for the animator's jump)
        const air = Math.max(0, h.y - groundAt(h.x, h.z, h.y, walk));
        pose(me, dt, h, f, { n: UP, f, speed: h.speed, side: h.side, h: air * METRE });
        me.holder.visible = !cam.first;
      }
      // the camera: the universe's own on foot, in metres, eased, and kept out of the walls
      const tall = me?.spec.tall ?? 1.8;
      const head = [h.x, h.y + tall * 0.92, h.z];
      const want = chaseView({ head, n: UP, f, pitch: cam.pitch, first: cam.first, metre: 1 });
      if (!cam.first) {
        const reach = Math.hypot(want.pos[0] - head[0], want.pos[1] - head[1], want.pos[2] - head[2]);
        const k = Math.max(NEAR / reach, clearTo(head, want.pos, walk));
        for (let i = 0; i < 3; i++) want.pos[i] = head[i] + (want.pos[i] - head[i]) * k;
        // (and close in, you're hidden: out of your own eyes until it can stand back)
        if (me) me.holder.visible = k * reach > 1.1;
      }
      want.pos[1] = Math.max(h.y + 0.3, want.pos[1]);
      cam.prev = cam.first ? want : easeView(cam.prev, want, dt, EASE, reduced);
      camera.position.fromArray(cam.prev.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(cam.prev.look[0], cam.prev.look[1], cam.prev.look[2]);
    },
    dispose() {
      gone = true;
      api.stop();
      if (me) {
        scene.remove(me.holder);
        me.fig.dispose?.();
      }
      me = null;
    },
  };
  return api;
}
