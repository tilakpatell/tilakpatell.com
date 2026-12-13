// The party's people as Meshy's (lib/three/crowd.js): every row of
// ./herofolk.js's that a Meshy body can be, drawn as one, its dance one of
// the clip library's, its clothes its row's colours. The hand-made figure
// keeps the row (its place, its dance by name, its shadow underfoot) and
// draws nothing of it; the marble dancers stay hand-made, and so does any
// row drawn some other way (his, at scale nought).
//
// Who's who, from the row's dress (./herodress.js): a lehenga or a half
// saree is the flag dancer's body (the skirt dyed the row's cloth, the
// blouse and the hem's band its border's), a saree the aunty's (her silk
// the row's colour, its gold kept), a sherwani in cream or gold the
// groomsman's, a dhol the drummer's, a tiger the showman's painted head to
// foot; anyone else the plain man or woman (folk.js), shirt and trousers in
// the row's colours. What they hold goes with them: a dhol on the belt, a
// flag on its pole, a camera at the eye, a mic, a towel on the shoulder.
//
// crowdOf(row) → { body, shirt?, legs?, cloth?, paint?, hold: [prop …] } | null
//   (pure, tested) null: the row stays hand-made
// CLIP[kind] → the library's clip a herofolk dance is danced as
// handOver(rows) → [i …]: the rows Meshy's people draw, each marked
//   `drawn: false` for ./herofolk.js (call before createFolk)
// createHeroCrowd({ folk, rows: [i …], near, switches }) → { group, ready, update(t), dispose }
//   folk: ./herofolk.js's (its people are read each update: place, dance,
//   seed; one kept 30 m or more under the ground isn't drawn); near: metres within which a body is its whole model (else its far
//   one; 0 for every body far); switches: dances some of them may be put
//   into later (the flash mob's, the drop's)
// A row that walks (WALKS) is paced from how far it went since the last
// update (paceOf, tested), so its stride keeps to the ground (lib/three/
// crowd.js strideRate); a change of dance eases over (crowd.js fadeAt).
// boneOf(k, bone, out): where the k-th row's bone is, for what it carries.

import * as THREE from 'three';
import { createCrowd } from '../../lib/three/crowd';
import { lookOf } from '../../lib/three/folk';
import { dressRow } from './herodress';
import { flagMap, ropeMap } from './herofolk';

export const CLIP = {
  disco: 'dance.hiphop',
  bolly: 'dance.joy',
  thumka: 'dance',
  bhangra: 'cheer.up',
  theenmaar: 'dance.gangnam',
  pushpa: 'dance.funny',
  tiger: 'dance.funny',
  uncle: 'sway',
  slow: 'sway',
  dj: 'sway',
  wave: 'wave',
  paparazzi: 'idle.calm',
  stand: 'idle.calm',
  counter: 'counter.idle', // (stood at a counter, hands on it: the Tiffin House's manager at his)
  wait: 'talk', // (stood waiting, hands together before him, a little alive: the server at the pass)
  walk: 'walk.ual',
  dhol: 'walk.ual',
  carry: 'walk.ual|drive', // (the walk's legs under the hands held before the chest: a plate carried, lib/three/crowd.js LAYER)
  cook: 'counter.idle', // (hands at work on a worktop: the library's chop swung an axe over the head)
  stir: 'counter.idle',
  sit: 'sit.idle',
  eat: 'sit.talk', // (sat, hands forward over the plate: the library's own eat is stood)
  jump: 'jump.happy',
  handsup: 'cheer.up',
};
const clipOf = (kind) => CLIP[kind] ?? 'dance.hiphop';
// the kinds that walk somewhere, and the clips of all their kinds
export const WALKS = new Set(['walk', 'dhol', 'carry']);

// a walker's pace (m/s) from where it was and where it is `dt` seconds on,
// eased toward (so a frame's jitter doesn't change the stride), and kept
// when no time has passed; a jump of more than PACE_JUMP metres (put
// somewhere new) isn't a pace at all
export const PACE_JUMP = 2;
export function paceOf(was, dx, dz, dt, ease = 8) {
  const d = Math.hypot(dx, dz);
  if (!(dt > 0) || d > PACE_JUMP) return was;
  const now = d / dt;
  return was == null ? now : was + (now - was) * Math.min(1, dt * ease);
}

// a hold: what, on which bone, where from the bone as the body stands at rest (metres, facing +z)
const HOLD = {
  dhol: [{ prop: 'dhol', bone: 'Hips', at: [0, 0.02, 0.26] }],
  flag: [
    { prop: 'pole', bone: 'RightHand', upright: true, at: [0, -0.6, 0], sway: 0.35 },
    { prop: 'flag', bone: 'RightHand', upright: true, at: [0, -0.6, 0], sway: 0.35, spin: 0.6 },
  ],
  camera: [
    { prop: 'camera', bone: 'Head', at: [0, 0.06, 0.16] },
    { prop: 'lens', bone: 'Head', at: [0, 0.06, 0.24] },
  ],
  mic: [{ prop: 'mic', bone: 'RightHand', at: [0, 0.04, 0.05], turn: [1.2, 0, 0] }],
  towel: [{ prop: 'towel', bone: 'Spine02', at: [-0.12, 0.3, -0.01] }],
};

const hash = (n) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453;
  return s - Math.floor(s);
};
// (nearly white: a cloth the body's own white already is)
const whiteish = (hex) => hex == null || (((hex >> 16) & 255) > 225 && ((hex >> 8) & 255) > 215 && (hex & 255) > 200);
const COATS = new Set([0xe2c27a, 0xf3e6c8]); // (a sherwani in the groomsman's own cream or gold)

export function crowdOf(row) {
  if (!row || row.marble || row.kind === 'statue' || row.scale === 0 || row.drawn === false) return null;
  const r = dressRow(row);
  const hold = [...(HOLD[r.hold] ?? []), ...(r.towel ? HOLD.towel : [])];
  if (r.tiger) return { body: 'showman', paint: 'tiger', hold };
  if (r.hold === 'dhol') return { body: 'drummer', hold };
  if (r.body) return { body: r.body, shirt: r.shirt, legs: r.legs, cloth: r.cloth, hold };
  if (r.dress === 'lehenga' || r.dress === 'halfsaree') {
    const edge = r.dress === 'lehenga' ? r.border : (r.shirt ?? r.border);
    return { body: 'dancer', shirt: 0xf4f2ee, legs: whiteish(r.cloth) ? 0xf4f2ee : r.cloth, cloth: edge, hold };
  }
  if (r.dress === 'saree') return { body: 'aunty', cloth: r.cloth, hold };
  if (r.dress === 'sherwani' && COATS.has(r.shirt)) return { body: 'groomsman', hold };
  const plain = lookOf(r.seed ?? 0);
  const woman = r.dress !== 'kurta' && r.dress !== 'sherwani' && hash((r.seed ?? 0) + 0.71) < 0.4;
  return { body: woman ? 'woman' : 'man', shirt: r.shirt ?? plain.shirt, legs: r.legs ?? plain.legs, hold };
}

export function handOver(rows) {
  const out = [];
  rows.forEach((r, i) => {
    if (!crowdOf(r)) return;
    r.drawn = false;
    out.push(i);
  });
  return out;
}

// a towel over the shoulder: a strip a hand wide hung down the chest, over
// the top of the shoulder and down the back, as a cook's has it (its middle
// on the shoulder, +z the front)
export function drapedTowel({ width = 0.13, front = 0.3, back = 0.36, r = 0.12, steps = 18 } = {}) {
  const arc = Math.PI * r;
  const total = front + arc + back;
  const g = new THREE.PlaneGeometry(width, total, 1, steps);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // (along the strip, from the front hem to the back hem)
    const s = total / 2 - p.getY(i);
    let y;
    let z;
    if (s < front) [y, z] = [-(front - s), r];
    else if (s < front + arc) {
      const a = (s - front) / r;
      [y, z] = [Math.sin(a) * r * 0.6, Math.cos(a) * r];
    } else [y, z] = [-(s - front - arc), -r];
    p.setXYZ(i, p.getX(i), y, z);
  }
  g.computeVertexNormals();
  return g;
}

// the things in their hands, each one draw for everyone holding one
function makeProps() {
  const rope = ropeMap();
  const flagTex = flagMap();
  const wood = new THREE.MeshStandardMaterial({ map: rope, roughness: 0.6 });
  const head = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.4 });
  const shiny = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.08, metalness: 0.6 });
  const cloth = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.85, side: THREE.DoubleSide });
  const towel = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.95, side: THREE.DoubleSide });
  const props = {
    dhol: { geometry: new THREE.CylinderGeometry(0.19, 0.19, 0.5, 16).rotateZ(Math.PI / 2), material: [wood, head, head] },
    pole: { geometry: new THREE.CylinderGeometry(0.014, 0.014, 2.4, 6).translate(0, 1.1, 0), material: dark },
    flag: { geometry: new THREE.PlaneGeometry(1.1, 1.5, 6, 1).translate(0.56, 1.45, 0), material: cloth },
    camera: { geometry: new THREE.BoxGeometry(0.16, 0.11, 0.1), material: dark },
    lens: { geometry: new THREE.CylinderGeometry(0.035, 0.04, 0.08, 10).rotateX(Math.PI / 2), material: dark },
    mic: { geometry: new THREE.CylinderGeometry(0.025, 0.015, 0.2, 8), material: shiny },
    towel: { geometry: drapedTowel(), material: towel },
  };
  const dispose = () => {
    for (const p of Object.values(props)) p.geometry.dispose();
    for (const x of [rope, flagTex, wood, head, dark, shiny, cloth, towel]) x.dispose();
  };
  return { props, dispose };
}

const SWITCHES = ['dance.joy', 'cheer.up', 'jump.happy'];

export function createHeroCrowd({ folk, rows, near = 16, switches = SWITCHES, bones = [] }) {
  const src = rows.map((i) => folk.people[i]);
  const people = src.map((p) => {
    const look = crowdOf({ ...p, drawn: true });
    return { ...look, x: p.x, y: p.y, z: p.z, face: p.face, scale: p.scale, clip: clipOf(p.kind), phase: hash(p.seed) * 8 };
  });
  // (the bodies in the floor's crowd may be switched into the flash mob's dance and the drop's)
  const clips = {};
  for (const p of people) clips[p.body] = switches;
  const { props, dispose } = makeProps();
  const crowd = createCrowd({ people, clips, props, near, bones });
  let tWas = null;
  return {
    group: crowd.group,
    ready: crowd.ready,
    boneOf: (k, bone, out) => crowd.boneOf(k, bone, out),
    update(t) {
      const dt = tWas == null ? 0 : t - tWas;
      tWas = t;
      src.forEach((p, k) => {
        const c = people[k];
        // (a walker's pace from how far it went; anyone else's stride as the clip has it)
        c.speed = WALKS.has(p.kind) ? paceOf(c.speed, p.x - c.x, p.z - c.z, dt) : undefined;
        c.x = p.x;
        c.y = p.y;
        c.z = p.z;
        c.face = p.face;
        c.scale = p.scale;
        c.hidden = p.y < -30; // (kept out of sight under the ground: ./tiffin/staff.js's guests not in)
        c.clip = clipOf(p.kind);
        c.phase = hash(p.seed) * 8;
      });
      crowd.update(t);
    },
    dispose() {
      crowd.dispose();
      dispose();
    },
  };
}
