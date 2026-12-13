// Walking this world as your own crew from the universe: the one who steps
// out of the ship you fly there (./crew.js), walked on a floor's plan
// (./walk.js: W and S go, A and D step aside, the arrows or Q and E turn, the
// mouse looks) and seen with the universe's own camera, over the right
// shoulder or, with V, out of your own eyes (universe/shared/foot.js's
// chaseView), kept this side of whatever would stand between it and you. A
// tub of popcorn rides in the right hand. Two floors are walked: the picture
// hall's (./hall.js) and the island's, among the exhibits (./island.js). In
// the hall whoever else is in is drawn the same way, as who they chose, with
// their name over them and a light by it while they talk; until their figure
// has loaded they're a plain person (./people.js). So on the island and the
// terraces: others(list, place) says which floor the room's rows are on, and
// they're drawn there, and seen while you're on it too (./useWalkOnline.js).
//
// And sat, in the hall: F by a free seat sits you in it (./hall.js's seats),
// sat as the universe's figures sit, looking at the screen; a drag turns your
// head, the keys you'd walk with move you a seat along or a row over, F or
// Esc gets you up where you stood. Whoever else is sat is drawn sat: nobody
// walks through a seat's middle, so where they are says so. (Away from a
// seat, F is still a handful of popcorn.)
//
// createHallWalk({ hall, camera, scene, reduced, onSeat }) → { on, place, start(place?,
//   from?), go(place, from), feet(), stop(), look(dx, dy, gain?), stick(x, y), munch(), first() → bool, swap() →
//   Promise (the next of the ship's two and yourself), rewear() → Promise (your look anew), who() → { party, index, id, look } | null, state(), others(list),
//   talking(names), seat() → the seat on offer | null, sat → the seat you're
//   in | null, sit() → bool, stand(), shift(dc, dr) → bool, update(dt, t),
//   dispose }
// onSeat({ offer, sat }) is told as either changes (each a seat of
// ./hall.js's, or null).
// `hall` is the picture hall's group (./talkies.js): its floor plan is in its
// metres. A `place` is { name, group, plan, fill? }: another floor, its group
// and its plan in that group's metres (the hall, left out).
// go() is a step from one floor onto another (a stair's foot onto a terrace:
// ./routes.js), at `from` = { x, z, yaw, y } on the new one; feet() is where
// you stand on the floor you're on, in its metres. state() is where
// you are, for the room ({ x, z, y, face, moving }); others(list, place) is who the
// room says is there, each row with `who` and `look` where they've said, on
// the floor named `place` ('talkies', the default, or the one you're on).

import * as THREE from 'three';
import { local } from '../../lib/hooks';
import { typing } from '../games/pad';
import { CAM, FOOT, FOOT_FOV, METRE, chaseView, createJump, motionOf } from '../universe/shared/foot';
import { WHO_KEY, createCrew, nextWho } from './crew';
import { HALL, SEAT, SIT_LOOK, seatAt, seatBeside, seatNear, sitView } from './hall';
import { clearView, forwardOf, groundAt, stride } from './walk';
import { createPeople, nameTag } from './people';
import { makeBucket } from './popcorn';
import { chasePose, follow, share, walked } from './pacing';

// W and S go, A and D step aside, the arrows (or Q and E) turn: the mouse
// looks, so the keys under the left hand are all for the feet. (They were the
// universe's on foot, A and D turning: with nothing else to look round by)
export const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'stepL', KeyD: 'stepR', ArrowLeft: 'left', ArrowRight: 'right', KeyQ: 'left', KeyE: 'right', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump' };
const MUNCH = 0.9; // seconds, the tub to your face and back
const STEP_DT = 0.05; // seconds, the longest slice of a stride (./walk.js's own limit)
const EASE = 12; // a second: the camera's follow, as the universe's borrowers have it
const HAND = /right.?hand$|hand.?r$|r.?hand$|^hand_r|wrist.?r$|r.?wrist$/i;
const UP = [0, 1, 0];
const FILL = 0.3; // the plain light on everyone while you walk
const SIT_CODE = 'KeyF';
// sat, the keys you'd walk with take you a seat along, or a row over (up is toward the screen)
const SHIFT = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], stepL: [-1, 0], stepR: [1, 0] };
// how far a sat figure is lifted onto the cushion: its sat clip is a chair's height, the hall's seats a little higher
const LIFT = SEAT.top - 0.48;

// a figure of the universe's, stood in the hall: its model in a holder scaled
// from the map's units to metres, its right hand found for the tub
export function stand(fig, spec) {
  const holder = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(1 / METRE);
  body.add(fig.model);
  holder.add(body);
  let hand = null;
  fig.model.traverse((o) => {
    if (!hand && o.isBone && HAND.test(o.name)) hand = o;
  });
  return { fig, spec, holder, body, hand, prevF: null, sat: false };
}

// one frame of a stood figure: where, which way, how it's moving
const forward = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
// (and sat or stood: the figure's own sat pose, asked for once as it changes)
export function pose(s, dt, at, f, w, sat = false) {
  if (sat !== s.sat) {
    s.sat = sat;
    s.fig.base?.(sat ? 'sit' : null)?.catch?.(() => {});
  }
  s.holder.position.set(at.x, at.y ?? 0, at.z);
  // (a figure faces +z)
  s.holder.rotation.y = Math.atan2(f[0], f[2]);
  const { move, motion } = motionOf(w, s.prevF, dt);
  s.prevF = w.f;
  s.fig.update(dt, move, motion);
  s.holder.updateMatrixWorld(true);
  s.fig.after?.(dt, motion, { forward: forward.set(f[0], 0, f[2]).transformDirection(s.holder.parent.matrixWorld), up });
  // (its stride's drop, in the map's units: the holder is in metres)
  const drop = s.fig.loco?.drop ?? 0;
  s.body.position.y = drop > 1e-7 ? -drop / METRE : 0;
}

export function createHallWalk({ hall, camera, scene, reduced = false, onSeat = () => {} }) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const crew = createCrew();
  const held = { up: 0, down: 0, left: 0, right: 0, stepL: 0, stepR: 0, run: 0, jump: 0 };
  const jump = createJump(); // (Space as a press: once a press, not again on every landing)
  let padJump = false;
  const stickAt = { x: 0, y: 0 };
  // the floor being walked: the hall's, until start() is given another
  const home = { name: 'talkies', group: hall, plan: HALL, fill: FILL };
  let at = home;
  let h = { ...HALL.start, y: 0, vy: 0, speed: 0, side: 0 };
  const cam = { pitch: 0.18, first: false, prev: null };
  const v = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  let on = false;
  let gone = false;
  let munching = 0;
  let me = null; // your own figure, stood
  let mine = null; // { party, index, id, look }
  let asked = 0;
  // sat: the seat you're in, where you stood before it, and how your head's turned
  let sat = null;
  let stood = null;
  const head = { yaw: 0, pitch: 0 };
  let offer = null;
  const told = { offer: null, sat: null };
  const tellSeat = () => {
    if (told.offer === offer && told.sat === sat) return;
    told.offer = offer;
    told.sat = sat;
    onSeat({ offer, sat });
  };

  // the tub: in your figure's hand over the shoulder, in your own out of your eyes
  const tub = makeBucket({ keep });
  tub.visible = false;
  hall.add(tub);
  const held0 = makeBucket({ keep });
  held0.scale.setScalar(0.8);
  held0.rotation.y = -Math.PI / 2; // (the name toward you)
  const hand = new THREE.Group();
  hand.add(held0);
  hand.visible = false;
  camera.add(hand);

  // a plain fill while you walk: the hall's own lights are the screen's
  // colours and a red from behind, and a figure ought to read as its own.
  // (No lamp to carry: on the polished floor one is a glare at your feet.)
  const lamp = new THREE.AmbientLight(0xffffff, 0);
  hall.add(lamp);

  const people = createPeople();
  people.group.visible = false;
  hall.add(people.group);
  // the others, as the universe's figures: id → { key, s (stood, once loaded), to, tub },
  // on the floor their room is for (the hall's, or the one you're on)
  const others = new Map();
  let theirs = home;
  const drop = (id) => {
    const o = others.get(id);
    if (!o) return;
    others.delete(id);
    o.gone = true;
    if (o.s) {
      o.s.holder.removeFromParent();
      o.s.fig.dispose?.();
    }
    o.tub?.removeFromParent();
    o.tag?.dispose();
  };
  let loud = new Set();
  let rows = [];
  // (the plain people are whoever has no figure of the universe's yet)
  const plainly = () => people.set(rows.filter((row) => !others.get(row.id)?.s));

  const wear = async () => {
    const n = (asked += 1);
    const next = await crew.mine().catch(() => null);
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
    at.group.add(me.holder);
  };

  // a tub at a stood figure's right hand (or by its side, with no hand found), upright
  const carry = (bucket, s, lift = 0) => {
    if (s.hand) bucket.parent.worldToLocal(s.hand.getWorldPosition(v));
    else v.set(0.28, (s.spec.tall ?? 1.8) * 0.5, 0.2).applyEuler(s.holder.rotation).add(s.holder.position);
    bucket.position.set(v.x, v.y - 0.2 + lift, v.z);
    bucket.rotation.y = s.holder.rotation.y;
  };

  // (the seats others are in: where the room says they are)
  const taken = () => {
    const out = [];
    if (theirs !== home) return out;
    for (const o of others.values()) {
      const s = seatAt(o.to.x, o.to.z);
      if (s) out.push(s.i);
    }
    return out;
  };

  const onKey = (down) => (e) => {
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (down && e.code === 'KeyV' && !e.repeat) {
      api.first();
      e.preventDefault();
      return;
    }
    if (down && e.code === SIT_CODE && !e.repeat) {
      // (a seat to take or to leave, or else a handful)
      if (sat) api.stand();
      else if (!api.sit()) api.munch();
      e.preventDefault();
      return;
    }
    const k = KEYS[e.code];
    if (!k) return;
    if (sat) {
      // (a press a seat: never a walk)
      if (down && !e.repeat && SHIFT[k]) api.shift(...SHIFT[k]);
      e.preventDefault();
      return;
    }
    held[k] = down ? 1 : 0;
    e.preventDefault();
  };
  const keyDown = onKey(true);
  const keyUp = onKey(false);
  const letGo = () => { Object.keys(held).forEach((k) => (held[k] = 0)); padJump = false; };

  // you, your tub and your light are on the floor you walk; the others are the hall's
  const onto = () => {
    at.group.add(tub);
    at.group.add(lamp);
    if (me) at.group.add(me.holder);
    const here = at === theirs;
    people.group.visible = here;
    for (const o of others.values()) {
      if (o.s) o.s.holder.visible = here;
      if (o.tub && !here) o.tub.visible = false;
    }
    if (me) me.holder.visible = !cam.first;
  };

  const api = {
    get on() {
      return on;
    },
    // which floor: 'talkies', or the place start() was given
    get place() {
      return at.name;
    },
    start(place = null, from = null) {
      if (on) return;
      on = true;
      at = place ?? home;
      const { start } = at.plan;
      // (a step to one side of the door or the other, so friends don't arrive inside each other)
      const [fx, , fz] = forwardOf(start.yaw);
      const aside = (Math.random() - 0.5) * 2.6;
      const on0 = Math.random() * 0.8;
      h = from ? { ...from, vy: 0, speed: 0, side: 0 } : { x: start.x - fz * aside + fx * on0, z: start.z + fx * aside + fz * on0, yaw: start.yaw, y: 0, vy: 0, speed: 0, side: 0 };
      cam.prev = null;
      cam.pitch = 0.18;
      sat = stood = offer = null;
      jump.reset();
      scene.add(camera); // (so what the camera carries is drawn)
      onto();
      if (!me) wear();
      window.addEventListener('keydown', keyDown);
      window.addEventListener('keyup', keyUp);
      window.addEventListener('blur', letGo);
    },
    go(place, from) {
      if (!on) return;
      at = place ?? home;
      // (the pace kept: a step from one floor to the next is still a step)
      h = { ...h, ...from, vy: 0 };
      cam.prev = null;
      sat = stood = offer = null;
      tellSeat();
      onto();
    },
    feet: () => ({ x: h.x, z: h.z, yaw: h.yaw, y: h.y }),
    stop() {
      if (!on) return;
      on = false;
      sat = stood = offer = null;
      tellSeat();
      letGo();
      stickAt.x = stickAt.y = 0;
      hand.visible = false;
      tub.visible = false;
      lamp.intensity = 0;
      people.group.visible = false;
      if (me) me.holder.visible = false;
      for (const o of others.values()) {
        if (o.s) o.s.holder.visible = false;
        if (o.tub) o.tub.visible = false;
      }
      scene.remove(camera);
      camera.up.set(0, 1, 0);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', letGo);
    },
    // a drag, as the universe's on foot: round with dx, up and down with dy
    // (`gain`: less of each for a mouse that's been taken, which moves much further than a drag)
    look(dx, dy, gain = 1) {
      if (sat) {
        // (sat, it's your head that turns: ./hall.js's sitView keeps it to a neck's reach)
        head.yaw = Math.max(-SIT_LOOK.yaw, Math.min(SIT_LOOK.yaw, head.yaw - dx * 0.005 * gain));
        head.pitch = Math.max(SIT_LOOK.pitch[0], Math.min(SIT_LOOK.pitch[1], head.pitch + dy * 0.004 * gain));
        return;
      }
      h = { ...h, yaw: h.yaw - dx * 0.006 * gain };
      cam.pitch = Math.min(CAM.pitch[1], Math.max(CAM.pitch[0], cam.pitch + dy * 0.004 * gain));
    },
    // the touch stick: right and forward, each −1…1 (forward walks, sideways turns)
    stick(x, y) {
      stickAt.x = x;
      stickAt.y = y;
    },
    jump(down) {
      padJump = Boolean(down);
    },
    munch() {
      if (on && munching <= 0) munching = MUNCH;
    },
    // the seat you could sit in from where you stand, and the one you're in
    seat: () => (on && !sat ? offer : null),
    get sat() {
      return sat;
    },
    sit() {
      if (!on || sat || !offer) return false;
      stood = { x: h.x, z: h.z, yaw: h.yaw, y: h.y };
      sat = offer;
      offer = null;
      head.yaw = head.pitch = 0;
      letGo();
      stickAt.x = stickAt.y = 0;
      h = { ...h, x: sat.x, z: sat.z, yaw: 0, y: 0, vy: 0, speed: 0, side: 0 };
      tellSeat();
      return true;
    },
    stand() {
      if (!sat) return;
      const to = stood ?? HALL.start;
      sat = null;
      h = { ...h, x: to.x, z: to.z, yaw: to.yaw ?? 0, y: to.y ?? 0, vy: 0, speed: 0, side: 0 };
      cam.prev = null;
      jump.reset();
      tellSeat();
    },
    // a seat along (dc) or a row over (dr): to the next free one that way
    shift(dc, dr) {
      const next = sat && seatBeside(sat.i, dc, dr, taken());
      if (!next) return false;
      sat = next;
      h = { ...h, x: sat.x, z: sat.z };
      tellSeat();
      return true;
    },
    // V: out of your own eyes, or back over the shoulder
    first() {
      cam.first = !cam.first;
      if (me) me.holder.visible = on && !cam.first;
      return cam.first;
    },
    // the next of your ship's two and yourself
    async swap() {
      const now = await crew.mine().catch(() => null);
      if (!now || now.party.length < 2) return;
      local.set(WHO_KEY, nextWho(now));
      await wear();
    },
    // yourself again, in the look just chosen (crew.js LOOK_KEY)
    rewear: () => wear(),
    who: () => mine,
    get fov() {
      return FOOT_FOV;
    },
    // (the way you face, as the room says it: nought along +x, turning toward −z)
    state: () => ({ x: h.x, z: h.z, y: h.y, face: Math.atan2(Math.cos(h.yaw), -Math.sin(h.yaw)), moving: Math.abs(h.speed) + Math.abs(h.side) > 0.2 * METRE, speed: Math.abs(h.speed) / METRE }),
    others(list, place = home.name) {
      // (the rows of a floor you aren't on, nor the hall's, have nowhere to stand)
      const where = place === home.name ? home : place === at.name ? at : null;
      if (!where) {
        // (a floor you've left: its people go, and the others' rooms are left alone)
        if (theirs.name === place) for (const id of [...others.keys()]) drop(id);
        if (theirs.name === place) people.set([]);
        return;
      }
      if (where !== theirs) {
        for (const id of [...others.keys()]) drop(id);
        theirs = where;
        theirs.group.add(people.group);
        people.group.visible = on && at === theirs;
      }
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
          o = { key, s: null, to: row, tub: null, gone: false, x: row.x, z: row.z, y: row.y ?? 0, face: row.face ?? 0, speed: 0 };
          others.set(row.id, o);
          // (who they are, once they've said: until then, and until it's loaded, a plain person)
          if (row.who) {
            const mineO = o;
            crew
              .make(row.who, row.look ?? null)
              .then(({ fig, spec }) => {
                if (mineO.gone || gone) return fig.dispose?.();
                mineO.s = stand(fig, spec);
                mineO.s.holder.visible = on && at === theirs;
                mineO.tag = nameTag(mineO.to.name, spec.tall ?? 1.8);
                mineO.s.holder.add(mineO.tag.group);
                theirs.group.add(mineO.s.holder);
                // (popcorn is the picture hall's)
                if (theirs === home) {
                  mineO.tub = makeBucket({ keep });
                  mineO.tub.scale.setScalar(0.85);
                  hall.add(mineO.tub);
                }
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
    talking(names) {
      loud = new Set(names ?? []);
      people.talking(names);
    },
    update(dt, t) {
      if (!on) return;
      jump.hold(!sat && (held.jump === 1 || padJump));
      const input = {
        move: Math.max(-1, Math.min(1, held.up - held.down + stickAt.y)),
        turn: Math.max(-1, Math.min(1, held.right - held.left + stickAt.x)),
        strafe: held.stepR - held.stepL,
        run: held.run === 1 || Math.abs(stickAt.y) > 0.92,
        press: jump.press,
      };
      // (a long frame walked whole, in slices no longer than the stride's own step: a slow
      // device walks at the same pace as a fast one, ./pacing.js)
      // the camera: the universe's own on foot, in the floor's metres, eased, and brought in
      // front of anything that would stand between it and you; sat, the seat's own (out of
      // your eyes, or from over its back). Stepped with the walk, slice by slice, so its follow
      // is exact in time against a walker that moves (./pacing.js)
      const tall = me?.spec.tall ?? 1.8;
      const view = (now, slice) => {
        const top = [now.x, now.y + tall * 0.92, now.z];
        const want = sat ? { ...sitView(sat, { ...head, first: cam.first }), up: UP } : chaseView({ head: top, n: UP, f: forwardOf(now.yaw), pitch: cam.pitch, first: cam.first, metre: 1 });
        if (!cam.first && !sat) want.pos = clearView(at.plan, top, want.pos);
        want.pos[1] = Math.max(Math.min(0, now.y) + 0.3, want.pos[1]); // (never under the floor, or the stair's tread)
        cam.prev = cam.first && !sat ? want : chasePose(cam.prev, cam.want, want, slice, sat ? EASE * 0.6 : EASE, reduced);
        cam.want = want;
      };
      if (sat) view(h, dt);
      else
        h = walked(h, dt, STEP_DT, (was, slice) => {
          const next = stride(was, input, slice, at.plan);
          view(next, slice);
          return next;
        });
      const f = forwardOf(h.yaw);
      // (how high off what's underfoot, for the figure: up on the stage it stands, not hangs in a jump)
      const w = { n: UP, f, speed: sat ? 0 : h.speed, side: sat ? 0 : h.side, h: sat ? 0 : Math.max(0, h.y - groundAt(at.plan, h.x, h.z, h.y)) * METRE };
      const floor = at.group;
      floor.updateMatrixWorld();
      if (me) {
        // (lifted onto the cushion only where the figure has a sat pose to sit in)
        pose(me, dt, sat ? { x: h.x, y: me.fig.base ? LIFT : 0, z: h.z + 0.08 } : h, f, w, Boolean(sat));
        me.holder.visible = !cam.first;
      }
      // the seat on offer: the nearest free one, from where you stand in the hall
      offer = sat || at !== home ? null : seatNear(h.x, h.z, taken());
      tellSeat();
      camera.position.copy(floor.localToWorld(v.fromArray(cam.prev.pos)));
      camera.up.set(0, 1, 0);
      camera.lookAt(floor.localToWorld(v2.fromArray(cam.prev.look)));
      lamp.intensity = at.fill ?? FILL;
      // the tub: up to your face for a handful
      munching = Math.max(0, munching - dt);
      const lift = munching > 0 ? Math.sin((1 - munching / MUNCH) * Math.PI) : 0;
      // (popcorn is the picture hall's: nobody carries a tub round the island)
      hand.visible = cam.first && at === home;
      tub.visible = Boolean(me) && !cam.first && at === home;
      if (hand.visible) {
        hand.position.set(0.3 - lift * 0.2, -0.4 + lift * 0.22 + Math.sin(t * 1.3) * 0.003, -0.62 + lift * 0.22);
        hand.rotation.set(0.12 + lift * 0.5, -0.25, 0.04 - lift * 0.2);
      } else if (tub.visible) carry(tub, me, lift * 0.45);
      // the others: eased to where the room says they are, moved as the pace they came at
      const k = share(9, dt);
      for (const o of others.values()) {
        if (!o.s || at !== theirs) continue;
        const { to } = o;
        const far = Math.hypot(to.x - o.x, to.z - o.z);
        const px = o.x;
        const pz = o.z;
        if (far > 5) {
          o.x = to.x;
          o.y = to.y ?? 0;
          o.z = to.z;
        } else {
          o.x += (to.x - o.x) * k;
          o.y += ((to.y ?? 0) - o.y) * k;
          o.z += (to.z - o.z) * k;
        }
        o.face += Math.atan2(Math.sin((to.face ?? 0) - o.face), Math.cos((to.face ?? 0) - o.face)) * k;
        const pace = dt > 0 && far <= 5 ? Math.min(FOOT.run, (Math.hypot(o.x - px, o.z - pz) / dt) * METRE) : 0;
        o.speed = follow(o.speed, pace, 8, dt);
        // (sat, where the room has them in a seat: facing the screen, on its cushion)
        const seated = theirs === home ? seatAt(to.x, to.z) : null;
        const of = seated ? [0, 0, -1] : [Math.cos(o.face), 0, -Math.sin(o.face)];
        const where = seated ? { x: seated.x, y: o.s.fig.base ? LIFT : 0, z: seated.z + 0.08 } : { x: o.x, z: o.z, y: theirs === home ? 0 : o.y };
        pose(o.s, dt, where, of, { n: UP, f: of, speed: !seated && o.speed > 0.15 * METRE ? o.speed : 0, side: 0, h: 0 }, Boolean(seated));
        // (no one walks through the inside of a friend)
        const near = Math.hypot(o.x - h.x, o.z - h.z) < 0.6 && cam.first;
        o.s.holder.visible = !near;
        o.tag?.talk(loud.has(to.name), t);
        if (o.tub) {
          o.tub.visible = !near;
          carry(o.tub, o.s);
        }
      }
      if (at === theirs) people.update(dt, t, cam.first ? h : null);
    },
    dispose() {
      gone = true;
      this.stop();
      camera.remove(hand);
      tub.removeFromParent();
      lamp.removeFromParent();
      for (const id of [...others.keys()]) drop(id);
      if (me) {
        me.holder.removeFromParent();
        me.fig.dispose?.();
      }
      hall.remove(people.group);
      people.dispose();
      for (const d of disposables) d.dispose?.();
    },
  };
  return api;
}
