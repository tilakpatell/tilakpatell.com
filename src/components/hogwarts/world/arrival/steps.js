// The steps (the design’s §4.2, beat three): the boats come in under the
// cliff to an underground harbour (black water in a channel of rock, a stone
// quay, torches in iron brackets, the boats bumping at their rings), and the
// first-years climb a long stair up through the rock behind Hagrid’s lantern
// and come out at the top before the great oak doors, open, the light
// pouring out; inside, the Entrance Hall: flagstones, torches, the doors to
// the Great Hall on the right with the noise of the school behind them, and
// the marble staircase ahead with Professor McGonagall waiting on it.
//
// The set’s frame: the water channel down the −x side, the quay at y 0.6, the
// stair from z 6 rising up +z to the top at y 13.5 and z 60; the Entrance
// Hall from z 65 to 86 at that height.
//
//   (its numbers: ./sets.js’s STEPS and stairY)
//   createSteps({ rt, kit, tier, at }) → { group, step(dt, { camera }), dispose() }

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRoomKit } from '../../rooms/kit';
import { clothMaterial } from '../../rooms/parts/surfaces';
import { createWindows } from '../../rooms/parts/glass';
import { createFire } from '../../rooms/parts/fire';
import { doors } from '../../rooms/parts/furniture';
import { createCrowd } from '../../cast/crowd';
import { walkOn } from './walkers';
import { CROWD, figure } from '../../cast/figures';
import { hullGeometry } from './flotilla';
import { STEPS, stairY } from './sets';
import { shapes, release } from './build';



// a fallen stone: an icosahedron once divided, its points pushed in and out a little and its normals smoothed
// (undivided, its twenty flat faces each took one shade, a cut-gem in a cave of rock)
function rubble(r, rnd) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position;
  const at = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!at.has(key)) at.set(key, 0.82 + rnd() * 0.3);
    const k = at.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const merged = mergeVertices(g);
  g.dispose();
  merged.computeVertexNormals();
  return merged;
}

export function createSteps({ rt = null, kit, tier = 'high', at = [0, 0, 0] }) {
  void kit;
  const group = new THREE.Group();
  group.name = 'arrival:steps';
  group.position.set(...at);
  group.visible = false;
  const K = createRoomKit({ tier });
  const { quay: Q, water: Wt, stair: S, hall: H, marble: M } = STEPS;
  const rock = K.paint('#6a645b', { scan: 'rock', metres: 3.2, strength: 0.8, rough: 1 });
  const B = shapes(K);

  // the harbour: black water in its channel, the quay, the cave’s rock round all of it
  const waterMat = K.paint('#05080a', { rough: 0.08, metal: 0.6 });
  K.box(waterMat, (Wt.x0 + Wt.x1) / 2, -0.4, (Wt.z0 + Wt.z1) / 2, Wt.x1 - Wt.x0 + 1, 0.4, Wt.z1 - Wt.z0);
  K.box('flags', (Q.x0 + Q.x1) / 2, -0.6, (Q.z0 + Q.z1) / 2, Q.x1 - Q.x0, Q.y + 0.6, Q.z1 - Q.z0);
  K.box('ashlar', Q.x0 + 0.2, Q.y - 0.1, (Q.z0 + Q.z1) / 2, 0.4, 0.14, Q.z1 - Q.z0);
  // (the quay's ironwork painted, not bare: the kit's iron is a bare metal, and down here, with no sky for it
  // to mirror, a bare metal is a black cut-out; paint takes the torches' light as a dull, worn black does)
  const ironwork = K.paint('#5a554d', { scan: 'metal', metres: 0.8, strength: 0.55, rough: 0.6, metal: 0.15 });
  for (let z = Q.z0 + 1.5; z < Q.z1; z += 4) {
    K.cyl(ironwork, Q.x0 + 0.5, Q.y, z, 0.07, 0.09, 0.5, { seg: 12 });
    K.add(ironwork, new THREE.TorusGeometry(0.12, 0.02, 8, 16), { at: [Q.x0 + 0.5, Q.y + 0.45, z], ry: Math.PI / 2 });
  }
  // the quay’s back wall: coursed stone with buttresses and rings, a string course over them
  const qz = (Q.z0 + Q.z1) / 2;
  const ql = Q.z1 - Q.z0;
  B.box('stonedark', Q.x1 + 0.3, Q.y + 2.6, qz, 0.6, 5.2, ql);
  B.box('ashlar', Q.x1 - 0.02, Q.y + 0.35, qz, 0.16, 0.7, ql);
  B.box('ashlar', Q.x1 - 0.02, Q.y + 4.3, qz, 0.2, 0.26, ql);
  for (let z = Q.z0 + 1; z < Q.z1; z += 4.5) {
    B.box('ashlar', Q.x1 - 0.2, Q.y + 1.9, z, 0.5, 3.8, 0.8);
    B.box('ashlar', Q.x1 - 0.3, Q.y + 3.95, z, 0.3, 0.5, 0.8, { rz: 0.5 });
    B.ring(ironwork, Q.x1 - 0.5, Q.y + 1.3, z + 2.2, 0.13, 0.022, 'x', { seg: 10, tube: 5 });
  }
  // a landing stage of timber let down to the water from the quay’s edge, on piles, with its steps
  const stage = K.paint('#4a3524', { rough: 0.8, scan: 'wood', metres: 0.9, strength: 0.6 });
  for (const z of [-11.5, -2.5]) {
    for (let i = 0; i < 9; i++) B.box(stage, Q.x0 - 0.75, 0.06, z - 1.2 + i * 0.3, 1.5, 0.05, 0.27);
    for (const [dx, dz] of [[-1.4, -1.25], [-1.4, 1.25], [-0.1, -1.25], [-0.1, 1.25]]) B.cyl(stage, Q.x0 + dx, -0.1, z + dz, 0.08, 0.09, 0.7, 'y', { seg: 7 });
    for (let k = 0; k < 3; k++) B.box('flags', Q.x0 + 0.25, Q.y - 0.1 - k * 0.18, z, 0.5, 0.18, 1.2 + k * 0.3);
    B.rod(ironwork, [Q.x0 - 1.45, 0.1, z - 1.25], [Q.x0 - 1.45, 1.0, z - 1.25], 0.02);
    B.rod(ironwork, [Q.x0 - 1.45, 1.0, z - 1.25], [Q.x0 - 1.45, 1.0, z + 1.25], 0.02);
    B.rod(ironwork, [Q.x0 - 1.45, 0.1, z + 1.25], [Q.x0 - 1.45, 1.0, z + 1.25], 0.02);
  }
  // what a boathouse keeps: barrels, crates, coils of rope, oars stood against the wall, a lantern on a hook
  for (const [x, z, r] of [[4.2, -12.4, 0.36], [3.5, -12.8, 0.32], [4.3, -11.6, 0.3], [4.25, 3.2, 0.36]]) {
    B.cyl(stage, x, Q.y + 0.45, z, r * 0.88, r * 0.88, 0.9, 'y', { seg: 12 });
    B.cyl(stage, x, Q.y + 0.45, z, r, r, 0.4, 'y', { seg: 12, open: true });
    for (const y of [0.14, 0.76]) B.cyl(ironwork, x, Q.y + y, z, r * 0.92, r * 0.92, 0.05, 'y', { seg: 12, open: true });
  }
  for (const [x, z, sz, ry] of [[4.1, -6.5, 0.7, 0.2], [4.2, -5.6, 0.55, -0.3], [4.05, -6.3, 0.5, 0.5]]) B.box(stage, x, Q.y + (sz === 0.5 ? 0.95 : sz / 2), z, sz, sz, sz, { ry });
  // (laid hemp: the wood scan's grain, fine, for its twist)
  const hemp = K.paint('#8a7550', { rough: 1, scan: 'wood', metres: 0.25, strength: 0.6 });
  for (const [x, z] of [[-1.0, -7.8], [-0.9, 0.6], [3.9, -1.4]]) for (let k = 0; k < 4; k++) B.ring(hemp, x, Q.y + 0.04 + k * 0.07, z, 0.3 - k * 0.03, 0.04, 'y', { seg: 12, tube: 5 });
  for (let i = 0; i < 5; i++) {
    const z = -9.6 + i * 0.22;
    B.rod(stage, [4.1, Q.y, z], [4.75, Q.y + 2.9, z], 0.025, { seg: 5 });
    B.box(stage, 4.78, Q.y + 3.15, z, 0.03, 0.6, 0.15, { rz: -0.22 });
  }
  const lanternGlass = K.glow('#ffb45c', 2.4);
  for (const z of [-3.2, -12]) {
    B.rod('iron', [Q.x1 - 0.05, Q.y + 3.2, z], [Q.x1 - 0.9, Q.y + 3.2, z], 0.02);
    B.rod('iron', [Q.x1 - 0.05, Q.y + 2.7, z], [Q.x1 - 0.6, Q.y + 3.2, z], 0.015);
    B.rod('iron', [Q.x1 - 0.85, Q.y + 3.2, z], [Q.x1 - 0.85, Q.y + 3.0, z], 0.008, { seg: 4 });
    B.cone('iron', Q.x1 - 0.85, Q.y + 2.92, z, 0.16, 0.1, { seg: 6 });
    B.cyl(lanternGlass, Q.x1 - 0.85, Q.y + 2.8, z, 0.11, 0.08, 0.24, 'y', { seg: 6 });
    B.cyl('iron', Q.x1 - 0.85, Q.y + 2.66, z, 0.09, 0.05, 0.04, 'y', { seg: 6 });
  }
  // the stair’s mouth: an arch of dressed stone, its jambs and voussoirs proud of the rock
  for (const e of [-1, 1]) {
    B.box('ashlar', e * (S.w / 2 + 0.35), Q.y + 1.5, S.z0 - 0.1, 0.7, 3.0, 0.9);
    B.box('ashlar', e * (S.w / 2 + 0.35), Q.y + 3.1, S.z0 - 0.1, 0.86, 0.2, 1.0);
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    B.box('ashlar', Math.cos(a) * (S.w / 2 + 0.3), Q.y + 3.2 + Math.sin(a) * (S.w / 2 + 0.3), S.z0 - 0.1, 0.72, 0.62, 0.9 + (i === 4 ? 0.12 : 0), { rz: a - Math.PI / 2 });
  }
  // the rock’s own teeth from the roof over the water, and fallen stone along the far side
  let sd = 31;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < (tier === 'low' ? 10 : 26); i++) {
    const x = -9.5 + rnd() * 9;
    const z = -40 + rnd() * 44;
    const h = 0.6 + rnd() * 2.2;
    const top = Math.sqrt(Math.max(1, 81 - (x + 1) * (x + 1))) - 0.9;
    B.cone(rock, x, top, z, 0.18 + h * 0.12, h, { seg: 6, rx: Math.PI, ry: rnd() * 3 });
  }
  for (let i = 0; i < 14; i++) {
    const z = -38 + i * 3.1 + rnd();
    B.geo(rock, rubble(0.5 + rnd() * 0.7, rnd), { at: [-9 + rnd() * 0.9, 0.1 + rnd() * 0.3, z], rx: rnd() * 3, ry: rnd() * 3, s: [1, 0.6 + rnd() * 0.5, 1.2] });
  }
  // the cave: a long vault of rough rock over the water and the quay
  // (the half over the top, from the water's far side to behind the quay's wall: the half it was, standing
  // on its side, roofed the water and left the quay open to a black nothing over its wall)
  const cave = new THREE.CylinderGeometry(9, 9, 60, 20, 6, true, 0, Math.PI);
  cave.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  // (rough: each vertex pushed by a little noise, so it reads as rock and not a pipe)
  const p = cave.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.sin(x * 0.9 + z * 0.37) * 0.5 + Math.sin(y * 1.3 - z * 0.71) * 0.4 + Math.sin(z * 2.1 + x) * 0.25;
    p.setXYZ(i, x * (1 + n * 0.06), y * (1 + n * 0.06), z);
  }
  // (its faces turned inward: the cave is seen from inside)
  cave.index && cave.setIndex(Array.from(cave.index.array).reverse());
  cave.computeVertexNormals();
  K.add(rock, cave, { at: [-1, -0.5, -18] });

  // the moored boats bumping at the quay
  const hull = hullGeometry({ len: 4.3, beam: 1.4, depth: 0.6 });
  const boatMat = K.paint('#3b2a1e', { rough: 0.7, scan: 'wood', metres: 0.9, strength: 0.55 });
  const fittings = mergeGeometries([
    ...[[0.85, 1.12], [-0.05, 1.3], [-0.95, 1.0]].map(([z, w]) => new THREE.BoxGeometry(w, 0.05, 0.24).translate(0, 0.37, z)),
    new THREE.CylinderGeometry(0.025, 0.03, 1.1, 6).translate(0, 1.05, -1.8),
    new THREE.BoxGeometry(0.04, 0.04, 0.34).translate(0, 1.58, -1.94),
    new THREE.ConeGeometry(0.14, 0.1, 6).translate(0, 1.48, -2.04),
  ]);
  const boatLamp = new THREE.CylinderGeometry(0.1, 0.07, 0.22, 6).translate(0, 1.32, -2.04);
  const boatGlow = K.glow('#ffa850', 3);
  const boats = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(i ? hull : hull, boatMat);
    b.position.set(-4.6, -0.3, -10 + i * 4.6);
    b.rotation.y = Math.PI + (i % 2 ? 0.06 : -0.05);
    // (each with its thwarts, and its lantern still lit on its pole)
    b.add(new THREE.Mesh(fittings, boatMat), new THREE.Mesh(boatLamp, boatGlow));
    group.add(b);
    boats.push(b);
  }

  // the stair up through the rock: treads, the tunnel’s walls and its arched roof
  const steps = Math.round((S.z1 - S.z0) / 0.75);
  for (let i = 0; i < steps; i++) {
    const z = S.z0 + i * 0.75;
    const y = S.y0 + (i / steps) * (S.y1 - S.y0);
    K.box('flags', 0, y - 0.6, z + 0.375, S.w, 0.6 + (S.y1 - S.y0) / steps, 0.75);
  }
  const run = Math.hypot(S.z1 - S.z0, S.y1 - S.y0);
  const slope = Math.atan2(S.y1 - S.y0, S.z1 - S.z0);
  const midZ = (S.z0 + S.z1) / 2;
  const midY = (S.y0 + S.y1) / 2;
  for (const side of [-1, 1]) K.box(rock, side * (S.w / 2 + 0.6), midY - 2, midZ, 1.2, 6.5, run + 1, { rx: -slope });
  // (the half that is overhead once it is laid along the stair: it lay under the treads, a trough, and hid them)
  const roof = new THREE.CylinderGeometry(S.w / 2 + 0.5, S.w / 2 + 0.5, run + 1, 12, 1, true, Math.PI / 2, Math.PI);
  roof.rotateX(Math.PI / 2);
  roof.setIndex(Array.from(roof.index.array).reverse());
  roof.computeVertexNormals();
  K.add(rock, roof, { at: [0, midY + 2.9, midZ], rx: -slope });

  // the top: a terrace of grass under the night, the castle’s wall and its great doors open
  K.box(K.paint('#1c2a1a', { scan: 'grass', metres: 2, strength: 0.6, rough: 1 }), 0, S.y1 - 0.3, 62, 40, 0.3, 6);
  K.box('stone', -15.5, S.y1, 65, 13, 22, 1.4);
  K.box('stone', 15.5, S.y1, 65, 13, 22, 1.4);
  K.box('stone', 0, S.y1 + 8.6, 65, 18, 13.4, 1.4);
  doors(K, { at: [0, S.y1, 65.6], ry: 0, w: 5.6, h: 8.4, open: 0.85 });

  // the Entrance Hall: flags, its walls and roof, the marble stair, the Great Hall’s doors on the right
  K.box('flags', 0, H.y - 0.3, (H.z0 + H.z1) / 2, H.x1 - H.x0, 0.3, H.z1 - H.z0);
  for (const side of [-1, 1]) K.box('stone', side * (H.x1 + 0.5), H.y, (H.z0 + H.z1) / 2, 1, H.h, H.z1 - H.z0);
  K.box('stone', 0, H.y, H.z1 + 0.5, H.x1 - H.x0 + 2, H.h, 1);
  K.box('stonedark', 0, H.y + H.h, (H.z0 + H.z1) / 2, H.x1 - H.x0 + 2, 1, H.z1 - H.z0 + 2);
  // (the ribs across its roof)
  for (let z = H.z0 + 3; z < H.z1; z += 4.5) K.box('ashlar', 0, H.y + H.h - 0.8, z, H.x1 - H.x0, 0.8, 0.5);
  const treads = 14;
  for (let i = 0; i < treads; i++) {
    const z = M.z0 + (i / treads) * (M.z1 - M.z0);
    K.box('ashlar', 0, H.y, z + (M.z1 - M.z0) / treads / 2, 7 - i * 0.05, ((i + 1) / treads) * M.rise, (M.z1 - M.z0) / treads);
  }
  const hallMid = (H.z0 + H.z1) / 2;
  const hallLen = H.z1 - H.z0;
  const crimson = K.paint('#7a1420', { rough: 0.95 });
  const marbleRun = M.z1 - M.z0;
  for (const side of [-1, 1]) {
    // the balustrade: a turned baluster a tread, the rail on them, a newel at the foot with its stone ball
    for (let i = 0; i < treads; i++) {
      const z = M.z0 + ((i + 0.5) / treads) * marbleRun;
      const y = H.y + ((i + 1) / treads) * M.rise;
      K.cyl('ashlar', side * 3.6, y, z, 0.05, 0.08, 0.3, { seg: 8 });
      B.ball('ashlar', side * 3.6, y + 0.4, z, 0.09, { sy: 1.5, seg: 8 });
      K.cyl('ashlar', side * 3.6, y + 0.5, z, 0.07, 0.05, 0.36, { seg: 8 });
    }
    K.box('ashlar', side * 3.6, H.y + M.rise / 2 + 0.9, (M.z0 + M.z1) / 2 + 0.3, 0.26, 0.16, Math.hypot(marbleRun, M.rise), { rx: -Math.atan2(M.rise, marbleRun) });
    K.box('ashlar', side * 3.6, H.y, M.z0 - 0.3, 0.6, 1.5, 0.6);
    K.box('ashlar', side * 3.6, H.y + 1.5, M.z0 - 0.3, 0.74, 0.12, 0.74);
    B.ball('ashlar', side * 3.6, H.y + 1.9, M.z0 - 0.3, 0.3, { seg: 12 });
    // the hall’s long walls: a plinth, engaged shafts on their bases, capitals, pointed arches sprung between them, a string course
    const wx = side * (H.x1 - 0.02);
    K.box('ashlar', wx - side * 0.12, H.y, hallMid, 0.3, 0.7, hallLen);
    K.box('ashlar', wx - side * 0.08, H.y + 8.4, hallMid, 0.2, 0.3, hallLen);
    const bays = 5;
    const bay = hallLen / bays;
    for (let k = 0; k <= bays; k++) {
      const z = H.z0 + k * bay;
      K.box('ashlar', wx - side * 0.25, H.y, z, 0.6, 1.0, 0.7);
      B.cyl('ashlar', wx - side * 0.2, H.y + 3.5, z, 0.2, 0.22, 5.0, 'y', { seg: 10 });
      B.cyl('ashlar', wx - side * 0.2, H.y + 6.15, z, 0.34, 0.2, 0.3, 'y', { seg: 10 });
      K.box('ashlar', wx - side * 0.2, H.y + 6.3, z, 0.7, 0.14, 0.7);
      if (k === bays) continue;
      // (a pointed arch: two arcs struck from the far springing, meeting over the bay’s middle)
      for (const e of [0, 1]) B.ring('ashlar', wx - side * 0.12, H.y + 6.44, z + (e ? 0 : bay), bay, 0.13, 'x', { seg: 10, tube: 5, arc: Math.PI / 3, turn: (side > 0) === Boolean(e) ? 0 : (Math.PI * 2) / 3 });
      // the wall inside the arch a shade darker, so the arcade stands off it
      K.box('stonedark', wx - side * 0.03, H.y + 0.7, z + bay / 2, 0.08, 5.6, bay - 0.6);
    }
  }
  // the runner up the marble stair: crimson, a gold edge either side, lying on every tread
  for (let i = 0; i < treads; i++) {
    const depth = marbleRun / treads;
    const z = M.z0 + (i + 0.5) * depth;
    const y = H.y + ((i + 1) / treads) * M.rise;
    B.box(crimson, 0, y + 0.012, z, 2.6, 0.024, depth + 0.02);
    B.box(crimson, 0, y - M.rise / treads / 2, z - depth / 2 - 0.012, 2.6, M.rise / treads, 0.024);
    for (const e of [-1, 1]) B.box('gold', e * 1.22, y + 0.016, z, 0.07, 0.026, depth + 0.02);
  }
  B.box(crimson, 0, H.y + 0.012, M.z0 - 2.2, 2.6, 0.024, 4.4);
  // over the stair’s head, a tall window of three lights: the rooms’ leaded glass (rooms/parts/glass.js), diamond
  // quarries in lead, each pane a little different, the night’s sky behind them, a candle’s glint here and there;
  // the saddle bars across them iron that catches the lamps (flat blue boxes, they read as painted card)
  const wy = H.y + M.rise + 2.2;
  const lights = createWindows([-1, 0, 1].map((e) => ({ at: [e * 1.5, wy, H.z1 - 0.03], w: 1.2, h: 5.4, ry: Math.PI })));
  group.add(lights.group);
  // (a moonlit night behind them, a little lighter than the rooms' darkest: from the stair's foot the window
  // is what the eye goes to, and a moonless black read as a hole in the wall)
  lights.set({ day: 0.14 });
  const bars = K.paint('#3a3631', { rough: 0.35, metal: 0.5 });
  for (const e of [-1, 0, 1]) {
    for (const y of [1.2, 2.4, 3.6]) B.box(bars, e * 1.5, wy + y, H.z1 - 0.06, 1.2, 0.035, 0.035);
    B.box(bars, e * 1.5, wy + 2.4, H.z1 - 0.06, 0.03, 4.8, 0.03);
  }
  for (const e of [-2.25, -0.75, 0.75, 2.25]) B.box('ashlar', e, wy + 2.6, H.z1 - 0.1, 0.24, 5.4, 0.3);
  B.box('ashlar', 0, wy - 0.12, H.z1 - 0.14, 5.2, 0.24, 0.4);
  // the four houses’ banners hung down the end wall either side of it: woven cloth in each one’s two colours
  // (rooms/parts/surfaces.js’s), hung in two soft folds from the rod, a stripe down the middle and a hem along
  // the foot that follow the folds, and the swallowtail point below (a flat card each, they read as paint)
  // (Ravenclaw's blue lifted from a near-black navy, and Hufflepuff's black stripe to a dark brown: in the hall's
  // torchlight both read as black strips beside the gold and the green)
  const banners = [['#7f0909', '#d3a625'], ['#1a472a', '#aaaaaa'], ['#24407e', '#a8783a'], ['#ecb939', '#4a3a2a']];
  const BW = 1.6;
  const folded = (w, h, segs, { lift = 0, depth = 0.07 } = {}) => {
    const g = new THREE.PlaneGeometry(w, h, segs, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, depth * Math.sin((p.getX(i) / BW + 0.5) * Math.PI * 4) + lift);
    g.computeVertexNormals();
    return g;
  };
  [-7, -4.6, 4.6, 7].forEach((x, i) => {
    const [robe, trim] = banners[i];
    const cloth = clothMaterial({ colour: robe, side: THREE.DoubleSide });
    const band = clothMaterial({ colour: trim, side: THREE.DoubleSide });
    B.rod('iron', [x - 0.9, H.y + 11, H.z1 - 0.2], [x + 0.9, H.y + 11, H.z1 - 0.2], 0.04);
    B.geo(cloth, folded(BW, 5.8, 32), { at: [x, H.y + 8.1, H.z1 - 0.28], ry: Math.PI });
    B.geo(band, folded(0.36, 5.8, 8, { lift: 0.012 }), { at: [x, H.y + 8.1, H.z1 - 0.28], ry: Math.PI });
    B.geo(band, folded(BW, 0.14, 32, { lift: 0.014 }), { at: [x, H.y + 5.27, H.z1 - 0.28], ry: Math.PI });
    B.geo(cloth, folded(1.13, 1.13, 16, { depth: 0.035 }), { at: [x, H.y + 5.05, H.z1 - 0.28], ry: Math.PI, rz: Math.PI / 4 });
  });
  // a wheel of candles hung on chains over the hall’s middle
  const ring = [0, H.y + 8.2, 73];
  B.ring('iron', ring[0], ring[1], ring[2], 2.2, 0.07, 'y', { seg: 28, tube: 6 });
  B.ring('iron', ring[0], ring[1] - 0.12, ring[2], 2.2, 0.03, 'y', { seg: 28, tube: 4 });
  for (let i = 0; i < 4; i++) B.rod('iron', [ring[0] + Math.cos(i * 1.571 + 0.4) * 2.2, ring[1], ring[2] + Math.sin(i * 1.571 + 0.4) * 2.2], [ring[0], H.y + H.h - 0.9, ring[2]], 0.02, { seg: 4 });
  const flame = K.glow('#ffd58a', 3.6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [cx, cz] = [ring[0] + Math.cos(a) * 2.2, ring[2] + Math.sin(a) * 2.2];
    B.cyl('iron', cx, ring[1] + 0.09, cz, 0.09, 0.05, 0.04, 'y', { seg: 6 });
    B.cyl('wax', cx, ring[1] + 0.26, cz, 0.035, 0.04, 0.3, 'y', { seg: 6 });
    B.ball(flame, cx, ring[1] + 0.47, cz, 0.035, { sy: 2, seg: 6 });
  }
  doors(K, { at: [H.x1 - 0.05, H.y, 72], ry: -Math.PI / 2, w: 4.6, h: 7.2, open: 0 });
  // (the light from the Great Hall under its doors and at their meeting)
  K.box(K.glow('#ffc27a', 2.2), H.x1 - 0.2, H.y + 0.01, 72, 0.06, 0.05, 4.4);
  K.box(K.glow('#ffb46a', 1.4), H.x1 - 0.24, H.y + 0.1, 72, 0.02, 6.9, 0.05);

  // torches: on the quay, up the stair, either side of the doors, round the Entrance Hall
  const torchAt = [
    [Q.x1 - 0.2, Q.y + 2.2, -8, -1],
    [Q.x1 - 0.2, Q.y + 2.2, 2, -1],
    ...[14, 26, 38, 50].map((z, i) => [(i % 2 ? 1 : -1) * (S.w / 2 + 0.05), stairY(z) + 2.1, z, i % 2 ? -1 : 1]),
    [-3.6, S.y1 + 3.2, 64.2, 0],
    [3.6, S.y1 + 3.2, 64.2, 0],
    [H.x0 + 0.2, H.y + 3.4, 70, 1],
    [H.x0 + 0.2, H.y + 3.4, 80, 1],
    [H.x1 - 0.2, H.y + 3.4, 79, -1],
  ];
  const fires = [];
  for (const [x, y, z, face] of torchAt) {
    K.cyl('iron', x + face * 0.18, y - 0.45, z, 0.05, 0.03, 0.45, { seg: 6, rz: face * 0.5 });
    K.cyl('iron', x + face * 0.3, y - 0.05, z, 0.08, 0.05, 0.12, { seg: 8 });
    const f = createFire({ at: [x + face * 0.3, y + 0.05, z], w: 0.3, h: 0.55, tongues: 2, tier: fires.length < 6 ? tier : 'low', light: true });
    group.add(f.group);
    fires.push(f);
  }

  // up the stair ahead: the first-years climbing behind Hagrid; and McGonagall waiting on the marble
  const climbers = [];
  const C = STEPS.climb;
  for (let i = 0; i < (tier === 'low' ? 5 : 9); i++) climbers.push({ z: C.z0 + i * C.gap, x: (i % 2 ? 0.55 : -0.55) + (i % 3) * 0.12, v: C.v });
  // (climbing, and standing at the top once they have come up to it: walkers.js; the crowd's second clip is the stand)
  const crowd = createCrowd({ rt, spots: climbers.map((c) => ({ at: [c.x, stairY(c.z), c.z], yaw: 0 })), bodies: CROWD, clips: { idle: 'walk', cheer: 'idle' }, tier, sit: false });
  group.add(crowd.group);
  const hagrid = figure('hagrid', { rt, seed: 13 });
  hagrid.set({ base: 'lantern' });
  group.add(hagrid.group);
  const mcg = figure('mcgonagall', { rt, seed: 21 });
  mcg.set({ base: null, speed: 0 });
  const mz = STEPS.mcgonagall[2];
  const my = H.y + ((mz - M.z0) / (M.z1 - M.z0)) * M.rise;
  mcg.group.position.set(STEPS.mcgonagall[0], my, mz);
  mcg.group.rotation.y = Math.PI;
  group.add(mcg.group);
  // (the torches’ warmth everywhere they reach, and a lamp over McGonagall’s stair:
  // no moon down here, and only a little through the doors)
  // (a gentler fill than it was, 1.6 of a saturated orange, which washed every wall one flat yellow and
  // left the torches nothing to light)
  // (and lifted from there: at the doors' beat the stone read one cold grey and McGonagall a dark shape with no
  // face, on a dim screen a black one; a paler, less orange fill with a warmer floor, so the stone reads and the
  // walls keep their torches' pools)
  const warm = new THREE.HemisphereLight(0xe6c8a8, 0x4a3828, 1.3);
  warm.position.set(0, 20, 30);
  const hallLamp = new THREE.PointLight(0xffc488, 120, 32, 1.5);
  hallLamp.position.set(0, H.y + 7.6, 73);
  // (McGonagall lit from the front, as from the candles over the doors: her face and robe from the doors' shot,
  // a short reach so the stair behind her stays in its shadow)
  const mcgLamp = new THREE.PointLight(0xffd2a0, 28, 7, 2);
  mcgLamp.position.set(STEPS.mcgonagall[0] + 0.6, my + 2.4, mz - 3.2);
  const quayLamp = new THREE.PointLight(0xffa860, 60, 28, 1.4);
  quayLamp.position.set(2, Q.y + 3.5, -4);
  group.add(warm, hallLamp, mcgLamp, quayLamp);
  K.build(group);

  let t = 0;
  // (the climbers’ places, written in place each frame: nothing made in the loop)
  const climbAt = climbers.map((c) => ({ at: [c.x, stairY(c.z), c.z], yaw: 0 }));
  return {
    group,
    ready: Promise.all([crowd.ready, hagrid.ready, mcg.ready]),
    step(dt, { camera } = {}) {
      t += dt;
      for (const f of fires) f.step(dt);
      // (up to the top and stood there: they once went 44 m back down from it in the stair's shot)
      walkOn(climbers, dt, S.z1 - 1, { key: 'z', back: 44 });
      let lead = 0;
      for (let i = 0; i < climbers.length; i++) {
        const c = climbers[i];
        climbAt[i].at[1] = stairY(c.z);
        climbAt[i].at[2] = c.z;
        lead = Math.max(lead, c.z + 3);
        const p = crowd.places[i];
        if (!p) continue;
        if (c.stood && p.doing !== 'cheer') crowd.cheer((q) => q === p, 1e6);
        else if (!c.stood && p.doing === 'cheer') p.until = 0;
      }
      crowd.move(climbAt);
      crowd.step(dt, { camera });
      // Hagrid a few steps ahead of the first of them, his lantern going up into the dark
      hagrid.group.position.set(0.2, stairY(lead), lead);
      hagrid.tick(dt);
      mcg.tick(dt);
      // the moored boats nudging their rings
      boats.forEach((b, i) => {
        b.position.y = -0.3 + Math.sin(t * 0.8 + i) * 0.03;
        b.rotation.z = Math.sin(t * 0.7 + i * 1.3) * 0.03;
      });
    },
    dispose() {
      crowd.dispose();
      hagrid.dispose();
      mcg.dispose();
      for (const f of fires) f.dispose();
      hull.dispose();
      fittings.dispose();
      boatLamp.dispose();
      K.dispose();
      lights.dispose();
      release(group);
      group.removeFromParent();
    },
  };
}
