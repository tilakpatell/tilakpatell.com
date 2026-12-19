// The Gryffindor common room (the design’s §4.4, and docs/superpowers/specs/
// 2026-12-03-hogwarts-houses-design.md): the round room near the top of the
// tower, small for all the people in it, in through the portrait hole. A
// thick tower wall with deep window bays cut through it, a seat in each, the
// grounds and the lake far below at the glass; a cone of timber rafters for
// a ceiling meeting at a boss, an iron wheel of candles hung from it; and
// the hearth, a great inglenook under an oak beam, wide and deep, its fire
// the room’s main light, a brass fender round it to sit on. Armchairs,
// pouffes and a sofa crowded round it, a long table with a game of Exploding
// Snap left on it, a bookcase, and the two stairs winding up the wall to the
// dormitories, the girls’ of which turns into a slide when anyone tries it
// (once a visit). Warm and low and firelit; the fire crackles. Nearly
// Headless Nick drifts through.

import * as THREE from 'three';
import { HOUSES } from '../../rules/sorting';
import { armchair, commonRoom, lowTable, sofa } from './shared';
import { inward, onSide, ringSolids, ringWalls } from './plan';
import { brickMaterial, pouffe, seat, trunk } from './furnish';
import { createView } from './view';
import { createRoomSound } from './sound';
import { createBanners } from '../banners';
import { bookcase, frame, table } from '../parts/furniture';
import { createBooks } from '../parts/shelves';
import { PROFILES, archMould } from '../parts/stone';
import { bookpile, candlestick, cushion, sconce } from './dress';

const R = 6.5;
const H = 5.0;
const ROOF = 4.4; // m the cone rises over the wall’s head
const N = 24;
const [RED, GOLD] = HOUSES.gryffindor.colours;
const STEP = (Math.PI * 2) / N;
const side = (a) => Math.round(a / STEP - 0.5 + N * 4) % N;
// (the bays look south, over the lake; the hearth is on the north wall; the portrait hole in the east)
const BAYS = [-0.52, 0, 0.52].map(side);
const HOLE = side(Math.PI / 2);
// the two stairs up the west wall, from a foot each by the wall to a door high up
const STAIRS = [
  { id: 'boys', from: -1.75, to: -0.95, name: 'The boys’ stair' },
  { id: 'girls', from: -1.95, to: -2.75, name: 'The girls’ stair' },
];
const TREADS = 9;
const RISE = 0.24;
// (the hearth is a chimney breast on the north wall, stood out 1.4 m into the room)
const polar = (a, d) => [Math.sin(a) * d, Math.cos(a) * d];
const at3 = (a, d, y) => [Math.sin(a) * d, y, Math.cos(a) * d];
const on3 = (s, along, out, y) => {
  const [x, z] = onSide(s, along, out);
  return [x, y, z];
};

// the inglenook: a deep recess in the wall under an oak beam, brick at its back,
// a stone hood stepping in to the flue, the fire on a raised hearth with iron dogs,
// a settle built into either cheek, and the brass fender round the front
function inglenook(kit, { at, ry, w = 3.4, h = 2.2, d = 1.4 }) {
  const f = frame(kit, { at, ry });
  const brick = brickMaterial({ colour: '#4a2c20', mortar: '#241a15' });
  // the cheeks and the back, the hood over them
  for (const x of [-1, 1]) f.box('stonewarm', x * (w / 2 + 0.35), 0, -d / 2, 0.7, h + 0.9, d + 0.2);
  f.box(brick, 0, 0, -d + 0.05, w, h + 0.6, 0.15);
  f.box('stonewarm', 0, h + 0.5, -d / 2, w + 1.4, 0.6, d + 0.2);
  f.box('stonewarm', 0, h + 1.1, -d / 2 - 0.2, w + 0.6, H - h - 1.1, d - 0.2);
  // the oak beam across the front, its face chamfered
  f.box('darkoak', 0, h, 0.02, w + 0.9, 0.5, 0.42);
  f.box('oak', 0, h + 0.5, 0.12, w + 1.2, 0.08, 0.28);
  // the raised hearth, flags; the fireback, the dogs, the logs and the embers
  f.box('flags', 0, 0, -d / 2 + 0.1, w, 0.18, d - 0.1);
  f.box('flags', 0, 0, 0.45, w + 1.8, 0.04, 0.9);
  // (the back of the hearth: brick blackened by a century of smoke, flush on the wall behind it, soot-black up the flue
  // and a warm brown at its foot; and a cast-iron fireback stood against it, a raised border round a recessed plate
  // and a rounded crown, its face a black-iron that the fire’s glow catches)
  const sootBrick = brick;
  f.box(sootBrick, 0, 0.18, -d + 0.12, w - 0.1, h + 0.4, 0.04);
  f.box(sootBrick, 0, h + 0.5, -d + 0.1, w - 0.1, 0.5, 0.06);
  const castIron = kit.paint('#1d1c1b', { rough: 0.42, metal: 0.85, scan: 'metal', metres: 0.6, strength: 0.5 });
  const fb = [w * 0.5, 1.18];
  f.box(castIron, 0, 0.18, -d + 0.17, fb[0], fb[1], 0.06);
  for (const x of [-1, 1]) f.box(castIron, x * (fb[0] / 2 - 0.04), 0.18, -d + 0.2, 0.08, fb[1], 0.04);
  f.box(castIron, 0, 0.18 + fb[1] - 0.08, -d + 0.2, fb[0], 0.08, 0.04);
  f.box(castIron, 0, 0.18, -d + 0.2, fb[0], 0.08, 0.04);
  f.cyl(castIron, 0, 0.18 + fb[1], -d + 0.2, fb[0] / 2, fb[0] / 2, 0.06, { seg: 18, rx: Math.PI / 2 });
  f.box(kit.paint('#0e0b09', { rough: 0.6, metal: 0.6 }), 0, 0.32, -d + 0.205, fb[0] - 0.3, fb[1] - 0.3, 0.03);
  for (const x of [-0.5, 0.5]) {
    f.box('iron', x, 0.18, -0.5, 0.05, 0.05, 0.6);
    f.box('iron', x, 0.18, -0.22, 0.05, 0.55, 0.05);
    f.add('brass', new THREE.SphereGeometry(0.06, 8, 6), { x, y: 0.78, z: -0.22 });
  }
  // (the logs, the coals’ glow and the drifting embers are the fire’s own, parts/fire.js: charred, cracked and aglow)
  // the settles in the cheeks: a seat, a high panelled back against the side wall
  for (const x of [-1, 1]) {
    f.box('oak', x * (w / 2 - 0.3), 0.18, -d / 2 + 0.05, 0.5, 0.3, d - 0.3);
    f.box('darkoak', x * (w / 2 - 0.05), 0.48, -d / 2 + 0.05, 0.06, 1.1, d - 0.3);
    f.add(kit.cloth(RED), new THREE.BoxGeometry(0.44, 0.08, d - 0.36), { x: x * (w / 2 - 0.3), y: 0.52, z: -d / 2 + 0.05 });
  }
  // the fender: a brass rail on short posts round the front, a padded top to sit on
  const fender = kit.paint('#c08a3a', { rough: 0.3, metal: 0.95 });
  for (const x of [-w / 2 + 0.1, -w / 4, 0, w / 4, w / 2 - 0.1]) f.cyl(fender, x, 0, 0.95, 0.025, 0.025, 0.42, { seg: 6 });
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) f.cyl(fender, x, 0, 0.45, 0.025, 0.025, 0.42, { seg: 6 });
  f.box(kit.cloth('#5a1418', { rough: 0.9 }), 0, 0.42, 0.95, w, 0.1, 0.2);
  for (const x of [-1, 1]) f.box(fender, x * (w / 2 - 0.1), 0.42, 0.7, 0.2, 0.06, 0.5);
  const [x, z] = f.to(0, -0.5);
  return { fireAt: [x, at[1] + 0.3, z], brick };
}

// a spiral flight up the wall: a wedge of stone a tread, solid to the floor, the door at its head
function spiral(kit, { from, to }) {
  const treads = [];
  for (let i = 0; i < TREADS; i++) {
    const a = from + ((to - from) * (i + 0.5)) / TREADS;
    const [x, z] = polar(a, R - 0.55);
    const span = Math.abs(to - from) / TREADS;
    // (a tread is the arc a step long along the climb, the stair’s width across it: tangent × radial in the box’s own frame)
    kit.box('ashlar', x, 0, z, span * (R - 0.55) + 0.02, (i + 1) * RISE, 1.1, { ry: a });
    kit.box('freestone', x, (i + 1) * RISE - 0.04, z, span * (R - 0.55) + 0.06, 0.05, 1.14, { ry: a });
    treads.push({ a, at: [x, z] });
  }
  // the rail along the open side: one continuous sloped handrail of dark oak on a curve through the flight, a
  // newel post at its foot and its head, two turned balusters a tread, each standing on its tread and meeting the rail
  const railR = R - 1.04;
  const HAND = 0.92;
  const along = (u) => {
    const a = from + ((to - from) * u) / TREADS;
    const [x, z] = polar(a, railR);
    return [x, a, z];
  };
  const railY = (u) => (u + 0.5) * RISE + HAND;
  const curve = [];
  for (let u = 0.25; u <= TREADS - 0.25 + 1e-6; u += 0.5) {
    const [x, , z] = along(u);
    curve.push(new THREE.Vector3(x, railY(u), z));
  }
  kit.add('darkoak', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), TREADS * 6, 0.045, 8, false));
  for (let i = 0; i < TREADS; i++) {
    for (const u of [i + 0.25, i + 0.75]) {
      const [x, , z] = along(u);
      const foot = (i + 1) * RISE - 0.02;
      kit.cyl('darkoak', x, foot, z, 0.026, 0.026, railY(u) - foot, { seg: 8 });
    }
  }
  for (const u of [0.25, TREADS - 0.25]) {
    const [x, a, z] = along(u);
    const foot = (Math.floor(u) + 1) * RISE - 0.02;
    kit.box('darkoak', x, foot, z, 0.1, railY(u) + 0.12 - foot, 0.1, { ry: a });
    kit.add('darkoak', new THREE.SphereGeometry(0.075, 10, 8), { at: [x, railY(u) + 0.2, z] });
  }
  // the door at the head: an arch in the wall, dark beyond
  const [dx, dz] = polar(to + Math.sign(to - from) * 0.12, R + 0.05);
  const top = TREADS * RISE;
  kit.box(kit.paint('#140c08'), dx, top, dz, 1.0, 2.1, 0.06, { ry: to });
  kit.add('freestone', archMould(1.0, 2.1, PROFILES.roll.map(([o, d]) => [o * 0.5, d * 0.5]), { point: 0.5, n: 8 }), { at: [dx * 0.985, top, dz * 0.985], ry: to + Math.PI });
  return { treads, foot: polar(from, R - 1.5), top };
}

export default commonRoom({
  id: 'gryffindor',
  name: 'The Gryffindor common room',
  house: 'gryffindor',
  bounds: { x0: -R + 0.6, x1: R - 0.6, z0: -R + 0.6, z1: R - 0.6 },
  colliders: [
    ...ringSolids({ r: R }),
    // the inglenook and its fender, the chairs round it, the long table, the stairs’ feet
    { kind: 'box', at: [0, -R + 1.25], w: 4.8, d: 2.5, turn: 0 },
    { kind: 'circle', at: [-1.9, -2.9], r: 0.6 },
    { kind: 'circle', at: [1.9, -2.9], r: 0.6 },
    { kind: 'box', at: [0, -1.6], w: 2.4, d: 0.9, turn: 0 },
    { kind: 'circle', at: [0, -2.65], r: 0.5 },
    { kind: 'circle', at: [-3.4, -1.0], r: 0.6 },
    { kind: 'box', at: [2.6, 1.7], w: 2.6, d: 1.0, turn: 0.35 },
    { kind: 'circle', at: [-1.2, 2.7], r: 0.6 },
    ...STAIRS.flatMap((s) => Array.from({ length: 5 }, (_, i) => ({ kind: 'circle', at: polar(s.from + ((s.to - s.from) * (i * 2 + 1)) / TREADS, R - 0.55), r: 0.6, bare: true }))),
  ],
  spawn: { at: [R - 1.4, 0, 0], yaw: Math.PI / 2 },
  floo: [0.6, -3.5],
  dorm: { at: polar(STAIRS[0].from, R - 1.6), to: 'gryffindorDorm', name: 'The boys’ stair, to the dormitory' },
  boardAt: [R - 1.6, -2.0],
  ghostPath: [[-3, 1], [2, 3], [3, -1], [-2, -1.5]],
  light: { tone: 0.45, hemi: [0xffb878, 0x1c1410, 0.5], points: [[0, 1.0, -4.0, 0xff8a40, 10], [0, H + 1.2, 0, 0xffb060, 7], [-3.5, 2.2, 2.5, 0xffa860, 3], [3.6, 2.0, 2.6, 0xffa860, 3]] },
  full: 0.95,
  exposure: 1.05,
  shade: 0x241812,
  // (for the paintings lane: two on the chimney breast either side of its flue, one between the bays and the hole)
  hangs: [{ at: [-1.4, 4.1, -R + 1.12], ry: 0, w: 0.9, h: 0.8 }, { at: [1.4, 4.1, -R + 1.12], ry: 0, w: 0.9, h: 0.8 }, { at: at3(1.05, R - 0.02, 2.6), ry: 1.05 + Math.PI, w: 1.0, h: 0.8 }],
  poses: {
    hearth: { at: [0, 1.5, 1.6], look: [0, 1.2, -R] },
    bays: { at: [0, 1.5, -1.5], look: [0, 1.6, R] },
    stairs: { at: [2.5, 1.6, 0.5], look: [-R, 2.2, -0.8] },
    nearFender: { at: [0.6, 1.0, -3.1], look: [0, 0.5, -R + 1.6] },
  },
  make(kit, { renderer, group, props, toast, rt }) {
    let slid = false;
    // the tower wall: thick, the bays and the portrait hole through it, the door to the stairs’ heads
    const open = { [HOLE]: { w: 1.4, sill: 0.35, head: 2.2, point: 0.9 } };
    for (const i of BAYS) open[i] = { w: 1.3, sill: 0.75, head: 3.4, point: 0.55 };
    const sides = ringWalls(kit, { r: R, n: N, h: H, thick: 1.2, mat: 'masonry', open });
    kit.cyl('planks', 0, -0.2, 0, R + 1.3, R + 1.3, 0.2, { seg: 32 });
    // the cone: boards on the inside, the rafters, a ring beam at the wall’s head, the boss
    const cone = new THREE.ConeGeometry(R + 0.3, ROOF, 32, 1, true);
    cone.translate(0, H + ROOF / 2, 0);
    inward(cone);
    kit.add('board', cone);
    kit.add('darkoak', new THREE.TorusGeometry(R - 0.05, 0.18, 6, 48).rotateX(Math.PI / 2), { at: [0, H - 0.1, 0] });
    const slope = Math.atan2(R, ROOF);
    const rafter = Math.hypot(R, ROOF);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const g = new THREE.BoxGeometry(0.16, rafter, 0.22);
      g.rotateX(slope);
      g.translate(0, 0, -0.08);
      kit.add('darkoak', g, { at: [Math.sin(a) * R * 0.5, H + ROOF / 2, Math.cos(a) * R * 0.5], ry: a + Math.PI });
    }
    kit.add('darkoak', new THREE.SphereGeometry(0.32, 12, 8), { at: [0, H + ROOF - 0.35, 0] });
    // the wheel of candles on chains from the boss
    const tapers = [];
    const wheel = 1.3;
    const hang = H + 0.4;
    kit.add('iron', new THREE.TorusGeometry(wheel, 0.035, 6, 32).rotateX(Math.PI / 2), { at: [0, hang, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      kit.box('iron', Math.sin(a) * wheel * 0.5, hang - 0.02, Math.cos(a) * wheel * 0.5, 0.03, 0.03, wheel, { ry: a });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const [x, z] = polar(a, wheel);
      kit.cyl('wax', x, hang + 0.03, z, 0.022, 0.024, 0.16, { seg: 6 });
      tapers.push([x, hang + 0.21, z]);
    }
    kit.cyl('iron', 0, hang, 0, 0.012, 0.012, ROOF - 0.7, { seg: 4 });
    // the hearth
    // (a chimney breast stood out from the wall: the nook is in it, not cut into the tower)
    const { fireAt, brick } = inglenook(kit, { at: [0, 0, -R + 1.4], ry: 0 });
    // the window bays: a seat in each, a cushion, and the view out of it
    const view = createView('gryffindor', { hour: props.hour ?? 21 });
    for (const i of BAYS) {
      const s = sides[i];
      seat(kit, { at: on3(s, 0, 0.55, 0), ry: s.a, w: 1.3, cloth: RED, d: 0.9 });
      const glass = onSide(s, 0, 1.2);
      group.add(view.pane(1.4, 2.75, [glass[0], 0.7, glass[1]], s.ry));
      // (the leading: a mullion and two transoms of iron over the glass)
      kit.box('iron', glass[0], 0.75, glass[1], 0.04, 2.6, 0.04, { ry: s.a });
      for (const y of [1.6, 2.5]) kit.box('iron', glass[0], y, glass[1], 1.3, 0.04, 0.04, { ry: s.a });
    }
    // the portrait hole: a tunnel through the wall, the Fat Lady’s frame swung open at its far end
    const hole = sides[HOLE];
    const far = onSide(hole, 0, 1.35);
    kit.box(kit.paint('#120a06'), far[0], 0.3, far[1], 1.5, 2.0, 0.06, { ry: hole.a });
    kit.box('gold', ...on3(hole, -0.85, 1.05, 0.3), 0.1, 2.0, 0.08, { ry: hole.a });
    kit.box('flags', ...on3(hole, 0, 0.6, 0.18), 1.4, 0.17, 1.2, { ry: hole.a });
    // the two stairs
    const flights = STAIRS.map((s) => spiral(kit, s));
    // round the fire: a sofa, armchairs, pouffes, the low table; by the bays another table and more chairs
    sofa(kit, { at: [0, 0, -1.6], ry: Math.PI, cloth: '#8a2a1e', len: 2.4 });
    lowTable(kit, { at: [0, 0, -2.65], r: 0.5 });
    armchair(kit, { at: [-1.9, 0, -2.9], ry: 0.95, cloth: RED });
    armchair(kit, { at: [1.9, 0, -2.9], ry: -0.95, cloth: '#9a3a22' });
    armchair(kit, { at: [-3.4, 0, -1.0], ry: 1.6, cloth: '#7a1e1a' });
    armchair(kit, { at: [-1.2, 0, 2.7], ry: Math.PI + 0.3, cloth: RED });
    for (const [x, z, c] of [[-0.9, -3.6, GOLD], [0.9, -3.65, RED], [3.3, -1.5, '#9a3a22'], [-2.6, 1.4, GOLD], [0.4, 3.4, RED]]) pouffe(kit, { at: [x, 0, z], cloth: c });
    // the long table by the bays, a game of Exploding Snap left on it, chairs either side
    table(kit, { at: [2.6, 0, 1.7], ry: 0.35, len: 2.4, w: 0.9, top: 0.76, mat: 'oak' });
    const snap = frame(kit, { at: [2.6, 0.79, 1.7], ry: 0.35 });
    for (let i = 0; i < 14; i++) snap.box(kit.paint(i % 3 ? '#efe6d2' : '#b42a22', { rough: 0.8 }), -0.5 + (i % 7) * 0.12, 0.002 * (i % 3), -0.12 + Math.floor(i / 7) * 0.26, 0.07, 0.004, 0.1, { ry: (i * 0.7) % 1 });
    snap.box(kit.paint('#2a1a10', { rough: 0.9 }), 0.4, 0, 0, 0.12, 0.012, 0.16, { ry: 0.4 });
    for (const dx of [-0.7, 0.7]) for (const dz of [-0.75, 0.75]) {
      const [x, z] = [2.6 + dx * Math.cos(0.35) + dz * Math.sin(0.35), 1.7 - dx * Math.sin(0.35) + dz * Math.cos(0.35)];
      pouffe(kit, { at: [x, 0, z], cloth: dz > 0 ? RED : '#6e1a1e', r: 0.24 });
    }
    // a bookcase between the bays and the hearth, books left about, cushions everywhere
    const shelves = bookcase(kit, { at: at3(2.42, R - 0.25, 0), ry: 2.42 + Math.PI, w: 1.6, h: 2.6 });
    const books = createBooks(shelves, { seed: 23, fill: 0.9 });
    group.add(books.mesh);
    bookpile(kit, { at: [0.15, 0.455, -2.7], n: 3, seed: 8 });
    bookpile(kit, { at: [2.1, 0.79, 1.95], n: 2, seed: 3 });
    bookpile(kit, { at: [-3.0, 0, -0.2], n: 5, seed: 12 });
    cushion(kit, { at: [-0.7, 0.62, -1.5], ry: 0.3, colour: GOLD });
    cushion(kit, { at: [1.85, 0.62, -2.8], ry: -0.4, colour: GOLD, s: 0.36 });
    // somebody’s trunk dragged down and left by the stairs
    trunk(kit, { at: at3(-1.15, R - 2.2, 0), ry: -1.15 + Math.PI / 2, colour: '#5a2a18' });
    // candles: sconces between the bays, sticks on the tables
    tapers.push(
      ...[-0.26, 0.26, -0.78, 0.78].map((a) => sconce(kit, { at: at3(a, R - 0.06, 2.3), ry: a + Math.PI })),
      candlestick(kit, { at: [2.4, 0.79, 1.6] }),
      candlestick(kit, { at: [-0.2, 0.455, -2.6], h: 0.16 }),
    );
    // the house’s banners between the bays and over the stairs
    const banners = createBanners(
      [1.3, -1.3, 2.2].map((a) => ({ house: 'gryffindor', at: at3(a, R - 0.12, H - 0.3), ry: a + Math.PI })),
      { renderer, w: 1.1, h: 2.4 },
    );
    group.add(banners.group);
    // the board, on the wall by the hole
    kit.box('darkoak', ...at3(Math.PI / 2 + 0.33, R - 0.08, 1.0), 1.9, 1.25, 0.08, { ry: Math.PI / 2 + 0.33 + Math.PI });
    const sound = createRoomSound(rt, 'gryffindor');
    let fire = null;
    let flare = 0;
    return {
      fires: [{ at: fireAt, w: 1.5, h: 1.25, tongues: 6 }],
      onFires: (list) => (fire = list[0] ?? null),
      board: { w: 1.75, h: 1.12, at: at3(Math.PI / 2 + 0.33, R - 0.13, 1.62), ry: Math.PI / 2 + 0.33 + Math.PI },
      rug: { colours: [RED, GOLD, '#3a1a14'], r: 2.1, at: [0, 0.01, -2.4] },
      tapers,
      live: [
        { dispose: () => (banners.dispose(), books.dispose(), view.dispose(), brick.dispose()), set: (p) => view.set(p) },
        {
          step(dt) {
            sound.step(dt);
            if (flare > 0) {
              flare = Math.max(0, flare - dt);
              fire?.group.scale.setScalar(1 + flare * 0.25);
            }
          },
          dispose: () => sound.dispose(),
        },
      ],
      doors: [
        {
          id: 'girls',
          at: polar(STAIRS[1].from, R - 1.6),
          r: 1.1,
          verb: 'Go up',
          name: STAIRS[1].name,
          act: () => {
            // (once a visit the stairs flatten into a slide; after that they let you be)
            toast(slid ? 'The stairs stay stairs this time. You still don’t trust them.' : 'Halfway up, the stairs flatten into a stone slide and you’re back on the rug.');
            slid = true;
          },
        },
        {
          id: 'log',
          at: [-1.3, -3.6],
          r: 0.9,
          verb: 'Put a log on',
          name: 'The fire',
          act: () => {
            flare = 2.4;
            toast('The log catches with a roar and the whole room goes gold for a moment.');
          },
        },
        {
          id: 'snap',
          at: [2.0, 0.9],
          r: 1.0,
          verb: 'Deal a hand of',
          name: 'Exploding Snap',
          act: () => toast(['Snap. The pack goes off in your face and leaves your eyebrows smoking.', 'You win the hand. The cards sulk and fizz.', 'Somebody shouts snap before you do. The table goes up in sparks.'][Math.floor(Math.random() * 3)]),
        },
      ],
      flights,
    };
  },
});
