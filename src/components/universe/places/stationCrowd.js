// A station's crowd, drawn: crowdPlace.js's people as lib/three/crowd.js's
// copies, everyone of a body one draw however many there are, their clips
// baked into a texture of bones and each copy skinned on the GPU, a far cut
// past `near` metres. One crowd a station, so each body is baked and drawn
// once; a copy in a room the rooms library's plan does not show is drawn at
// no size (shows(room)). The
// walkers go their round by the rooms library's ways at homeCast.js's
// walker's pace, round each other and the visitor (its stepWalk and
// yieldTo). Every quality level draws it: a level cuts the count
// (crowdShare.js's LEVEL), the far cut's distance (NEAR) and nothing else.
//
//   NEAR: { [tier]: metres } a copy is its full body within; past it, its far cut
//   REACH: { [tier]: metres } a body with no far cut is drawn out to (Infinity on High and Ultra)
//   CLIPS: the clips a station's crowd may play (homeMoves.js's MOVES, the clip library's)
//   clipOf(person, i) → the clip a person plays for what it does (i: its place in its group: one talks,
//     the rest listen); phaseOf(person) → where in it, by its id, so a room is never in step
//   createStationCrowd({ people, tier, shows, way, contact }) → { root, ready, count, update(dt, me), bodies(),
//     solids(), dispose() }
//     way(from, to) → [{ x, z, room }] | null (homeFolk.js's route); me: who walks ({ x, z }) or null
//     bodies(): the walkers, as the visitor's walker steps round them; solids(): everyone who stays put,
//     as homeFolk.js's solids(), so the visitor walks round them
//   An extra does nothing because of the visitor but step aside: whatever a person does because of you is the
//   characters in the open world lane's (7800712672 on #3001), which takes a body from the crowd and gives it back:
//     entries() → [{ id, body, room, x, y, z, yaw, tall, r, does, group, seat, live, held }]: everyone, rows kept and
//       written in place (crowdFace.js reads them); contact(type, { id, by, speed }): 'aside' or 'bumped' as the
//       visitor passes (crowdFace.js's contactOf), a person at most once in 1.5 s
//     people() → [{ id, body, room, x, y, z, yaw, tall, r, does, held }]: where everyone is now, copies
//     release(id) → { id, body, room, x, y, z, yaw, tall, r, does, scale, tone } | null: the crowd stops drawing that
//       copy, stepping it and counting it among bodies() and solids(), and hands over its body, place and pose
//     restore(id, at?) → whether it was given back: drawn again where it was, or standing at { x, z, yaw }
//     scatter(from, to, { r }) → how many were sent: everyone within r metres of from ({ x, z }) walks to the
//       nearest of `to` ([{ room, x, z }]) and stands there. Nothing here calls it: when is that lane's
//   crowdInside({ plan, family, tier, solids, spots, shows, way }) → a generated station's (interior.js's plan,
//     insideKit.js's solids and spots.js's spots): its family's own, its bay's pad (the plan's, PAD_R) clear, a
//     bar's counter seating a person every 0.6 m of it; or null where it stands no one

import * as THREE from 'three';
import { createCrowd } from '../../../lib/three/crowd';
import { BODIES } from './crowdFolk';
import { createWalk, stepWalk } from './homeCast';
import { MOVES } from './homeMoves';
import { placeCrowd, radiusOf } from './crowdPlace';
import { crowdOf } from './crowdShare';
import { contactOf } from './crowdFace';

export const PAD_R = 9; // metres: a generated bay's pad, insideKit.js's PAD (18 m a side) over two
export const NEAR = Object.freeze({ low: 6, mid: 9, high: 12, ultra: 16 });
// metres a body with no far cut is drawn out to, a level (crowd.js's cutOf): Low's and Mid's shorter draw distance
// (lib/shed.js's order, before a mesh's lighter cut; a body given one is drawn far, past NEAR, as far as the room goes)
export const REACH = Object.freeze({ low: 8, mid: 12, high: Infinity, ultra: Infinity });
export const CLIPS = Object.freeze([MOVES.idle, MOVES.idle2, MOVES.walk, MOVES.talk, MOVES.listen, MOVES.reach, MOVES.sit]);

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const phaseOf = (p) => (hash(p.id) % 997) / 97;

// a soft dark spot for under everyone: one texture
export function blobTexture() {
  if (typeof document === 'undefined') return new THREE.Texture(); // (a test: no canvas)
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function clipOf(p, i = 0) {
  if (p.does === 'sit') return MOVES.sit;
  if (p.does === 'walk') return MOVES.walk;
  if (p.does === 'work') return MOVES.reach;
  if (p.does === 'talk') return i === 0 ? MOVES.talk : MOVES.listen;
  return hash(p.id) & 1 ? MOVES.idle2 : MOVES.idle;
}

// the crowd.js rows for the bodies a crowd has: their files and heights, never resized
const rowsOf = (ids) => Object.fromEntries(ids.map((id) => [id, { url: BODIES[id].url, lo: BODIES[id].lo, h: BODIES[id].tall }]));

export function createStationCrowd({ people = [], tier = 'high', shows = () => true, way = null, contact = null } = {}) {
  const root = new THREE.Group();
  root.name = 'station-crowd';
  const near = NEAR[tier] ?? NEAR.high;
  const seen = new Map();
  const all = people.map((p) => {
    const g = p.group ?? p.id;
    const i = seen.get(g) ?? 0;
    seen.set(g, i + 1);
    const copy = { body: p.body, x: p.x, y: p.y, z: p.z, face: p.yaw, scale: p.scale ?? 1, tone: p.tone, clip: clipOf(p, i), phase: phaseOf(p) };
    const walk = p.does === 'walk' && p.stops?.length > 1 ? createWalk({ ...p, stops: p.stops }, hash(p.id)) : null;
    return { p, copy, walk, room: p.room, does: p.does, held: false, shown: true };
  });
  const byId = new Map(all.map((e) => [e.p.id, e]));
  const roomOf = (e) => e.walk?.room ?? e.room;
  const snap = (e) => ({ id: e.p.id, body: e.p.body, room: roomOf(e), x: e.copy.x, y: e.p.y ?? 0, z: e.copy.z, yaw: e.copy.face, tall: e.p.tall, r: radiusOf(e.p.tall), does: e.walk ? 'walk' : e.does, held: e.held });
  // (one crowd for the whole station, so each body is baked once and drawn once whatever room it is in; a copy in a
  // room the plan does not show, or given up, is drawn at no size, and its spot with it)
  const crowd = createCrowd({ people: all.map((e) => e.copy), clips: [...CLIPS], near, reach: REACH[tier] ?? Infinity, bodies: rowsOf([...new Set(people.map((p) => p.body))]) });
  crowd.group.name = 'crowd';
  // (a soft dark spot under everyone, as under a cast row: one draw, on every level, so nobody floats)
  const tex = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const spots = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, all.length));
  spots.name = 'crowd-spots';
  spots.renderOrder = 1;
  spots.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  all.forEach((e, i) => {
    e.spot = (x, z, shown = true) => {
      spots.setMatrixAt(i, m4.compose(v.set(x, (e.p.y ?? 0) + 0.02, z), q.identity(), s3.setScalar(shown ? e.p.tall * 0.62 : 0)));
      spots.instanceMatrix.needsUpdate = true;
    };
    e.spot(e.copy.x, e.copy.z);
  });
  root.add(crowd.group, spots);
  // one who was walking, or given back, stood at x, z facing yaw: its idle, its spot, no round
  const stand = (e, x, z, yaw, room) => {
    e.walk = null;
    e.until = null;
    e.room = room;
    e.does = 'stand';
    e.copy.x = x;
    e.copy.z = z;
    e.copy.face = yaw;
    e.copy.clip = MOVES.idle;
    e.copy.speed = undefined;
    e.spot(x, z, e.shown);
  };
  let t = 0;
  // (crowdFace.js's entries: one row a person, kept and written in place, so reading them makes nothing)
  const view = all.map((e) => ({ id: e.p.id, body: e.p.body, room: e.room, x: 0, y: e.p.y ?? 0, z: 0, yaw: 0, tall: e.p.tall, r: radiusOf(e.p.tall), does: e.does, group: e.p.group ?? null, seat: e.p.seat ?? null, live: false, held: false }));
  const sync = () => {
    for (let i = 0; i < all.length; i++) {
      const e = all[i];
      const v = view[i];
      v.room = roomOf(e);
      v.x = e.copy.x;
      v.z = e.copy.z;
      v.yaw = e.copy.face;
      v.does = e.walk ? 'walk' : e.does;
      v.held = e.held;
    }
    return view;
  };
  let was = null; // (the visitor's last place, for its speed)

  return {
    root,
    ready: crowd.ready,
    count: people.length,
    update(dt, me) {
      t += dt;
      // (who is drawn: in a room the plan shows, and not given up)
      for (const e of all) {
        const on = !e.held && shows(roomOf(e));
        if (on !== e.shown) {
          e.shown = on;
          e.copy.scale = on ? (e.p.scale ?? 1) : 0;
          e.spot(e.copy.x, e.copy.z, on);
        }
      }
      // (the walkers step round each other and you, as homeFolk.js's walker does; only in rooms drawn)
      const walkers = all.filter((e) => e.walk && e.shown);
      for (const e of walkers) {
        const bodies = [];
        // (one sent by scatter may have stood already this frame: no longer a walker)
        for (const o of walkers) if (o !== e && o.walk && Math.abs(o.walk.x - e.walk.x) < 3 && Math.abs(o.walk.z - e.walk.z) < 3) bodies.push(o.walk);
        if (me) bodies.push(me);
        stepWalk(e.walk, dt, { way, bodies });
        e.copy.x = e.walk.x;
        e.copy.z = e.walk.z;
        e.copy.face = e.walk.yaw;
        e.copy.clip = e.walk.speed > 0.1 ? MOVES.walk : MOVES.idle;
        e.copy.speed = e.walk.speed > 0.1 ? e.walk.speed : undefined;
        e.spot(e.walk.x, e.walk.z);
        // (sent somewhere by scatter: there, it stands)
        if (e.until && e.walk.i === e.walk.stops.length - 1 && !e.walk.path && e.walk.wait > 0) stand(e, e.walk.x, e.walk.z, e.walk.yaw, e.walk.room);
      }
      if (all.some((e) => e.shown)) crowd.update(t);
      // (the visitor stepped round, or into: told to whoever listens, once a person in a while)
      if (me && contact && dt > 0) {
        const speed = was ? Math.hypot(me.x - was.x, me.z - was.z) / dt : 0;
        for (const e of all) {
          if (!e.shown) continue;
          const c = contactOf(Math.hypot(e.copy.x - me.x, e.copy.z - me.z), radiusOf(e.p.tall) + (me.r ?? 0.35));
          if (!c || t - (e.told ?? -Infinity) < 1.5) continue;
          e.told = t;
          contact(c, { id: e.p.id, by: 'visitor', speed });
        }
      }
      was = me ? { x: me.x, z: me.z } : null;
    },
    bodies: () => all.filter((e) => e.walk && !e.held).map((e) => ({ x: e.walk.x, z: e.walk.z, r: radiusOf(e.p.tall) })),
    solids: () => all.filter((e) => !e.walk && !e.held).map((e) => ({ room: roomOf(e), circle: { x: e.copy.x, z: e.copy.z, r: radiusOf(e.p.tall), y0: e.p.y ?? 0, y1: (e.p.y ?? 0) + e.p.tall } })),
    people: () => all.map(snap),
    entries: sync,
    release(id) {
      const e = byId.get(id);
      if (!e || e.held) return null;
      const out = { ...snap(e), scale: e.p.scale ?? 1, tone: e.copy.tone };
      e.held = true;
      e.shown = false;
      e.copy.scale = 0;
      e.spot(e.copy.x, e.copy.z, false);
      return out;
    },
    restore(id, at = null) {
      const e = byId.get(id);
      if (!e?.held) return false;
      e.held = false;
      e.shown = false; // (drawn again at the next update, if its room shows)
      if (at) stand(e, at.x, at.z, at.yaw ?? e.copy.face, at.room ?? roomOf(e));
      if (at?.does && at.does !== 'walk') e.does = at.does;
      return true;
    },
    scatter(from, to = [], { r = 8 } = {}) {
      if (!from || !to.length) return 0;
      let n = 0;
      for (const e of all) {
        if (e.held || Math.hypot(e.copy.x - from.x, e.copy.z - from.z) > r) continue;
        const here = { room: roomOf(e), x: e.copy.x, z: e.copy.z };
        const goal = to.reduce((a, b) => (Math.hypot(b.x - here.x, b.z - here.z) < Math.hypot(a.x - here.x, a.z - here.z) ? b : a));
        e.walk = createWalk({ id: e.p.id, x: here.x, z: here.z, yaw: e.copy.face, room: here.room, stops: [here, { room: goal.room ?? here.room, x: goal.x, z: goal.z }] }, hash(e.p.id));
        e.walk.wait = 0;
        e.until = goal;
        n++;
      }
      return n;
    },
    dispose() {
      crowd.dispose();
      blobGeo.dispose();
      blobMat.dispose();
      tex.dispose();
      root.clear();
    },
  };
}

export function crowdInside({ plan, family = 'own', tier = 'high', solids = [], spots = [], shows = () => true, way = null } = {}) {
  const pad = plan?.spots?.pad;
  const pads = pad ? [{ room: pad.room ?? 'bay', x: pad.x, z: pad.z, r: PAD_R }] : [];
  const counters = {};
  for (const s of spots) if (s.kind === 'bar') counters[s.room] = (counters[s.room] ?? 0) + (s.w ?? 0);
  const counts = crowdOf(plan, { level: tier, counters, pads: pad ? { [pads[0].room]: pads } : {} });
  const people = placeCrowd(plan, { counts, level: tier, place: family, solids, spots, pads });
  return people.length ? createStationCrowd({ people, tier, shows, way }) : null;
}
