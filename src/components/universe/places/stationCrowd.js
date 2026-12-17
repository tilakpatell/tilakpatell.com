// A station's crowd, drawn: crowdPlace.js's people as lib/three/crowd.js's
// copies, everyone of a body one draw however many there are, their clips
// baked into a texture of bones and each copy skinned on the GPU, a far cut
// past `near` metres. One crowd a room, so a room the rooms library's plan
// does not show is not drawn (shows(room), as homeFolk.js's stills). The
// walkers go their round by the rooms library's ways at homeCast.js's
// walker's pace, round each other and the visitor (its stepWalk and
// yieldTo). Every quality level draws it: a level cuts the count
// (crowdShare.js's LEVEL), the far cut's distance (NEAR) and nothing else.
//
//   NEAR: { [tier]: metres } a copy is its full body within; past it, its far cut
//   CLIPS: the clips a station's crowd may play (homeMoves.js's MOVES, the clip library's)
//   clipOf(person, i) → the clip a person plays for what it does (i: its place in its group: one talks,
//     the rest listen); phaseOf(person) → where in it, by its id, so a room is never in step
//   createStationCrowd({ people, tier, shows, way }) → { root, ready, count, update(dt, me), bodies(),
//     solids(), dispose() }
//     way(from, to) → [{ x, z, room }] | null (homeFolk.js's route); me: who walks ({ x, z }) or null
//     bodies(): the walkers, as the visitor's walker steps round them; solids(): everyone who stays put,
//     as homeFolk.js's solids(), so the visitor walks round them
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

export const PAD_R = 9; // metres: a generated bay's pad, insideKit.js's PAD (18 m a side) over two
export const NEAR = Object.freeze({ low: 6, mid: 9, high: 12, ultra: 16 });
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

export function createStationCrowd({ people = [], tier = 'high', shows = () => true, way = null } = {}) {
  const root = new THREE.Group();
  root.name = 'station-crowd';
  const near = NEAR[tier] ?? NEAR.high;
  const rooms = new Map();
  const seen = new Map();
  for (const p of people) {
    const g = p.group ?? p.id;
    const i = seen.get(g) ?? 0;
    seen.set(g, i + 1);
    const copy = { body: p.body, x: p.x, y: p.y, z: p.z, face: p.yaw, scale: p.scale ?? 1, tone: p.tone, clip: clipOf(p, i), phase: phaseOf(p) };
    const walk = p.does === 'walk' && p.stops?.length > 1 ? createWalk({ ...p, stops: p.stops }, hash(p.id)) : null;
    if (!rooms.has(p.room)) rooms.set(p.room, []);
    rooms.get(p.room).push({ p, copy, walk });
  }
  // (a soft dark spot under everyone, as under a cast row: one draw a room, on every level, so nobody floats)
  const tex = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const crowds = [];
  for (const [room, list] of rooms) {
    const crowd = createCrowd({ people: list.map((e) => e.copy), clips: [...CLIPS], near, bodies: rowsOf([...new Set(list.map((e) => e.p.body))]) });
    crowd.group.name = `crowd-${room}`;
    const spots = new THREE.InstancedMesh(blobGeo, blobMat, list.length);
    spots.name = `crowd-${room}-spots`;
    spots.renderOrder = 1;
    spots.frustumCulled = false;
    list.forEach((e, i) => {
      e.spot = (x, z) => {
        spots.setMatrixAt(i, m4.compose(v.set(x, (e.p.y ?? 0) + 0.02, z), q.identity(), s3.setScalar(e.p.tall * 0.62)));
        spots.instanceMatrix.needsUpdate = true;
      };
      e.spot(e.p.x, e.p.z);
    });
    crowd.group.add(spots);
    root.add(crowd.group);
    crowds.push({ room, crowd, list });
  }
  const walkers = crowds.flatMap((c) => c.list.filter((e) => e.walk));
  const eye = new THREE.Vector3();
  let t = 0;
  const ready = Promise.all(crowds.map((c) => c.crowd.ready)).then((r) => r.some(Boolean));

  return {
    root,
    ready,
    count: people.length,
    update(dt, me, camera = null) {
      t += dt;
      // (the walkers step round each other and you, as homeFolk.js's walker does; only in rooms drawn)
      const others = walkers.map((e) => e.walk);
      for (const e of walkers) {
        if (!shows(e.walk.room)) continue;
        const bodies = others.filter((w) => w !== e.walk && Math.abs(w.x - e.walk.x) < 3 && Math.abs(w.z - e.walk.z) < 3);
        if (me) bodies.push(me);
        stepWalk(e.walk, dt, { way, bodies });
        e.copy.x = e.walk.x;
        e.copy.z = e.walk.z;
        e.copy.face = e.walk.yaw;
        e.spot(e.walk.x, e.walk.z);
        e.copy.clip = e.walk.speed > 0.1 ? MOVES.walk : MOVES.idle;
        e.copy.speed = e.walk.speed > 0.1 ? e.walk.speed : undefined;
      }
      if (camera) camera.getWorldPosition(eye);
      for (const c of crowds) {
        c.crowd.group.visible = shows(c.room);
        if (c.crowd.group.visible) c.crowd.update(t, camera ? eye : undefined);
      }
    },
    bodies: () => walkers.map((e) => ({ x: e.walk.x, z: e.walk.z, r: radiusOf(e.p.tall) })),
    solids: () => people.filter((p) => p.does !== 'walk').map((p) => ({ room: p.room, circle: { x: p.x, z: p.z, r: radiusOf(p.tall), y0: p.y ?? 0, y1: (p.y ?? 0) + p.tall } })),
    dispose() {
      for (const c of crowds) c.crowd.dispose();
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
