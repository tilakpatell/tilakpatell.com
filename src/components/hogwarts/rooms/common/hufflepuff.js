// The Hufflepuff common room (the design’s §4.4, and docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): round and low and earthy, under the
// ground off the kitchens’ corridor, in through the barrels (tapped in the
// rhythm of the house’s name, rules/barrels.js) and a round door. A clover,
// not a round: a low round middle and three round alcoves off it, each with
// a low dome of its own; over the middle an earthen dome on radiating oak
// beams, roots showing between them. Round windows high in the wall, at the
// level of the grass outside, the sun coming in through dandelions. In the
// north alcove a round brick hearth with a copper hood and a kettle on the
// hob; in the east one low rounded sofas and a dresser of plates; in the
// west the round doors to the dormitories. Plants everywhere (on the
// shelves, hung from the beams, trailing), copper lamps and pans, and over
// the hearth Helga Hufflepuff in her portrait raising her two-handled cup to
// whoever comes in. Warm; birds and the breeze at the windows, the kettle.
// The Fat Friar drifts through, pleased to see you.

import * as THREE from 'three';
import { HOUSES } from '../../rules/sorting';
import { armchair, commonRoom, flat, lowTable, sofa } from './shared';
import { instanced } from '../kit';
import { inward, onSide, ringSolids, ringWalls } from './plan';
import { brickMaterial, pot, pouffe, roundDoor } from './furnish';
import { paneMaterial } from '../parts/pane';
import { createRoomSound } from './sound';
import { paintGrass } from './view';
import { frame } from '../parts/furniture';
import { candlestick, cushion } from './dress';

const R = 6.4;
const H = 2.7;
const DOME = 1.5; // m the middle’s dome rises over its wall
const N = 28;
const STEP = (Math.PI * 2) / N;
const [YELLOW, BLACK] = HOUSES.hufflepuff.colours;
const ALCOVE = 2.5; // an alcove’s radius
const OUT = R + 1.3; // its middle’s distance from the room’s
const LOBES = { hearth: Math.PI, sofas: Math.PI / 2, dorms: -Math.PI / 2 };
const WINDOWS = [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
const DOOR = 0; // the round door in from the barrels, south
const polar = (a, d, c = [0, 0]) => [c[0] + Math.sin(a) * d, c[1] + Math.cos(a) * d];
const sideOf = (a) => Math.round(a / STEP - 0.5 + N * 4) % N;
const near = (a, b, k) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < k;

// Helga, painted: a round kind face, yellow silk, the gold cup raised
function paintHelga(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = Math.round(size * 1.3);
  const g = c.getContext('2d');
  const W = c.width;
  const Hh = c.height;
  const bg = g.createRadialGradient(W * 0.35, Hh * 0.3, 10, W * 0.5, Hh * 0.5, W);
  bg.addColorStop(0, '#6a5a2a');
  bg.addColorStop(1, '#1e1a0e');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#d8a82a';
  g.beginPath();
  g.moveTo(W * 0.2, Hh);
  g.quadraticCurveTo(W * 0.18, Hh * 0.5, W * 0.5, Hh * 0.45);
  g.quadraticCurveTo(W * 0.82, Hh * 0.5, W * 0.8, Hh);
  g.fill();
  g.fillStyle = '#e8c0a0';
  g.beginPath();
  g.ellipse(W * 0.5, Hh * 0.33, W * 0.13, W * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7a4a22';
  g.beginPath();
  g.ellipse(W * 0.5, Hh * 0.26, W * 0.16, W * 0.1, 0, Math.PI, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2a1a10';
  g.fillRect(W * 0.44, Hh * 0.33, 4, 4);
  g.fillRect(W * 0.55, Hh * 0.33, 4, 4);
  g.fillStyle = '#b04a3a';
  g.fillRect(W * 0.47, Hh * 0.39, W * 0.06, 3);
  g.fillStyle = '#e0b84a';
  g.fillRect(W * 0.7, Hh * 0.32, W * 0.1, W * 0.12);
  g.strokeStyle = '#e0b84a';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(W * 0.68, Hh * 0.37, W * 0.03, Math.PI / 2, (Math.PI * 3) / 2);
  g.arc(W * 0.82, Hh * 0.37, W * 0.03, -Math.PI / 2, Math.PI / 2);
  g.stroke();
  g.fillStyle = 'rgba(122,90,32,0.25)';
  g.fillRect(0, 0, W, Hh);
  return c;
}

// the hearth: a round arch of brick in the alcove’s wall, a copper hood over it, the hob and its kettle
function ovenHearth(kit, { at, ry }) {
  const f = frame(kit, { at, ry });
  const brick = brickMaterial({ colour: '#8a4a30' });
  const copper = kit.paint('#b8733a', { rough: 0.32, metal: 0.9, scan: 'metal', metres: 0.5, strength: 0.5 });
  f.box(brick, 0, 0, -0.35, 2.4, 1.6, 0.7);
  f.add(brick, new THREE.CylinderGeometry(1.2, 1.2, 0.7, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), { y: 1.6, z: -0.35 });
  f.box(kit.paint('#140c08', { rough: 1 }), 0, 0.15, 0.0, 1.2, 1.1, 0.04);
  f.add(kit.paint('#140c08', { rough: 1 }), new THREE.CircleGeometry(0.6, 16, 0, Math.PI), { y: 1.25, z: 0.03 });
  f.box('flags', 0, 0, 0.35, 2.6, 0.15, 0.7);
  // the hood: a copper cone over the arch up into the dome
  const hood = new THREE.CylinderGeometry(0.35, 1.1, 0.9, 20, 1, true, -Math.PI / 2, Math.PI);
  hood.rotateY(Math.PI);
  f.add(copper, hood, { y: 2.45, z: -0.25 });
  f.add(copper, new THREE.TorusGeometry(1.1, 0.04, 6, 24, Math.PI).rotateX(Math.PI / 2), { y: 2.0, z: -0.25 });
  // the hob either side, the kettle on the right one
  for (const x of [-1.5, 1.5]) f.box(brick, x, 0, -0.25, 0.7, 0.8, 0.9);
  f.add(copper, new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.85, 1), { x: 1.5, y: 0.95, z: -0.2 });
  f.add(copper, new THREE.CylinderGeometry(0.02, 0.035, 0.22, 6).rotateZ(-0.9), { x: 1.33, y: 1.0, z: -0.2 });
  f.add('darkoak', new THREE.TorusGeometry(0.12, 0.015, 6, 12, Math.PI), { x: 1.5, y: 1.06, z: -0.2 });
  // the fire’s logs and embers in the arch
  const log = kit.paint('#3a2414', { rough: 1, scan: 'wood', metres: 0.7, strength: 0.7 });
  for (const [x, y, z, r] of [[-0.1, 0.25, -0.15, 0.08], [0.12, 0.25, -0.05, 0.075], [0, 0.38, -0.1, 0.07]]) f.cyl(log, x, y, z, r, r, 0.8, { seg: 8, rz: Math.PI / 2 });
  const ember = kit.glow('#ff5a1c', 1.5);
  for (let i = 0; i < 6; i++) f.add(ember, new THREE.SphereGeometry(0.06, 6, 4), { x: (i / 5 - 0.5) * 0.7, y: 0.18, z: -0.05 + (i % 2) * 0.06, scale: [1.3, 0.5, 1] });
  const [x, z] = f.to(0, -0.1);
  return { fireAt: [x, at[1] + 0.22, z], brick };
}

// the dresser: shelves of plates stood on edge, cups hung under, a cupboard below
function dresser(kit, { at, ry }) {
  const f = frame(kit, { at, ry });
  f.box('oak', 0, 0, 0, 1.6, 0.85, 0.5);
  f.box('board', 0, 0.85, -0.18, 1.6, 1.3, 0.14);
  for (const y of [1.25, 1.7]) f.box('oak', 0, y, -0.06, 1.6, 0.03, 0.26);
  const plate = kit.paint('#e8dcc0', { rough: 0.4 });
  const blue = kit.paint('#3a5a8a', { rough: 0.4 });
  for (const y of [1.28, 1.73]) for (let i = 0; i < 6; i++) f.add(i % 2 ? blue : plate, new THREE.CylinderGeometry(0.11, 0.11, 0.015, 16).rotateX(Math.PI / 2 - 0.15), { x: -0.62 + i * 0.25, y: y + 0.11, z: -0.08 });
  for (let i = 0; i < 5; i++) f.cyl(kit.paint(YELLOW, { rough: 0.4 }), -0.5 + i * 0.25, 1.06, 0.0, 0.035, 0.03, 0.08, { seg: 8 });
}

export default commonRoom({
  id: 'hufflepuff',
  name: 'The Hufflepuff common room',
  house: 'hufflepuff',
  bounds: { x0: -R - 2.2, x1: R + 2.2, z0: -R - 2.2, z1: R - 0.6 },
  colliders: [
    // (the middle’s wall, open at the alcoves; each alcove’s, open to the middle)
    ...ringSolids({ r: R, gaps: Object.values(LOBES).map((a) => [a, 0.3]) }),
    ...Object.values(LOBES).flatMap((a) => ringSolids({ r: ALCOVE, at: polar(a, OUT), gaps: [[a + Math.PI, 0.95]] })),
    { kind: 'box', at: polar(Math.PI, OUT + 1.6), w: 3.6, d: 1.4, turn: 0 },
    { kind: 'box', at: [0, -3.4], w: 2.4, d: 0.9, turn: 0 },
    { kind: 'circle', at: [0, -2.3], r: 0.5 },
    { kind: 'circle', at: [-1.9, -3.6], r: 0.55 },
    { kind: 'circle', at: [1.9, -3.6], r: 0.55 },
    { kind: 'box', at: [OUT + 0.4, 0], w: 0.9, d: 2.6, turn: 0 },
    { kind: 'circle', at: [OUT - 0.7, 0], r: 0.5 },
    { kind: 'box', at: [OUT + 1.9, 0], w: 0.5, d: 1.6, turn: 0 },
  ],
  spawn: { at: [0, 0, R - 1.4], yaw: 0 },
  floo: [0, -OUT + 0.6],
  dorm: { at: [-OUT - 0.9, 0], to: 'hufflepuffDorm', name: 'A round door, to the dormitory' },
  boardAt: [2.4, R - 1.3],
  ghostPath: [[-3, 0], [0, 3], [3, 0], [0, -3]],
  light: { hemi: [0xffe6b0, 0x3a2a14, 0.8], points: [[0, 1.0, -OUT + 1.2, 0xff9a4a, 4], [0, 2.6, 0, 0xffd090, 6], [OUT, 2.2, 0, 0xffc070, 4], [-OUT, 2.2, 0, 0xffc070, 4], [0, 2.4, 3.5, 0xfff0c8, 4]] },
  full: 1.1,
  exposure: 1.6,
  shade: 0x3a2814,
  poses: {
    room: { at: [0, 1.5, R - 1.4], look: [0, 1.4, -OUT] },
    helga: { at: [0, 1.6, -3.2], look: [0, 2.2, -OUT - 2] },
    doors: { at: [2, 1.5, 0.5], look: [-OUT - 2, 1.2, 0] },
    nearPlants: { at: [3.6, 1.6, 3.4], look: [4.4, 2.0, 4.6] },
  },
  make(kit, { renderer, group, props, toast, rt }) {
    // the middle’s wall: the three alcoves open off it, the round door, the round windows high up
    const open = {};
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) * STEP;
      if (Object.values(LOBES).some((l) => near(a, l, 0.3))) open[i] = { none: true, head: 2.15 };
    }
    open[sideOf(DOOR)] = { w: 1.3, sill: 0, head: 1.95, point: 0.95 };
    for (const a of WINDOWS) open[sideOf(a)] = { w: 0.95, sill: 1.55, head: 2.45, point: 0.5 };
    // (limewash over earth: the plaster scan read strong, so the wall is never one flat colour in the firelight)
    const lime = kit.paint('#c4b08e', { rough: 0.97, scan: 'concrete', metres: 1.1, strength: 0.75, wash: { top: H } });
    const sides = ringWalls(kit, { r: R, n: N, h: H, thick: 0.8, mat: lime, open });
    kit.cyl('flags', 0, -0.2, 0, R + 4.5, R + 4.5, 0.2, { seg: 32 });
    // the earthen dome over the middle, the beams to its crown, roots between them
    const dome = new THREE.SphereGeometry(R + 0.4, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, DOME / (R + 0.4), 1);
      inward(dome);
    dome.translate(0, H, 0);
    // (earth, not plaster: a warm brown with the grain of packed soil and stone in it)
    const earth = kit.paint('#9a7a52', { rough: 1, scan: 'rock', metres: 1.6, strength: 0.6, wash: { top: 99, amp: 0.8 } });
    kit.add(earth, dome);
    const BEAMS = 12;
    for (let i = 0; i < BEAMS; i++) {
      const a = (i * Math.PI * 2) / BEAMS;
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const t = (k / 8) * (Math.PI / 2) * 0.92;
        pts.push(new THREE.Vector3(Math.sin(a) * Math.cos(t) * (R - 0.15), H - 0.1 + Math.sin(t) * (DOME - 0.12), Math.cos(a) * Math.cos(t) * (R - 0.15)));
      }
      kit.add('oak', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.13, 6, false));
    }
    kit.add('oak', new THREE.CylinderGeometry(0.6, 0.6, 0.18, 16), { at: [0, H + DOME - 0.22, 0] });
    const root = kit.paint('#5a4028', { rough: 1, scan: 'wood', metres: 0.5, strength: 0.6 });
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 1.5 + rnd() * (R - 2.5);
      const y = H + DOME * Math.sqrt(Math.max(0, 1 - (d / R) ** 2)) - 0.05;
      const pts = [new THREE.Vector3(Math.sin(a) * d, y, Math.cos(a) * d)];
      for (let k = 1; k < 4; k++) pts.push(new THREE.Vector3(Math.sin(a) * d + (rnd() - 0.5) * 0.4, y - k * (0.12 + rnd() * 0.1), Math.cos(a) * d + (rnd() - 0.5) * 0.4));
      kit.add(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.03 - i * 0.0005, 5, false));
    }
    // the alcoves, each a ring of its own open to the middle, a low dome over it
    for (const a of Object.values(LOBES)) {
      const c = polar(a, OUT);
      const no = {};
      const n = 14;
      for (let i = 0; i < n; i++) if (near((i + 0.5) * ((Math.PI * 2) / n), a + Math.PI, 0.85)) no[i] = { none: true };
      ringWalls(kit, { r: ALCOVE, n, h: 2.2, thick: 0.6, mat: earth, at: c, open: no });
      const cap = new THREE.SphereGeometry(ALCOVE + 0.35, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.scale(1, 0.8 / (ALCOVE + 0.35), 1);
      inward(cap);
      cap.translate(c[0], 2.2, c[1]);
      kit.add(earth, cap);
      for (let k = 0; k < 6; k++) kit.box('oak', c[0], 2.35, c[1], 0.14, 0.16, ALCOVE * 2 + 0.4, { ry: (k * Math.PI) / 6 });
    }
    // a band of honey wood round the middle, waist high, and a shelf over it with pots on it
    for (let i = 0; i < N; i++) {
      if (open[i]) continue;
      const s = sides[i];
      const [x, z] = onSide(s, 0, -0.04);
      kit.box('board', x, 0, z, s.len + 0.02, 1.0, 0.08, { ry: s.a });
      if (i % 3 === 1) kit.box('oak', ...on3(s, 0, -0.18, 1.35), s.len, 0.05, 0.34, { ry: s.a });
    }
    // the north alcove: the hearth, Helga over it
    const hc = polar(LOBES.hearth, OUT);
    const { fireAt, brick } = ovenHearth(kit, { at: [hc[0], 0, hc[1] - ALCOVE + 0.45], ry: 0 });
    sofa(kit, { at: [0, 0, -3.4], ry: Math.PI, cloth: YELLOW, len: 2.4 });
    lowTable(kit, { at: [0, 0, -2.3], r: 0.5, mat: 'oak' });
    armchair(kit, { at: [-1.9, 0, -3.6], ry: 0.9, cloth: '#3a2e22' });
    armchair(kit, { at: [1.9, 0, -3.6], ry: -0.9, cloth: YELLOW });
    // the east alcove: a low sofa curved round a table, pouffes, the dresser at its back
    const sc = polar(LOBES.sofas, OUT);
    sofa(kit, { at: [sc[0] + 0.4, 0, sc[1]], ry: -Math.PI / 2, cloth: BLACK, len: 2.6 });
    lowTable(kit, { at: [sc[0] - 0.7, 0, sc[1]], r: 0.45, mat: 'oak' });
    for (const dz of [-1.2, 1.2]) pouffe(kit, { at: [sc[0] - 0.6, 0, sc[1] + dz], cloth: YELLOW });
    dresser(kit, { at: [sc[0] + ALCOVE - 0.35, 0, sc[1]], ry: -Math.PI / 2 });
    // the west alcove: the round doors to the dormitories
    const dc = polar(LOBES.dorms, OUT);
    for (const dz of [-1.2, 0, 1.2]) {
      const ax = -Math.sqrt(Math.max(0, ALCOVE * ALCOVE - dz * dz)) + 0.05;
      roundDoor(kit, { at: [dc[0] + ax, 0.95, dc[1] + dz], ry: Math.atan2(-ax, -dz) + Math.PI, r: 0.85 });
    }
    // the round door you came in by, behind you: oak, the barrel’s lid on this side
    const ds = sides[sideOf(DOOR)];
    roundDoor(kit, { at: on3(ds, 0, 0.5, 0.95), ry: ds.ry, r: 0.75 });
    // copper lamps on the beams, copper pans on hooks, pots: on the shelves and hung, trailing
    const copper = kit.paint('#b8733a', { rough: 0.32, metal: 0.9, scan: 'metal', metres: 0.5, strength: 0.5 });
    // (hung high: the ceiling is low, and a lamp at eye height is a lamp in your face)
    for (const [x, z] of [[-3, 1.5], [3, 1.5], [0, -1], [sc[0], sc[1]], [dc[0], dc[1]]]) {
      kit.cyl('iron', x, H - 0.1, z, 0.01, 0.01, 0.6, { seg: 4 });
      kit.cyl(copper, x, H - 0.35, z, 0.1, 0.17, 0.22, { seg: 10 });
      kit.cyl(kit.glow('#ffd28a', 1.4), x, H - 0.4, z, 0.08, 0.08, 0.05, { seg: 10 });
    }
    for (let i = 0; i < 5; i++) {
      const a = LOBES.hearth + (i - 2) * 0.3;
      const [x, z] = polar(a, ALCOVE - 0.2, hc);
      kit.cyl(copper, x, 1.75, z, 0.14 + (i % 2) * 0.04, 0.12 + (i % 2) * 0.04, 0.09, { seg: 12, rx: Math.PI / 2 - 0.2, ry: a });
    }
    const pots = [];
    const leaves = [];
    for (let i = 0; i < 18; i++) {
      const a = (i + 0.3) * ((Math.PI * 2) / 18);
      const hung = i % 2 === 0;
      const r = hung ? R - 1.6 : R - 0.3;
      const y = hung ? H - 0.3 : 1.4;
      if (!hung && open[sideOf(a)]) continue;
      pots.push({ at: [Math.sin(a) * r, y, Math.cos(a) * r], s: hung ? 1 : 0.8, hung });
      for (let k = 0; k < 16; k++) {
        const trail = hung && k > 5;
        const d = trail ? 0.14 : 0.08 + (k % 4) * 0.04;
        leaves.push({ at: [Math.sin(a) * r + Math.sin(k * 2.4) * d, y + (trail ? 0.1 - (k - 5) * 0.16 : 0.22 + (k % 3) * 0.05), Math.cos(a) * r + Math.cos(k * 2.4) * d], ry: k * 2.4, rx: trail ? 2.6 : -0.5 - (k % 3) * 0.25, s: 0.7 + (k % 4) * 0.12 });
      }
    }
    for (const p of pots) {
      if (p.hung) kit.cyl('iron', p.at[0], p.at[1] + 0.24, p.at[2], 0.006, 0.006, H + 0.6 - p.at[1], { seg: 4 });
      pot(kit, { at: p.at, s: p.s });
    }
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.07, 0.12, 0, 0.26);
    leafShape.quadraticCurveTo(-0.07, 0.12, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape, 3);
    const leafMat = kit.paint('#ffffff', { rough: 0.75, side: THREE.DoubleSide });
    const greens = instanced(leafGeo, leafMat, leaves, { colours: ['#3f7a32', '#4f8a3a', '#2f6a2a', '#5a9a40'] });
    group.add(greens);
    // the round windows: the grass outside at the glass, sun through it; Helga over the hearth
    const flats = [];
    const day = (props.hour ?? 14) > 7 && (props.hour ?? 14) < 19 ? 1 : 0;
    if (typeof document !== 'undefined') {
      // (Helga on the alcove’s side wall by the hearth, turned to the room)
      const ha = LOBES.hearth - 0.95;
      const [hx, hz] = polar(ha, ALCOVE - 0.08, hc);
      const [fx, fz] = polar(ha, ALCOVE - 0.03, hc);
      const helga = flat(paintHelga(), { renderer, w: 0.8, h: 1.04, at: [hx, 1.45, hz], ry: ha + Math.PI });
      kit.box('gold', fx, 0.83, fz, 0.98, 1.24, 0.05, { ry: ha });
      flats.push(helga);
      const grassCanvas = kit.tier === 'low' ? paintGrass(512, { day }) : null;
      const lawnGlass = kit.tier === 'low' ? null : kit.own(paneMaterial({ beyond: 'lawn', hour: props.hour ?? 14 }));
      for (const a of WINDOWS) {
        const s = sides[sideOf(a)];
        const [x, z] = onSide(s, 0, s.thick - 0.05);
        if (kit.tier === 'low') {
          const w = flat(grassCanvas, { renderer, w: 1.1, h: 1.1, at: [x, 2.0, z], ry: s.ry, rough: 0.6 });
          w.mesh.material.emissiveMap = w.mesh.material.map;
          w.mesh.material.emissive = new THREE.Color(0.95, 0.92, 0.8).multiplyScalar(day ? 1 : 0.25);
          flats.push(w);
        } else {
          // (mid and up, the lawn along the eye's ray through the glass, so it moves as a view does: parts/pane.js)
          kit.add(lawnGlass, new THREE.CircleGeometry(0.5, 24), { at: [x, 2.0, z], ry: s.ry });
        }
        kit.add('brass', new THREE.TorusGeometry(0.5, 0.05, 6, 24), { at: on3(s, 0, 0.02, 2.0), ry: s.ry });
      }
    }
    // candles and cushions
    const tapers = [candlestick(kit, { at: [0.15, 0.455, -2.25], h: 0.18, mat: 'brass' }), candlestick(kit, { at: [sc[0] - 0.7, 0.455, sc[1] + 0.1], h: 0.18, mat: 'brass' })];
    for (const [x, y, z, ry, c] of [[-0.75, 0.62, -3.35, 0.2, BLACK], [0.7, 0.62, -3.3, -0.3, '#c98a2a'], [-1.9, 0.62, -3.55, 0.9, YELLOW], [1.85, 0.62, -3.6, -0.8, BLACK]]) cushion(kit, { at: [x, y, z], ry, colour: c, s: 0.4 });
    kit.box('board', ...on3(sides[sideOf(0.36)], 0, -0.05, 1.0), 1.9, 1.25, 0.08, { ry: sides[sideOf(0.36)].a });
    const bs = sides[sideOf(0.36)];
    const sound = createRoomSound(rt, 'hufflepuff');
    let perk = 0;
    const base = greens.instanceMatrix ? greens.instanceMatrix.array.slice() : null;
    return {
      tapers,
      fires: [{ at: fireAt, w: 0.9, h: 0.8, tongues: 4 }],
      board: { w: 1.75, h: 1.12, at: on3(bs, 0, -0.1, 1.62), ry: bs.ry },
      rug: { colours: [YELLOW, BLACK, '#5a3a1a'], r: 2.4, at: [0, 0.01, -2.4] },
      flats,
      hangs: [1.25, -1.25, 2.3, -2.3].map((a) => ({ at: on3(sides[sideOf(a)], 0, -0.02, 1.9), ry: sides[sideOf(a)].ry, w: 0.8, h: 0.6 })),
      live: [
        {
          step(dt) {
            sound.step(dt);
            if (perk <= 0 || !base) return;
            // (the plants watered: every leaf lifts a little and settles back over a few seconds)
            perk = Math.max(0, perk - dt);
            const k = 1 + Math.sin(Math.min(1, perk / 3) * Math.PI) * 0.18;
            const m = new THREE.Matrix4();
            const s = new THREE.Matrix4().makeScale(k, k, k);
            for (let i = 0; i < greens.count; i++) {
              m.fromArray(base, i * 16);
              greens.setMatrixAt(i, m.multiply(s));
            }
            greens.instanceMatrix.needsUpdate = true;
          },
          dispose: () => (leafGeo.dispose(), greens.dispose?.(), sound.dispose(), brick.dispose()),
        },
      ],
      doors: [
        {
          id: 'water',
          at: [3.2, 3.6],
          r: 1.2,
          verb: 'Water',
          name: 'The plants',
          act: () => {
            perk = 3;
            toast('You go round with the can. Every leaf in the room seems to sit up a little.');
          },
        },
        {
          id: 'kettle',
          at: [hc[0] + 1.5, hc[1] - 0.6],
          r: 1.0,
          verb: 'Pour a cup from',
          name: 'The kettle',
          act: () => toast('Strong and sweet, and somebody has left a plate of shortbread by the pot.'),
        },
        {
          id: 'helga',
          at: polar(LOBES.hearth - 0.95, ALCOVE - 1.0, hc),
          r: 1.0,
          verb: 'Wave to',
          name: 'Helga’s portrait',
          act: () => toast('Helga lifts her cup to you and says you look as if you could do with a sit down.'),
        },
      ],
    };
  },
});

function on3(s, along, out, y) {
  const [x, z] = onSide(s, along, out);
  return [x, y, z];
}
