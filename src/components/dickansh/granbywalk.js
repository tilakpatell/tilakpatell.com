// Walking Granby Ct as your own crew from the universe, as the picture hall
// walks it (./hallwalk.js): the one who steps out of the ship you fly there
// (./crew.js), on the hall's keys (W and S go, A and D step aside, the
// arrows or Q and E turn) and the universe's paces, seen over the right
// shoulder or, with V, out of your own eyes. The ground is ./partywalk.js's:
// the lawn and the party, the house through its front doors and up its
// stairs, the court outside the gate. The camera keeps on your side of a
// wall: in a room it comes in closer rather than out through the plaster.
//
//
// Whoever else is at the party, online (./useWalkOnline.js), walks it too,
// drawn as who they chose with their name over them, eased to where the
// room says they are, at its height (the dais, the house's floors); until
// their figure has loaded they're a plain person (./people.js).
//
// createGranbyWalk({ scene, camera, walk, reduced }) → { on, start(at),
//   stop(), look(dx, dy), stick(x, y), jump(down), first() → bool,
//   update(dt, t), state() → { x, z, y, face, moving, speed, place, inside },
//   who() → { party, index, id, look } | null, swap() → Promise, rewear() →
//   Promise, dress(look | null) → Promise | null, others(list), dispose }
// dress(look): you're drawn as one of the site's own people in `look`
// ({ shirt, legs }) until dress(null) (the Tiffin Room's whites on the job).
// `scene` is the party's (its metres are the plan's); `walk` is partyWalk's.
// others(list): the room's rows ({ id, name, x, z, y, face, moving, speed,
// who, look }), face nought along +x as the site's rooms say it.

import { typing } from '../games/pad';
import { CAM, FOOT, METRE, chaseView, createJump } from '../universe/shared/foot';
import { WHO_KEY, YOU, createCrew, nextWho } from './crew';
import { local } from '../../lib/hooks';
import { createPeople, nameTag } from './people';
import { blocked, groundAt } from './granbyplan';
import { forwardOf } from './hall';
import { KEYS, pose, stand } from './hallwalk';
import { MAX_DT, STEP_DT, indoors, placeOf, strideOn } from './partywalk';
import { chasePose, follow, share, walked } from './pacing';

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
  let mine = null; // who you walk as ({ party, index, id, look }), once loaded

  // the others, as the universe's figures: id → { key, s (stood, once loaded), to, x, z, y, face, speed }
  const people = createPeople();
  people.group.visible = false;
  people.group.userData.friend = true;
  scene.add(people.group);
  const others = new Map();
  let rows = [];
  const drop = (id) => {
    const o = others.get(id);
    if (!o) return;
    others.delete(id);
    o.gone = true;
    if (o.s) {
      scene.remove(o.s.holder);
      o.s.fig.dispose?.();
    }
    o.tag?.dispose();
  };
  // (the plain people are whoever has no figure of the universe's yet)
  const plainly = () => people.set(rows.filter((row) => !others.get(row.id)?.s));

  // (a look worn over who you are, while it's asked for: the Tiffin Room's
  // whites on the job; null: yourself, as you chose)
  let dressed = null;
  const wear = async () => {
    const n = (asked += 1);
    const own = await crew.mine().catch(() => null);
    // (dressed: one of the site's own people, in your own body if you walk as yourself)
    const next = own && dressed ? { ...own, id: YOU.id, look: { body: own.id === YOU.id ? (own.look?.body ?? 'man') : 'man', ...dressed } } : own;
    if (!next || gone || n !== asked) return;
    const made = await crew.make(next.id, next.look).catch(() => null);
    if (!made || gone || n !== asked) return made?.fig.dispose?.();
    if (me) {
      me.holder.removeFromParent();
      me.fig.dispose?.();
    }
    mine = next;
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
      people.group.visible = true;
      for (const o of others.values()) if (o.s) o.s.holder.visible = true;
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
      // (the others stay, stepped by keep(): sat at a table or at a station in the Tiffin House
      // you still see them, and they you; off foot altogether, ./useWalkOnline.js clears them)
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
    // (the way you face, as the room says it: nought along +x, turning toward −z)
    state: () => ({
      x: h.x,
      z: h.z,
      y: h.y,
      face: Math.atan2(Math.cos(h.yaw), -Math.sin(h.yaw)),
      moving: Math.abs(h.speed) + Math.abs(h.side) > 0.2 * METRE,
      speed: Math.abs(h.speed) / METRE,
      place: placeOf(h.x, h.z, h.y),
      inside: indoors(h.x, h.z),
    }),
    who: () => mine,
    // the next of your ship's two and yourself (./crew.js), and yourself again in a new look
    async swap() {
      const now = await crew.mine().catch(() => null);
      if (!now || now.party.length < 2) return;
      local.set(WHO_KEY, nextWho(now));
      await wear();
    },
    rewear: () => wear(),
    // wear `look` ({ shirt, legs } by ./crew.js's ids) over who you are, or, null, be yourself again
    dress(look) {
      if (JSON.stringify(look ?? null) === JSON.stringify(dressed)) return null;
      dressed = look ?? null;
      return wear();
    },
    others(list) {
      const seen = new Set();
      rows = [];
      for (const row of list ?? []) {
        if (!row || !Number.isFinite(row.x) || !Number.isFinite(row.z)) continue;
        seen.add(row.id);
        const key = `${row.who ?? ''}|${row.name}|${row.look ? JSON.stringify(row.look) : ''}`;
        let o = others.get(row.id);
        if (o && o.key !== key) {
          drop(row.id);
          o = null;
        }
        if (!o) {
          o = { key, s: null, to: row, gone: false, x: row.x, z: row.z, y: row.y ?? 0, face: row.face ?? 0, speed: 0 };
          others.set(row.id, o);
          // (who they are, once they've said: until then, and until it's loaded, a plain person)
          if (row.who) {
            const them = o;
            crew
              .make(row.who, row.look ?? null)
              .then(({ fig, spec }) => {
                if (them.gone || gone) return fig.dispose?.();
                them.s = stand(fig, spec);
                them.s.holder.userData.friend = true; // (kept drawn at a station: ./herostage.js)
                them.tag = nameTag(them.to.name, spec.tall ?? 1.8);
                them.s.holder.add(them.tag.group);
                scene.add(them.s.holder);
                plainly();
              })
              .catch(() => {});
          }
        }
        o.to = row;
        rows.push(row);
      }
      for (const id of [...others.keys()]) if (!seen.has(id)) drop(id);
      plainly();
    },
    update(dt, t = 0) {
      if (!on) return api.keep(dt, t);
      jump.hold(held.jump === 1 || touchJump);
      const input = {
        move: Math.max(-1, Math.min(1, held.up - held.down + stickAt.y)),
        turn: Math.max(-1, Math.min(1, held.right - held.left + stickAt.x)),
        strafe: held.stepR - held.stepL,
        run: held.run === 1 || Math.abs(stickAt.y) > 0.92,
        press: jump.press,
      };
      // the walk and the camera's follow stepped together, a slice at a time: eased once a frame
      // after a stride of many slices, the camera fell behind on a long frame and caught up
      // after it, a lurch; so the follow is exact in time against a walker that moves
      // (./pacing.js). The camera: the universe's own on foot, in metres, eased, and kept out
      // of the walls
      const tall = me?.spec.tall ?? 1.8;
      let close = false;
      h = walked(h, Math.min(dt, MAX_DT), STEP_DT, (was, slice) => {
        const next = strideOn(walk, was, input, slice);
        const head = [next.x, next.y + tall * 0.92, next.z];
        const want = chaseView({ head, n: UP, f: forwardOf(next.yaw), pitch: cam.pitch, first: cam.first, metre: 1 });
        if (!cam.first) {
          const reach = Math.hypot(want.pos[0] - head[0], want.pos[1] - head[1], want.pos[2] - head[2]);
          const k = Math.max(NEAR / reach, clearTo(head, want.pos, walk));
          for (let i = 0; i < 3; i++) want.pos[i] = head[i] + (want.pos[i] - head[i]) * k;
          close = k * reach <= 1.1;
        }
        want.pos[1] = Math.max(next.y + 0.3, want.pos[1]);
        cam.prev = cam.first ? want : chasePose(cam.prev, cam.want, want, slice, EASE, reduced);
        cam.want = want;
        return next;
      });
      const f = forwardOf(h.yaw);
      if (me) {
        // (in the air: how far over what's under you, for the animator's jump)
        const air = Math.max(0, h.y - groundAt(h.x, h.z, h.y, walk));
        pose(me, dt, h, f, { n: UP, f, speed: h.speed, side: h.side, h: air * METRE });
        // (and close in, you're hidden: out of your own eyes until it can stand back)
        me.holder.visible = !cam.first && !close;
      }
      camera.position.fromArray(cam.prev.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(cam.prev.look[0], cam.prev.look[1], cam.prev.look[2]);
      api.keep(dt, t);
    },
    // the others alone, stepped: each frame on foot, and while you're stood still at a table or a
    // station (./herostage.js steps it then)
    keep(dt, t = 0) {
      // the others: eased to where the room says they are, moved at the pace they came at
      const k = share(9, dt);
      for (const o of others.values()) {
        if (!o.s) continue;
        const { to } = o;
        const far = Math.hypot(to.x - o.x, to.z - o.z);
        const px = o.x;
        const pz = o.z;
        if (far > 5) [o.x, o.y, o.z] = [to.x, to.y ?? 0, to.z];
        else {
          o.x += (to.x - o.x) * k;
          o.y += ((to.y ?? 0) - o.y) * k;
          o.z += (to.z - o.z) * k;
        }
        o.face += Math.atan2(Math.sin((to.face ?? 0) - o.face), Math.cos((to.face ?? 0) - o.face)) * k;
        const pace = dt > 0 && far <= 5 ? Math.min(FOOT.run, (Math.hypot(o.x - px, o.z - pz) / dt) * METRE) : 0;
        o.speed = follow(o.speed, pace, 8, dt);
        const of = [Math.cos(o.face), 0, -Math.sin(o.face)];
        pose(o.s, dt, { x: o.x, y: o.y, z: o.z }, of, { n: UP, f: of, speed: o.speed > 0.15 * METRE ? o.speed : 0, side: 0, h: 0 });
        // (no one walks through the inside of a friend)
        o.s.holder.visible = !(cam.first && Math.hypot(o.x - h.x, o.z - h.z) < 0.6);
      }
      people.update(dt, t, cam.first ? h : null);
    },
    dispose() {
      gone = true;
      api.stop();
      if (me) {
        scene.remove(me.holder);
        me.fig.dispose?.();
      }
      me = null;
      for (const id of [...others.keys()]) drop(id);
      scene.remove(people.group);
      people.dispose();
    },
  };
  return api;
}
