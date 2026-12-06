// What is on and by the water, drawn from ./waterLife.js's rules. Built in
// code from a few shapes (no kit has a boat in it), each part with its own
// vertex colour, the way ./life.js builds its cars:
//
//   - every boat (the river's launches, eights, kayaks and barges, the sails,
//     the ferry, the marina's moored yachts and motor boats, the drowned
//     city's boats in the streets) is one BatchedMesh: one draw, each boat
//     culled on its own;
//   - their wakes, one instanced draw of a soft V behind each moving boat;
//   - the coast's fixed pieces (the pier and its kiosk, the ferry's stage,
//     the marina's quay, pontoons and breakwater, the lifeguards' towers) one
//     merged mesh; the ship at anchor another;
//   - the beach (umbrellas, towels, the people lying, sitting, swimming and
//     walking the wet sand and the pier, each a swimsuit and a skin, and the
//     water-skier behind the speedboat) one BatchedMesh; the swimming area's
//     buoys one instanced draw;
//   - along the river, the rails and copings on the walls in one long mesh,
//     the posts and the promenades' trees streamed round the camera;
//   - at night the boats' and the pier's lights, one instanced draw.
//
// What floats rides the water's level (the drowned city's is 12 m); what
// moves is put where the rules say each frame. The ferry's and the coast's
// solids go into the map's grid (./waterLife.js's `addSolid`), so he stands
// on the pier and bumps into the ship.
//
//   createWaterLife(world, { tier }) → { group, plan, ferry, update(dt, { night, dim, hold, camera }), dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grain, lumpy, rounded } from '../../../lib/three/grain';
import { WATER_Y, groundAt } from './map';
import { FERRY, RIVER_KINDS, SAILS, SHIP, SPEEDBOAT, addSolid, buoys, coastPlan, ferryAt, ferryBox, moveSolid, riverBoatAt, riverBoats, riverside, sailAt, skierAt, solids, speedboatAt, strollerAt, strollers, streetBoatAt, streetBoats } from './waterLife';

// a part: its own vertex colour, ready to merge (no uvs: nothing here is textured but the wakes)
function part(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], shade = null } = {}) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone());
  g.scale(...s).rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]).translate(...p);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    // (`shade`: a second colour every other face, for stripes)
    const k = shade && Math.floor(i / 3) % 2 ? shade : 1;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, seg = 6) => new THREE.CylinderGeometry(r0, r1, h, seg, 1);
const merge = (parts) => mergeGeometries(parts, false);
// a colour pushed past 1, for the bloom to take (the HQ stage's `hot`, kept here: worlds are islands)
const hot = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// a hull seen from above (bow to +z), extruded `h` up from its keel at y = 0
function hull(len, beam, h, color, { bow = 0.3, stern = 0.85, y = 0 } = {}) {
  const L = len / 2;
  const B = beam / 2;
  const s = new THREE.Shape();
  s.moveTo(-B * stern, -L);
  s.lineTo(B * stern, -L);
  s.lineTo(B, L * (1 - bow * 2));
  s.quadraticCurveTo(B * 0.9, L * 0.92, 0, L);
  s.quadraticCurveTo(-B * 0.9, L * 0.92, -B, L * (1 - bow * 2));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 3 });
  // (the shape's y along the length, its depth up: turned so the bow is +z and the deck on top)
  g.rotateX(-Math.PI / 2).rotateY(Math.PI);
  return part(g, color, { p: [0, y, 0] });
}
const PAINT = 0xffffff; // (the instance's colour)
const SKIN = 0xc68a66;
const DARK = 0x1c2228;
const WOOD = 0x8a6a48;
// a seated figure in a boat, its middle at (x, z)
const sat = (x, y, z, shirt = 0xd8d4cc) => [part(box(0.42, 0.5, 0.26), shirt, { p: [x, y + 0.25, z] }), part(rounded(new THREE.IcosahedronGeometry(0.12, 2)), SKIN, { p: [x, y + 0.62, z] })];

// ── the boats: each kind's geometry, keel at y 0, bow to +z, the water at 0.55 of its freeboard ──
function boatGeometry(kind) {
  const P = [];
  if (kind === 'launch') {
    P.push(hull(11, 2.8, 0.75, PAINT, { y: -0.35 }));
    P.push(part(box(2.3, 0.08, 9), WOOD, { p: [0, 0.36, -0.3] }));
    for (let r = 0; r < 5; r++) for (const x of [-0.6, 0.6]) P.push(...sat(x, 0.36, -3.6 + r * 1.6, [0xc94b3a, 0x3a6fb5, 0xe2b13c, 0x2f8a5f, 0xe8e6e0][(r * 2 + (x > 0)) % 5]));
    P.push(part(box(0.6, 0.55, 0.6), 0xe8e6e0, { p: [0, 0.6, -4.6] }));
  } else if (kind === 'scull') {
    P.push(hull(13, 0.62, 0.32, 0xf3efe6, { bow: 0.45, stern: 0.3, y: -0.12 }));
    for (let r = 0; r < 8; r++) {
      const z = -4.4 + r * 1.2;
      P.push(...sat(0, 0.12, z, 0x23448a));
      P.push(part(box(3.6, 0.04, 0.06), 0x2c2f36, { p: [0, 0.32, z + 0.2], r: [0, r % 2 ? 0.25 : -0.25, 0] }));
    }
  } else if (kind === 'kayak') {
    P.push(hull(4, 0.7, 0.32, PAINT, { bow: 0.45, stern: 0.4, y: -0.12 }));
    P.push(...sat(0, 0.12, 0, 0x2c3a55));
    P.push(part(box(2.4, 0.04, 0.06), DARK, { p: [0, 0.5, 0.1], r: [0, 0.4, 0.3] }));
  } else if (kind === 'barge') {
    P.push(hull(24, 5.2, 0.95, 0x2d3a46, { bow: 0.08, stern: 1, y: -0.6 }));
    P.push(part(box(4.2, 0.5, 15), 0xb08a5a, { p: [0, 0.55, 1.5], s: [1, 1, 1] }));
    P.push(part(new THREE.ConeGeometry(2, 0.5, 4), 0xc29a66, { p: [0, 0.95, 1.5], r: [0, Math.PI / 4, 0], s: [1, 1, 3.4] }));
    P.push(part(box(2.6, 0.7, 2.4), 0xe8e6e0, { p: [0, 0.65, -9.8] }));
  } else if (kind === 'yacht') {
    P.push(hull(10, 3.2, 1.3, 0xf2f2f0, { bow: 0.35, stern: 0.8, y: -0.7 }));
    P.push(part(box(1.8, 0.7, 3.4), 0xe8e6e0, { p: [0, 0.95, -0.6] }));
    P.push(part(box(1.82, 0.22, 2.8), DARK, { p: [0, 1.05, -0.6] }));
    P.push(part(cyl(0.07, 0.09, 13), 0xcfd3d8, { p: [0, 7.1, 0.9] }));
    // the mainsail aft of the mast, the jib before it (the instance's colour is the hull's stripe)
    const main = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.4, 0.8), new THREE.Vector3(0, 13.2, 0.85), new THREE.Vector3(0, 1.5, -3.4)]);
    main.computeVertexNormals();
    P.push(part(main, 0xf7f5ef), part(main.clone().scale(-1, 1, 1), 0xf7f5ef));
    const jib = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 1.2, 4.4), new THREE.Vector3(0, 11.6, 1.0), new THREE.Vector3(0, 1.3, 1.2)]);
    jib.computeVertexNormals();
    P.push(part(jib, 0xf0ece2), part(jib.clone().scale(-1, 1, 1), 0xf0ece2));
    P.push(part(box(3.25, 0.18, 9.6), PAINT, { p: [0, 0.35, -0.2] }));
  } else if (kind === 'motor') {
    P.push(hull(8.5, 2.9, 1.2, 0xf4f4f2, { bow: 0.4, stern: 0.9, y: -0.6 }));
    P.push(part(box(2.2, 0.9, 3.4), 0xf4f4f2, { p: [0, 1.05, -0.4] }));
    P.push(part(box(2.24, 0.35, 3.0), DARK, { p: [0, 1.2, -0.3] }));
    P.push(part(box(2.95, 0.16, 8.0), PAINT, { p: [0, 0.4, -0.2] }));
  } else if (kind === 'speed') {
    // a speedboat: a deep-vee hull, a windscreen, the driver, the outboard
    P.push(hull(SPEEDBOAT.len, 2.3, 1.0, PAINT, { bow: 0.45, stern: 0.9, y: -0.5 }));
    P.push(part(box(2.0, 0.14, 4.6), 0xf2f2f0, { p: [0, 0.5, -0.6] }));
    P.push(part(box(1.8, 0.45, 0.08), 0x9fb4c2, { p: [0, 0.8, 0.9], r: [-0.5, 0, 0] }));
    P.push(...sat(0, 0.55, 0.1, 0xe8e6e0));
    P.push(part(box(0.5, 0.9, 0.5), DARK, { p: [0, 0.3, -SPEEDBOAT.len / 2 - 0.1] }));
  } else if (kind === 'ferry') {
    const L = FERRY.len;
    P.push(hull(L, FERRY.beam, 3.2, 0x1d4f6a, { bow: 0.2, stern: 0.95, y: -2.2 }));
    P.push(part(box(FERRY.beam - 0.6, 0.3, L - 4), 0x9aa4ad, { p: [0, 1.05, -1] }));
    P.push(part(box(FERRY.beam - 1.4, 2.6, L * 0.62), 0xf2f2ef, { p: [0, 2.5, -1.5] }));
    P.push(part(box(FERRY.beam - 1.3, 0.9, L * 0.6), DARK, { p: [0, 2.7, -1.5] }));
    P.push(part(box(FERRY.beam - 3, 2.2, L * 0.34), 0xf2f2ef, { p: [0, 4.9, 0.5] }));
    P.push(part(box(FERRY.beam - 2.9, 0.7, L * 0.32), DARK, { p: [0, 5.1, 0.5] }));
    P.push(part(cyl(0.9, 1.1, 2.6, 10), 0xe2b13c, { p: [0, 7.2, -4] }));
    P.push(part(box(FERRY.beam - 0.4, 0.5, 0.3), 0xe2b13c, { p: [0, 1.4, L / 2 - 4] }));
    for (let k = 0; k < 10; k++) P.push(...sat(-2 + (k % 3) * 2, 1.2, -L / 2 + 4 + Math.floor(k / 3) * 1.4, [0xc94b3a, 0x3a6fb5, 0xe2b13c, 0x7a4fa0][k % 4]));
  }
  return merge(P);
}
const LEN = { ...Object.fromEntries(Object.entries(RIVER_KINDS).map(([k, v]) => [k, v.len])), yacht: 10, motor: 8.5, ferry: FERRY.len, speed: SPEEDBOAT.len, ski: 1.8 };
// how far below the water each kind's keel sits (so its waterline is where it reads right)
const DRAFT = { launch: 0.2, scull: 0.05, kayak: 0.06, barge: 0.25, yacht: 0.4, motor: 0.35, ferry: 1.4, speed: 0.25 };
const HULLS = [0xf2f2f0, 0x23448a, 0xa8261f, 0x2d4a39, 0xe2b13c, 0x4fa3b8, 0xd67b3a, 0x6b6e74];

// the container ship: hull, stacks of boxes in a dozen colours, the bridge at the stern
function shipGeometry() {
  const S = SHIP;
  const P = [hull(S.len, S.beam, S.deck + 8, 0x2a2e33, { bow: 0.12, stern: 0.98, y: -8 })];
  const cols = [0xb8432f, 0x2f6fa8, 0x3d8a4f, 0xd4a530, 0x7a3e8a, 0xd8d4cc, 0x2a6f6a, 0xc9682c, 0x4b4f57, 0x9a2f45];
  let k = 0;
  // (a bay's tier is three blocks across, each a few boxes' width in one colour: from off the ship it reads as boxes)
  const w = (S.beam - 5) / 3;
  for (let z = -S.len / 2 + 46, bay = 0; z < S.len / 2 - 22; z += 6.6, bay++)
    for (let tier = 0; tier < 4 + (bay % 3); tier++)
      for (let c = 0; c < 3; c++) P.push(part(box(w - 0.3, 2.5, 6.1), cols[(k++ * 7 + tier * 3 + bay) % cols.length], { p: [-w + c * w, S.deck + 1.3 + tier * 2.6, z] }));
  P.push(part(box(S.beam - 8, 18, 12), 0xf2f2ef, { p: [0, S.deck + 9, -S.len / 2 + 19] }));
  P.push(part(box(S.beam - 7.8, 1.2, 12.2), DARK, { p: [0, S.deck + 16, -S.len / 2 + 19] }));
  P.push(part(box(S.beam + 2, 0.6, 4), 0xf2f2ef, { p: [0, S.deck + 18, -S.len / 2 + 21] }));
  P.push(part(cyl(1.6, 1.8, 7, 8), 0xa8261f, { p: [0, S.deck + 21, -S.len / 2 + 9] }));
  P.push(part(cyl(0.3, 0.3, 14, 4), 0xd8d4cc, { p: [0, S.deck + 7, S.len / 2 - 8] }));
  return merge(P);
}

// ── the coast's fixed pieces, all in one ──
function coastGeometry(plan, small) {
  const P = [];
  const { pier, marina, stage, beach } = plan;
  // the pier: its deck and head, the piles under, railings both sides, lamps, the kiosk
  const len = pier.z1 - pier.z0;
  P.push(part(box(pier.w, 0.5, len - 8), WOOD, { p: [pier.x, pier.deck - 0.25, (pier.z0 + pier.z1 - 8) / 2] }));
  P.push(part(box(pier.head, 0.5, 18), WOOD, { p: [pier.x, pier.deck - 0.25, pier.z1 + 1] }));
  for (const [x, z] of pier.piles) P.push(part(cyl(0.32, 0.32, 9, small ? 4 : 6), 0x4a3a2c, { p: [x, pier.deck - 4.9, z] }));
  for (const s of [-1, 1]) {
    P.push(part(box(0.12, 0.1, len - 8), 0xe8e6e0, { p: [pier.x + s * (pier.w / 2 - 0.1), pier.deck + 1.05, (pier.z0 + pier.z1) / 2 - 8] }));
    for (let z = pier.z0 + 2; z < pier.z1 - 8; z += 4) P.push(part(box(0.1, 1.05, 0.1), 0xe8e6e0, { p: [pier.x + s * (pier.w / 2 - 0.1), pier.deck + 0.5, z] }));
    for (let z = pier.z0 + 20; z < pier.z1; z += 40) P.push(part(cyl(0.08, 0.1, 4, 5), 0x2f3a44, { p: [pier.x + s * (pier.w / 2 - 0.4), pier.deck + 2, z] }));
  }
  const k = pier.kiosk;
  P.push(part(box(k.w, k.h, k.d), 0xf2efe6, { p: [k.x, pier.deck + k.h / 2, k.z] }));
  P.push(part(box(k.w + 1.6, 0.25, k.d + 2.4), 0xc94b3a, { p: [k.x, pier.deck + k.h + 0.1, k.z], shade: 0.8 }));
  P.push(part(box(k.w + 0.02, 1.2, 0.2), DARK, { p: [k.x, pier.deck + 1.9, k.z + k.d / 2] }));
  // the ferry's stage: a jetty on piles, a shelter at its end
  const sl = stage.z1 - stage.z0;
  P.push(part(box(stage.w, 0.4, sl), 0x8b8f94, { p: [stage.x, stage.deck - 0.2, (stage.z0 + stage.z1) / 2] }));
  for (let z = stage.z0 + 4; z < stage.z1; z += 7) for (const s of [-1, 1]) P.push(part(cyl(0.3, 0.3, 7, 5), 0x3a3f44, { p: [stage.x + s * (stage.w / 2 - 0.4), stage.deck - 3.6, z] }));
  P.push(part(box(4, 0.2, 5), 0x1d4f6a, { p: [stage.x, stage.deck + 2.6, stage.z1 - 3] }));
  for (const [dx, dz] of [[-1.8, -2.3], [1.8, -2.3], [-1.8, 2.3], [1.8, 2.3]]) P.push(part(box(0.12, 2.5, 0.12), 0x2f3a44, { p: [stage.x + dx, stage.deck + 1.25, stage.z1 - 3 + dz] }));
  // the marina: its quay, the pontoons, the breakwater of rock
  const M = marina;
  P.push(part(box(M.x1 + 12 - M.x0, 3.8, 10), 0x9a958a, { p: [(M.x0 + M.x1 + 12) / 2, 0.8 - 1.9, M.quay + 1] }));
  for (const p of M.pontoons) {
    P.push(part(box(p.w, 0.4, p.z1 - p.z0), 0xd9d6cf, { p: [p.x, WATER_Y + 0.35, (p.z0 + p.z1) / 2] }));
    for (let z = p.z0 + 10; z < p.z1; z += 10) P.push(part(box(p.w * 0.7, 0.12, 0.25), 0x4a3a2c, { p: [p.x, WATER_Y + 0.6, z] }));
  }
  for (const b of M.breakwater) {
    P.push(part(box(b.x1 - b.x0, 4.6, b.z1 - b.z0), 0x6d6a64, { p: [(b.x0 + b.x1) / 2, 1.6 - 2.3, (b.z0 + b.z1) / 2] }));
    const along = b.x1 - b.x0 > b.z1 - b.z0;
    const n = Math.floor((along ? b.x1 - b.x0 : b.z1 - b.z0) / 7);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = along ? b.x0 + u * (b.x1 - b.x0) : (b.x0 + b.x1) / 2 + (i % 2 ? 3 : -3);
      const z = along ? (b.z0 + b.z1) / 2 + (i % 2 ? 3 : -3) : b.z0 + u * (b.z1 - b.z0);
      P.push(part(lumpy(2.6 + (i % 3) * 0.6, { detail: 2, seed: 70 + i, amount: 0.28, squash: [1, 0.8, 1] }), [0x77736b, 0x6a665f, 0x827d74][i % 3], { p: [x, 1.2, z], r: [i, i * 2, 0] }));
    }
  }
  // the lighthouse at the end of the breakwater, a small one
  const B0 = M.breakwater[0];
  P.push(part(cyl(1.6, 2, 9, 10), 0xf2f2ef, { p: [B0.x0 + 3, 1.6 + 4.5, (B0.z0 + B0.z1) / 2] }));
  P.push(part(cyl(1.62, 2, 2, 10), 0xa8261f, { p: [B0.x0 + 3, 1.6 + 5, (B0.z0 + B0.z1) / 2] }));
  P.push(part(cyl(1.0, 1.2, 1.6, 8), 0xd4a530, { p: [B0.x0 + 3, 1.6 + 9.8, (B0.z0 + B0.z1) / 2] }));
  // the lifeguards' towers: a white hut on stilts, a red roof, a ladder, a flag
  for (const t of beach.towers) {
    for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) P.push(part(box(0.18, 2.6, 0.18), 0xe8e6e0, { p: [t.x + dx, 1.3, t.z + dz] }));
    P.push(part(box(3.4, 0.2, 3.4), 0xe8e6e0, { p: [t.x, 2.6, t.z] }));
    P.push(part(box(2.6, 1.9, 2.4), 0xf4f4f2, { p: [t.x, 3.6, t.z - 0.3] }));
    P.push(part(box(2.64, 0.6, 1.0), DARK, { p: [t.x, 3.9, t.z + 0.5] }));
    P.push(part(new THREE.ConeGeometry(2.4, 1.1, 4), 0xc93a2e, { p: [t.x, 5.1, t.z - 0.3], r: [0, Math.PI / 4, 0] }));
    P.push(part(box(1.0, 0.1, 3.2), 0xe8e6e0, { p: [t.x, 1.3, t.z + 2.6], r: [-0.9, 0, 0] }));
    P.push(part(cyl(0.04, 0.04, 3.2, 4), 0xd8d4cc, { p: [t.x + 1.5, 6.4, t.z - 1.4] }));
    P.push(part(box(0.02, 0.6, 0.9), 0xd93a2a, { p: [t.x + 1.5, 7.6, t.z - 1.0] }));
  }
  return merge(P);
}

// ── the beach's people: a swimsuit and a skin, standing (y up from the feet); lying and sitting are turns of it ──
function personGeometries() {
  const suit = merge([part(box(0.4, 0.5, 0.24), PAINT, { p: [0, 1.28, 0] }), part(box(0.38, 0.22, 0.25), PAINT, { p: [0, 0.94, 0] })]);
  const skin = merge([
    part(box(0.14, 0.84, 0.16), PAINT, { p: [-0.1, 0.42, 0] }),
    part(box(0.14, 0.84, 0.16), PAINT, { p: [0.1, 0.42, 0] }),
    part(box(0.1, 0.62, 0.11), PAINT, { p: [-0.27, 1.22, 0] }),
    part(box(0.1, 0.62, 0.11), PAINT, { p: [0.27, 1.22, 0] }),
    part(rounded(new THREE.IcosahedronGeometry(0.13, 2)), PAINT, { p: [0, 1.68, 0] }),
  ]);
  return { suit, skin };
}
function umbrellaGeometry() {
  const canopy = new THREE.ConeGeometry(1.35, 0.5, 8, 1, true);
  return merge([part(cyl(0.035, 0.035, 2.4, 4), 0xeeeeee, { p: [0, 1.2, 0] }), part(canopy, PAINT, { p: [0, 2.3, 0], shade: 0.78 }), part(canopy, PAINT, { p: [0, 2.299, 0], r: [Math.PI, 0, 0], s: [1, 0.05, 1], shade: 0.78 })]);
}
const SUITS = [0xc94b3a, 0x3a6fb5, 0x2f8a5f, 0xe2b13c, 0x7a4fa0, 0xe8e6e0, 0x2c2f36, 0xd67b3a, 0x4fa3b8, 0xd94f8a];
const SKINS = [0xf2cfb4, 0xe0ac8a, 0xc68863, 0x9b6747, 0x6e4632];
const SHADES = [0xd8402f, 0x2f6fc0, 0xf2c018, 0x2f9e5b, 0xf08a1c, 0x13a3a8, 0xe85a8a, 0xf4f1e6];
const TOWELS = [0xe85a3a, 0x3a8fd6, 0xf2d04a, 0x6bc08a, 0xb05ad6, 0xf4f1e6, 0xf09a3a, 0x48c2c6];

// ── the riverside's railings: the rails and the stone coping in one long mesh (a few
// hundred triangles); the posts every 3 m are streamed round the camera (./streetKit.js's way) ──
function railGeometry(side) {
  const IRON = 0x1f2a26;
  const top = side.top;
  const P = [];
  for (const r of side.rails) {
    const L = r.z1 - r.z0;
    const mid = (r.z0 + r.z1) / 2;
    P.push(part(box(0.08, 0.08, L), IRON, { p: [r.x, top + 1.08, mid] }), part(box(0.05, 0.05, L), IRON, { p: [r.x, top + 0.55, mid] }), part(box(2.5, 0.16, L), 0xb6b0a4, { p: [r.x, top + 0.04, mid] }));
  }
  return merge(P);
}
// a post: four sides, no top or bottom (nobody sees them)
function postGeometry() {
  const g = part(box(0.09, 1.1, 0.09), 0x1f2a26);
  const keep = (a) => new THREE.BufferAttribute(new Float32Array([...a.array.slice(0, 12 * 3), ...a.array.slice(24 * 3)]), 3);
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) out.setAttribute(k, keep(g.attributes[k]));
  return out.translate(0, 0.55, 0);
}
// how far round the camera the posts and the promenades' trees are drawn
const NEAR = { low: { posts: 260, trees: 650 }, medium: { posts: 380, trees: 1000 }, high: { posts: 520, trees: 1600 }, ultra: { posts: 700, trees: 2400 } };

export function createWaterLife(world, { tier = 'medium' } = {}) {
  const small = tier === 'low';
  const group = new THREE.Group();
  group.name = 'water-life';
  const floating = new THREE.Group(); // (rides the water's level)
  floating.name = 'water-life-floating';
  group.add(floating);
  const plan = coastPlan(world.seed);
  const river = riverBoats(world.seed);
  const streetFleet = streetBoats(world.seed, small ? 24 : 40);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0.08 });
  const owned = [mat];
  const M4 = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler(0, 0, 0, 'YXZ');
  const P = new THREE.Vector3();
  const S1 = new THREE.Vector3(1, 1, 1);
  const C = new THREE.Color();

  // ── what collides ──
  const coastSolids = solids(plan).map((b) => addSolid(world, { ...b, base: [b.y0, b.y1] }));
  const ferrySolid = addSolid(world, ferryBox(0));

  // ── the boats, one BatchedMesh ──
  const kinds = ['launch', 'scull', 'kayak', 'barge', 'yacht', 'motor', 'ferry', 'speed'];
  const geos = Object.fromEntries(kinds.map((k) => [k, boatGeometry(k)]));
  const counts = { launch: 0, scull: 0, kayak: 0, barge: 0, yacht: SAILS.length, motor: streetFleet.length, ferry: 1, speed: 1 };
  for (const b of river) counts[b.kind]++;
  for (const m of plan.marina.moored) counts[m.kind]++;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const verts = kinds.reduce((a, k) => a + geos[k].attributes.position.count, 0);
  const boats = new THREE.BatchedMesh(total, verts, 0, mat);
  boats.name = 'boats';
  // (each boat culled on its own; the batch as a whole not, as its first bounds go stale when they move)
  boats.perObjectFrustumCulled = true;
  boats.frustumCulled = false;
  const gid = Object.fromEntries(kinds.map((k) => [k, boats.addGeometry(geos[k])]));
  for (const k of kinds) geos[k].dispose();
  const add = (kind, colour) => {
    const id = boats.addInstance(gid[kind]);
    boats.setColorAt(id, C.set(HULLS[Math.floor(colour * HULLS.length) % HULLS.length]).lerp(new THREE.Color(1, 1, 1), kind === 'ferry' ? 1 : 0.15));
    return id;
  };
  const place = (id, kind, x, z, yaw, { heel = 0, y = 0 } = {}) => {
    E.set(0, yaw, heel);
    M4.compose(P.set(x, WATER_Y - DRAFT[kind] + y, z), Q.setFromEuler(E), S1);
    boats.setMatrixAt(id, M4);
  };
  const riverIds = river.map((b) => add(b.kind, b.colour));
  const sailIds = SAILS.map((_, i) => add('yacht', (i * 0.37) % 1));
  const ferryId = add('ferry', 0);
  const streetIds = streetFleet.map((b) => add('motor', b.colour));
  const speedId = add('speed', 0.3);
  for (const m of plan.marina.moored) place(add(m.kind, m.colour), m.kind, m.x, m.z, m.yaw);
  floating.add(boats);

  // ── their wakes: a V of foam behind each moving one ──
  const wakeTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y++) {
      const t = y / 256; // 0 at the stern, 1 far behind
      const fade = (1 - t) ** 2;
      const spread = 6 + t * 56;
      // the two arms of the V, thin, and the churned water straight behind, fading sooner
      x.fillStyle = `rgba(255,255,255,${0.85 * fade})`;
      x.fillRect(64 - spread - 1.5, y, 3, 1);
      x.fillRect(64 + spread - 1.5, y, 3, 1);
      x.fillStyle = `rgba(255,255,255,${0.6 * fade * (1 - t) ** 2})`;
      x.fillRect(64 - 4 - t * 8, y, 8 + t * 16, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false; // (the canvas's top row at the stern)
    return t;
  })();
  const wakeMat = new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  owned.push(wakeMat, wakeTex);
  const movers = river.length + SAILS.length + 1 + streetFleet.length + 2;
  const wakes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), wakeMat, movers);
  wakes.name = 'wakes';
  wakes.frustumCulled = false;
  wakes.renderOrder = 2;
  wakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  floating.add(wakes);
  const WS = new THREE.Vector3();
  const wake = (i, x, z, yaw, len, speed) => {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const on = speed > 0.3;
    // (a Kelvin wake opens at about 19° each side: as wide as 0.7 of its length)
    const L = len * 1.2 + speed * 9;
    WS.set(on ? L * 0.7 : 0, 1, on ? L : 0);
    M4.compose(P.set(x - (fx * len) / 2, WATER_Y + 0.08, z - (fz * len) / 2), Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw), WS);
    wakes.setMatrixAt(i, M4);
  };

  // ── the ship at anchor, the coast's fixed pieces ──
  const ship = new THREE.Mesh(shipGeometry(), mat);
  ship.name = 'ship';
  ship.position.set(SHIP.x, WATER_Y, SHIP.z);
  ship.rotation.y = SHIP.yaw;
  ship.receiveShadow = true;
  floating.add(ship);
  const coast = new THREE.Mesh(coastGeometry(plan, small), mat);
  coast.name = 'coast';
  coast.receiveShadow = true;
  group.add(coast);

  // ── the beach, one BatchedMesh: umbrellas, towels, each person a swimsuit and a skin ──
  const B = plan.beach;
  const person = personGeometries();
  const umb = umbrellaGeometry();
  const towel = part(box(0.95, 0.03, 1.85), PAINT);
  const bg = [umb, towel, person.suit, person.skin];
  const lifeguards = B.towers.map((t) => ({ x: t.x, z: t.z + 0.9, yaw: 0, pose: 'guard', colour: 0, skin: (t.x * 0.013) % 1 }));
  const folk = [...B.people, ...plan.pier.anglers, ...lifeguards];
  // (and those walking the wet sand and the pier, and the water-skier: placed each frame)
  const walkers = strollers(world.seed, small ? 28 : 44);
  const beach = new THREE.BatchedMesh(B.umbrellas.length + B.towels.length + (folk.length + walkers.length + 1) * 2, bg.reduce((a, g) => a + g.attributes.position.count, 0), 0, mat);
  beach.name = 'beach';
  beach.perObjectFrustumCulled = true;
  beach.frustumCulled = false; // (the skier is out in the bay, the walkers move: as the boats')
  const [gU, gT, gS, gK] = bg.map((g) => beach.addGeometry(g));
  for (const g of bg) g.dispose();
  for (const u of B.umbrellas) {
    const id = beach.addInstance(gU);
    beach.setColorAt(id, C.set(SHADES[Math.floor(u.colour * SHADES.length)]));
    E.set(u.tilt, u.yaw, u.tilt * 0.5);
    beach.setMatrixAt(id, M4.compose(P.set(u.x, groundAt(u.x, u.z) - 0.2, u.z), Q.setFromEuler(E), S1));
  }
  for (const t of B.towels) {
    const id = beach.addInstance(gT);
    beach.setColorAt(id, C.set(TOWELS[Math.floor(t.colour * TOWELS.length)]));
    beach.setMatrixAt(id, M4.compose(P.set(t.x, groundAt(t.x, t.z) + 0.02, t.z), Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.yaw), S1));
  }
  // where a person is: lying on a towel, sitting up on one, standing, swimming (bobbing), fishing off the pier, up a tower
  const swimmers = [];
  const pose = (p, t = 0) => {
    const g = p.pose === 'guard' ? 2.7 : p.pose === 'stand' && plan.pier.anglers.includes(p) ? plan.pier.deck : groundAt(p.x, p.z);
    // (turned flat, the figure lies along its own −z from its feet: put back by half its height)
    if (p.pose === 'lie') E.set(-Math.PI / 2, p.yaw, 0), P.set(p.x + Math.sin(p.yaw) * 0.9, g + 0.16, p.z + Math.cos(p.yaw) * 0.9);
    else if (p.pose === 'sit') E.set(-1.1, p.yaw, 0), P.set(p.x + Math.sin(p.yaw) * 0.6, g + 0.1, p.z + Math.cos(p.yaw) * 0.6);
    else if (p.pose === 'swim') E.set(0, p.yaw + Math.sin(t * 0.4 + p.x) * 0.3, 0), P.set(p.x, WATER_Y - 1.1 + Math.sin(t * 1.3 + p.z) * 0.12, p.z);
    else E.set(0, p.yaw, 0), P.set(p.x, g, p.z);
    return M4.compose(P, Q.setFromEuler(E), S1);
  };
  for (const p of folk) {
    const a = beach.addInstance(gS);
    const b = beach.addInstance(gK);
    beach.setColorAt(a, C.set(p.pose === 'guard' ? 0xd93a2a : SUITS[Math.floor(p.colour * SUITS.length)]));
    beach.setColorAt(b, C.set(SKINS[Math.floor(p.skin * SKINS.length) % SKINS.length]));
    pose(p);
    beach.setMatrixAt(a, M4);
    beach.setMatrixAt(b, M4);
    if (p.pose === 'swim') swimmers.push([p, a, b]);
  }
  const figure = (colour, skin) => {
    const a = beach.addInstance(gS);
    const b = beach.addInstance(gK);
    beach.setColorAt(a, C.set(SUITS[Math.floor(colour * SUITS.length)]));
    beach.setColorAt(b, C.set(SKINS[Math.floor(skin * SKINS.length) % SKINS.length]));
    return [a, b];
  };
  const walking = walkers.map((w) => [w, ...figure(w.colour, w.skin)]);
  const skier = figure(0.15, 0.4);
  const both = ([a, b]) => {
    beach.setMatrixAt(a, M4);
    beach.setMatrixAt(b, M4);
  };
  group.add(beach);

  // ── the swimming area's buoys, bobbing ──
  const line = buoys();
  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  owned.push(buoyMat);
  const buoyMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 16, 12), buoyMat, line.length);
  buoyMesh.name = 'buoys';
  line.forEach((_, i) => buoyMesh.setColorAt(i, C.set(i % 2 ? 0xf2c018 : 0xf06a1c)));
  buoyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  floating.add(buoyMesh);

  // ── along the river: the rails and copings, the posts and the promenades' trees near the camera ──
  const side = riverside(world.seed);
  const reach = NEAR[tier] ?? NEAR.medium;
  const rails = new THREE.Mesh(railGeometry(side), mat);
  rails.name = 'river-rails';
  rails.receiveShadow = true;
  group.add(rails);
  const posts = new THREE.InstancedMesh(postGeometry(), mat, Math.ceil(reach.posts / 1.4) * 2 + 8);
  posts.name = 'river-posts';
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
  const leaf = grain(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), 'leaf', { repeat: 2, tier });
  owned.push(bark, leaf);
  const T = side.trees;
  const cap = Math.min(T.length, Math.ceil(reach.trees / 6) * 2 + 8);
  const trunks = new THREE.InstancedMesh(cyl(0.16, 0.24, 1, 5).translate(0, 0.5, 0), bark, cap);
  const crowns = new THREE.InstancedMesh(lumpy(1, { detail: tier === 'high' || tier === 'ultra' ? 2 : 1, seed: 11, amount: 0.18 }), leaf, cap);
  trunks.name = crowns.name = 'river-trees';
  const greens = [0x3f6b34, 0x4c7a3a, 0x5a8640, 0x37612f];
  for (const m of [posts, trunks, crowns]) {
    m.frustumCulled = false;
    m.count = 0;
    m.receiveShadow = true;
    group.add(m);
  }
  const seen = { x: Infinity, z: Infinity };
  // the posts and trees within reach of (x, z), refilled when the camera has moved 40 m
  function stream(x, z) {
    if (Math.hypot(x - seen.x, z - seen.z) < 40) return;
    seen.x = x;
    seen.z = z;
    let n = 0;
    for (const [px, pz] of side.posts) {
      if (n >= posts.instanceMatrix.count || Math.abs(pz - z) > reach.posts || Math.hypot(px - x, pz - z) > reach.posts) continue;
      posts.setMatrixAt(n++, M4.makeTranslation(px, side.top, pz));
    }
    posts.count = n;
    posts.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const t of T) {
      if (n >= cap || Math.abs(t.z - z) > reach.trees || Math.hypot(t.x - x, t.z - z) > reach.trees) continue;
      trunks.setMatrixAt(n, M4.makeScale(t.s * 0.22, t.s * 0.55, t.s * 0.22).setPosition(t.x, 0, t.z));
      crowns.setMatrixAt(n, M4.makeScale(t.s * 0.5, t.s * 0.56, t.s * 0.5).setPosition(t.x, t.s * 0.84, t.z));
      crowns.setColorAt(n++, C.set(greens[Math.floor(t.tone * greens.length)]));
    }
    trunks.count = crowns.count = n;
    trunks.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  }

  // ── the lights at night: the boats' and the pier's, small bright points ──
  const pierLamps = [];
  for (const s of [-1, 1]) for (let z = plan.pier.z0 + 20; z < plan.pier.z1; z += 40) pierLamps.push([plan.pier.x + s * (plan.pier.w / 2 - 0.4), plan.pier.deck + 4.1, z]);
  const nLights = pierLamps.length + river.length + SAILS.length + 4 + plan.marina.moored.length + 3;
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  owned.push(lightMat);
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 12, 8), lightMat, nLights);
  lights.name = 'water-lights';
  lights.frustumCulled = false;
  lights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lights.visible = false;
  group.add(lights);
  let li = 0;
  const light = (x, y, z, colour, size = 1) => {
    if (li >= nLights) return;
    lights.setMatrixAt(li, M4.makeScale(size, size, size).setPosition(x, y, z));
    lights.setColorAt(li++, C.set(colour));
  };
  const LAMP = 0xffd9a0;

  const ferryXZ = [...FERRY.stage];
  let t = 0;
  let tFerry = 0;
  let water = WATER_Y;
  let lastDim = null;
  return {
    group,
    plan,
    // where the ferry is ([x, z], the map's way): the gulls that follow it (./skyLife.js)
    ferry: ferryXZ,
    update(dt, { night = 0, dim = null, hold = false, camera = null } = {}) {
      const step = hold ? 0 : dt;
      t += step;
      const d = dim ?? { id: 'home', water: WATER_Y, mirror: false };
      // (the mirror city's groups are drawn reflected in x: the camera seen the map's way)
      if (camera) stream(d.mirror ? -camera.position.x : camera.position.x, camera.position.z);
      // (the mirror city's solids were copied as they were when it opened: the ferry waits there)
      if (!d.mirror) tFerry += step;
      if (d.id !== lastDim) {
        lastDim = d.id;
        water = d.water ?? WATER_Y;
        floating.position.y = water - WATER_Y;
        const nobody = d.id === 'burnt' || d.id === 'drowned';
        beach.visible = !nobody;
        for (const b of coastSolids) if (b.float) [b.y0, b.y1] = [b.base[0] + water - WATER_Y, b.base[1] + water - WATER_Y];
        // (the burnt city: nobody out on the water but the ferry at its stage; the drowned: boats in the streets)
        for (const id of [...riverIds, ...sailIds]) boats.setVisibleAt(id, d.id !== 'burnt');
        for (const id of streetIds) boats.setVisibleAt(id, d.id === 'drowned');
      }
      // the boats where the rules have them, their wakes behind
      let w = 0;
      const moving = d.id !== 'burnt';
      river.forEach((b, i) => {
        const at = riverBoatAt(b, t);
        place(riverIds[i], b.kind, at.x, at.z, at.yaw);
        wake(w++, at.x, at.z, at.yaw, LEN[b.kind], moving ? at.speed : 0);
      });
      SAILS.forEach((_, i) => {
        const at = sailAt(i, t);
        place(sailIds[i], 'yacht', at.x, at.z, at.yaw, { heel: at.heel });
        wake(w++, at.x, at.z, at.yaw, LEN.yacht, moving ? at.speed : 0);
      });
      const f = d.id === 'burnt' ? ferryAt(0) : ferryAt(tFerry);
      ferryXZ[0] = f.x;
      ferryXZ[1] = f.z;
      place(ferryId, 'ferry', f.x, f.z, f.yaw);
      wake(w++, f.x, f.z, f.yaw, FERRY.len, f.speed);
      if (!d.mirror) moveSolid(world, ferrySolid, ferryBox(d.id === 'burnt' ? 0 : tFerry, water));
      streetFleet.forEach((b, i) => {
        const at = streetBoatAt(b, t);
        place(streetIds[i], 'motor', at.x, at.z, at.yaw);
        wake(w++, at.x, at.z, at.yaw, LEN.motor, d.id === 'drowned' ? at.speed : 0);
      });
      // the speedboat, its skier on the rope behind (on the beach's draw, with everyone else)
      const sp = speedboatAt(t);
      place(speedId, 'speed', sp.x, sp.z, sp.yaw, { heel: -0.06 });
      boats.setVisibleAt(speedId, moving);
      wake(w++, sp.x, sp.z, sp.yaw, LEN.speed, moving ? sp.speed : 0);
      const sk = skierAt(t);
      E.set(-0.25, sk.yaw, Math.sin(t * 0.7) * 0.25);
      M4.compose(P.set(sk.x, water - 0.05, sk.z), Q.setFromEuler(E), S1);
      both(skier);
      wake(w++, sk.x, sk.z, sk.yaw, LEN.ski, moving ? sk.speed * 0.6 : 0);
      wakes.count = w;
      wakes.instanceMatrix.needsUpdate = true;
      wakes.visible = moving;
      // the people walking, a little bob in their step
      for (const [p, a, b] of walking) {
        const at = strollerAt(p, t);
        E.set(0, at.yaw, 0);
        M4.compose(P.set(at.x, at.y + Math.abs(Math.sin(t * p.speed * 3.4 + p.id)) * 0.06, at.z), Q.setFromEuler(E), S1);
        both([a, b]);
      }
      // the buoys ride the swell
      line.forEach(([x, z], i) => buoyMesh.setMatrixAt(i, M4.makeTranslation(x, WATER_Y + 0.1 + Math.sin(t * 1.1 + x * 0.05) * 0.12, z)));
      buoyMesh.instanceMatrix.needsUpdate = true;
      // the swimmers bob
      for (const [p, a, b] of swimmers) {
        pose(p, t);
        beach.setMatrixAt(a, M4);
        beach.setMatrixAt(b, M4);
      }
      // the lights, once it is dark enough to see them
      lights.visible = night > 0.15;
      if (lights.visible) {
        li = 0;
        const up = water - WATER_Y;
        for (const [x, y, z] of pierLamps) light(x, y, z, LAMP, 1.1);
        if (d.id !== 'burnt') {
          for (const b of river) {
            const at = riverBoatAt(b, t);
            light(at.x - Math.sin(at.yaw) * LEN[b.kind] * 0.45, WATER_Y + 1 + up, at.z - Math.cos(at.yaw) * LEN[b.kind] * 0.45, 0xffffff, 0.5);
          }
          SAILS.forEach((_, i) => {
            const at = sailAt(i, t);
            light(at.x + Math.sin(at.yaw) * 0.9, WATER_Y + 13 + up, at.z + Math.cos(at.yaw) * 0.9, 0xffffff, 0.6);
          });
        }
        const fx = Math.sin(f.yaw);
        const fz = Math.cos(f.yaw);
        light(f.x + fx * 6, WATER_Y + 9 + up, f.z + fz * 6, 0xffffff, 0.8);
        light(f.x - fz * 5.6, WATER_Y + 3 + up, f.z + fx * 5.6, 0x30ff60, 0.7);
        light(f.x + fz * 5.6, WATER_Y + 3 + up, f.z - fx * 5.6, 0xff3030, 0.7);
        light(f.x, WATER_Y + 5 + up, f.z, LAMP, 2.2);
        for (const m of plan.marina.moored) if (m.kind === 'yacht') light(m.x, WATER_Y + 12.5 + up, m.z, 0xffffff, 0.45);
        light(SHIP.x - Math.sin(SHIP.yaw) * (SHIP.len / 2 - 19), WATER_Y + SHIP.deck + 20 + up, SHIP.z - Math.cos(SHIP.yaw) * (SHIP.len / 2 - 19), LAMP, 2);
        light(SHIP.x + Math.sin(SHIP.yaw) * (SHIP.len / 2 - 8), WATER_Y + SHIP.deck + 14 + up, SHIP.z + Math.cos(SHIP.yaw) * (SHIP.len / 2 - 8), 0xffffff, 1);
        const B0 = plan.marina.breakwater[0];
        if (Math.sin(t * 1.6) > 0) light(B0.x0 + 3, 11.4, (B0.z0 + B0.z1) / 2, 0xff5040, 1.4);
        lights.count = li;
        lights.instanceMatrix.needsUpdate = true;
        if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
        lightMat.color.copy(hot(0xffffff, 1 + night * 3));
      }
    },
    dispose() {
      group.removeFromParent();
      for (const m of [boats, beach]) m.dispose();
      for (const m of [wakes, posts, trunks, crowns, lights, buoyMesh]) {
        m.geometry.dispose();
        m.dispose();
      }
      for (const m of [ship, coast, rails]) m.geometry.dispose();
      for (const o of owned) o.dispose();
    },
  };
}
