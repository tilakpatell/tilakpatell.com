// The Projects station’s own scene: what moves in the foundry and what is
// built in code there (home/projects.js places it, SET; home/projectsMoves.js
// says how it moves; homeDress.js finds this by its name and steps it).
// On the floor: the gantry crane on its rails, its trolley and hoist, the
// lamp under it with its cone and its pool on the floor going with it, a
// crate taken from the belt’s end to the stack; the conveyor, its belt
// running, prototypes of the handheld riding it; five robot arms, three at
// the belt and two welding the rover on the turntable, their arcs, sparks
// and the orange they throw on the floor; the catwalk and its caged ladder;
// the machining centre, the press and its ram, the air duct and the pipes
// overhead, the cold strips. In the range: the targets sliding on their rail,
// the bolts and the flash as a test lands. In the fabricator: the printer,
// its head going row by row and the print rising a layer at a time. In the
// arcade: the cabinets, the ring over the console and the neon.
//
// What stands still is merged, a mesh a room for what is lit and one for
// what glows (vertex colours, one material each); what moves is a mesh a
// rigid part, the arms’ links instanced. Lit by nothing of its own: the
// glows are unlit, past white for the bloom, the cones and pools additive.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prefersReducedMotion } from '../../../../lib/hooks';
import { creased, grain } from '../../../../lib/three/grain';
import { partsOf } from '../insideDress';
import { SET } from './projects';
import { ARM, BELT, armAt, beltAt, craneAt, pressAt, printAt, targetAt } from './projectsMoves';
import { createUse, dressUse, standOwn } from './projectsUse';

const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
const hex = (h) => new THREE.Color(h);
const COL = Object.freeze({
  yellow: hex('#d99a16'),
  steel: hex('#414a54'),
  dark: hex('#1b1f25'),
  light: hex('#a3adb6'),
  orange: hex('#d6521b'),
  red: hex('#b0261e'),
  wood: hex('#8a6a3f'),
  crate: hex('#6f7f8c'),
  print: hex('#e6e1d6'),
});
const LIT = Object.freeze({
  cyan: new THREE.Color(0.22, 1.45, 1.85),
  cold: new THREE.Color(1.45, 1.7, 1.95),
  weld: new THREE.Color(2.7, 1.3, 0.32),
  amber: new THREE.Color(2.1, 1.15, 0.2),
  magenta: new THREE.Color(1.9, 0.3, 1.5),
  green: new THREE.Color(0.45, 1.8, 0.55),
  red: new THREE.Color(2.2, 0.25, 0.2),
});
const dim = (c, k) => c.clone().multiplyScalar(k);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, h, seg = 16, top = r) => new THREE.CylinderGeometry(top, r, h, seg);
const HALF = Math.PI / 2;
const LAYERS = 64; // the print’s layers
const SPARKS = 12; // a welder’s sparks in the air at once

// geometries gathered with a colour each, then made one
function createBag() {
  const list = [];
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  return {
    add(geometry, colour, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], [sx = 1, sy = 1, sz = 1] = []) {
      const g = creased(geometry);
      g.applyMatrix4(m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz)));
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([colour.r, colour.g, colour.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      list.push(g);
      return this;
    },
    build() {
      if (!list.length) return null;
      const g = mergeGeometries(list, false);
      for (const x of list) x.dispose();
      list.length = 0;
      return g;
    },
  };
}

// a pool of light on a floor: a disc brightest in its middle, fading to nothing at its rim
function pool(r, colour, seg = 36) {
  const g = new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2).toNonIndexed();
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = Math.max(0, 1 - Math.hypot(g.attributes.position.getX(i), g.attributes.position.getZ(i)) / r) ** 1.6;
    c.set([colour.r * k, colour.g * k, colour.b * k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// a crate: a box with its bands
function crate(bag, x, y, z, s = 0.9, h = s, yaw = 0) {
  bag.add(box(s, h, s), COL.crate, [x, y + h / 2, z], [0, yaw, 0]);
  for (const k of [-0.3, 0.3]) bag.add(box(s + 0.04, 0.07, s + 0.04), COL.dark, [x, y + h / 2 + k * h, z], [0, yaw, 0]);
}

// the belt’s rubber, chevrons pointing the way it runs
function beltTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#17191c';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#2c3036';
  g.lineWidth = 5;
  for (let x = -16; x < 160; x += 32) {
    g.beginPath();
    g.moveTo(x, 6);
    g.lineTo(x + 16, 32);
    g.lineTo(x, 58);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; // (tiled along the belt, and scrolled)
  return t;
}

export function createScene({ tier = 'high', plan, things, inRoom, keep, load, doing }) {
  const low = tier === 'low';
  // (less motion asked for: the welders’ arcs burn steady, no flicker and no sparks)
  const calm = prefersReducedMotion();
  const rooms = Object.fromEntries(plan.rooms.map((r) => [r.id, { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2, h: r.h }]));
  const paint = keep(grain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.5 }), 'metal', { repeat: 4, strength: 0.22, tier }));
  const glow = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const beam = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  let gone = false;
  const mesh = (room, bag, material, name) => {
    const g = bag.build();
    if (!g) return null;
    const m = new THREE.Mesh(keep(g), material);
    m.name = `projects-${name}`;
    if (material === beam) m.renderOrder = 2;
    return inRoom(room, m);
  };
  const many = (room, geometry, material, count, name) => {
    const m = new THREE.InstancedMesh(keep(geometry), material, count);
    m.name = `projects-${name}`;
    m.frustumCulled = false;
    return inRoom(room, m);
  };
  // a loaded model’s parts, instanced `count` times in a room (its matrices set by who moves it)
  const modelIn = async (room, url, count, name) => {
    const gltf = await load(url).catch(() => null);
    if (!gltf || gone) return null;
    const got = partsOf(gltf.scene);
    if (!got) return null;
    return { size: got.size, meshes: got.parts.map((part) => many(room, part.geometry, keep(part.material), count, name)) };
  };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const put = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0) => m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, 0, 'YXZ')), s3.set(sx, sy, sz));
  const setAll = (model, i, matrix) => {
    for (const m of model.meshes) {
      m.setMatrixAt(i, matrix);
      m.instanceMatrix.needsUpdate = true;
    }
  };
  // the cold strips overhead: a housing and its tube, in rows under a room’s roof
  const strips = (P, G, b, drop, xs, zs, along = 6) => {
    for (const x of xs)
      for (const z of zs) {
        P.add(box(along + 0.3, 0.12, 0.42), COL.dark, [x, b.h - drop + 0.1, z]);
        G.add(box(along, 0.07, 0.26), LIT.cold, [x, b.h - drop, z]);
        for (const k of [-1, 1]) P.add(cyl(0.02, drop - 0.1, 12), COL.dark, [x + (k * along) / 2.4, b.h - (drop - 0.1) / 2, z]);
      }
  };
  const loads = [];

  // ══ the floor ══
  const H = rooms.hall;
  const c = SET.conveyor;
  const cr = SET.crane;
  const cw = SET.catwalk;
  const TOP = 1.4; // metres: the chute’s top and the stack’s, where a crate is taken and set down
  const P = createBag();
  const G = createBag();
  strips(P, G, H, 0.8, [-20, -12, -4, 4, 12, 20], [H.z0 + 6.5, H.z1 - 6.5]);
  // the crane’s rails, bracketed to the long walls, a stop at each end
  for (const [z, wall] of [[cr.z0, H.z0], [cr.z1, H.z1]]) {
    P.add(box(cr.x1 - cr.x0 + 3.4, 0.46, 0.3), COL.steel, [(cr.x0 + cr.x1) / 2, cr.y - 0.65, z]);
    P.add(box(cr.x1 - cr.x0 + 3.4, 0.07, 0.12), COL.light, [(cr.x0 + cr.x1) / 2, cr.y - 0.39, z]);
    for (let x = cr.x0 - 1; x <= cr.x1 + 1.01; x += 6.5) P.add(box(0.32, 0.5, Math.abs(z - wall) + 0.2), COL.dark, [x, cr.y - 1.05, (z + wall) / 2]);
    for (const x of [cr.x0 - 1.6, cr.x1 + 1.6]) P.add(box(0.2, 0.5, 0.4), COL.red, [x, cr.y - 0.2, z]);
  }
  // the conveyor: its legs, side rails and rollers, the hood it comes out of and the chute it ends in
  const len = c.x1 - c.x0;
  for (let x = c.x0 + 0.4; x < c.x1; x += 2.1) for (const k of [-1, 1]) P.add(box(0.12, c.y - 0.12, 0.12), COL.steel, [x, (c.y - 0.12) / 2, c.z + k * (c.w / 2 + 0.02)]);
  for (const k of [-1, 1]) {
    P.add(box(len, 0.2, 0.08), COL.yellow, [(c.x0 + c.x1) / 2, c.y - 0.02, c.z + k * (c.w / 2 + 0.07)]);
    P.add(box(len, 0.06, 0.1), COL.steel, [(c.x0 + c.x1) / 2, c.y - 0.5, c.z + k * (c.w / 2 + 0.02)]);
  }
  if (!low) for (let x = c.x0 + 0.2; x < c.x1; x += 0.6) P.add(cyl(0.07, c.w, 12), COL.light, [x, c.y - 0.085, c.z], [HALF, 0, 0]);
  P.add(box(1.3, 1.9, 2), COL.steel, [c.x0 - 0.65, 0.95, c.z]);
  P.add(box(1.4, 0.16, 2.1), COL.yellow, [c.x0 - 0.65, 1.98, c.z]);
  G.add(box(0.05, 0.07, 1.5), LIT.cyan, [c.x0 + 0.01, 1.62, c.z]);
  P.add(box(0.06, 0.62, 1.34), COL.dark, [c.x0 + 0.005, 1.25, c.z]);
  P.add(box(1.2, TOP, 1.9), COL.steel, [c.x1 + 0.6, TOP / 2, c.z]);
  P.add(box(1.26, 0.1, 1.96), COL.yellow, [c.x1 + 0.6, TOP - 0.05, c.z]);
  G.add(box(1.0, 0.05, 0.05), LIT.cyan, [c.x1 + 0.6, 0.9, c.z + 0.96]);
  // the arms’ posts, a ring lit in each, hazard paint on the floor round it
  for (const a of SET.arms) {
    P.add(cyl(0.56, 0.55, 20, 0.46), COL.dark, [a.x, 0.275, a.z]);
    G.add(new THREE.TorusGeometry(0.5, 0.025, 8, 28), LIT.cyan, [a.x, 0.42, a.z], [HALF, 0, 0]);
    P.add(new THREE.RingGeometry(0.85, 1.0, 40), COL.yellow, [a.x, 0.022, a.z], [-HALF, 0, 0]);
  }
  // the build cell: hazard paint round the turntable
  P.add(new THREE.RingGeometry(SET.cell.r + 0.2, SET.cell.r + 0.42, 56), COL.yellow, [SET.cell.x, 0.022, SET.cell.z], [-HALF, 0, 0]);
  // the stack: a pallet, two courses of crates with the middle of the top left for the crane’s
  const st = SET.stack;
  P.add(box(st.w, 0.16, st.d), COL.wood, [st.x, 0.08, st.z]);
  for (const [dx, dz] of [[-0.95, -0.95], [0, -0.95], [0.95, -0.95], [-0.95, 0], [0, 0], [0.95, 0], [-0.95, 0.95], [0, 0.95], [0.95, 0.95]]) {
    crate(P, st.x + dx, 0.16, st.z + dz, 0.9, 0.62, (dx + dz) * 0.04);
    if (dx || dz) continue;
    crate(P, st.x, 0.78, st.z, 0.9, 0.62, 0.05);
  }
  crate(P, st.x - 0.95, 0.78, st.z + 0.95, 0.9, 0.62, -0.1);
  crate(P, st.x + 0.95, 0.78, st.z - 0.95, 0.9, 0.62, 0.2);
  // the catwalk along the north wall: its deck, rails and brackets, the caged ladder up to it
  {
    const mx = (cw.x0 + cw.x1) / 2;
    const mz = (cw.z0 + cw.z1) / 2;
    const span = cw.x1 - cw.x0;
    const deep = cw.z1 - cw.z0;
    P.add(box(span, 0.08, deep), COL.dark, [mx, cw.y - 0.04, mz]);
    P.add(box(span, 0.16, 0.06), COL.yellow, [mx, cw.y + 0.06, cw.z1]);
    G.add(box(span, 0.035, 0.035), LIT.cyan, [mx, cw.y - 0.12, cw.z1 - 0.02]);
    for (const y of [0.55, 1.05]) P.add(cyl(0.03, span, 12), COL.light, [mx, cw.y + y, cw.z1], [0, 0, HALF]);
    for (let x = cw.x0; x <= cw.x1 + 0.01; x += 2) {
      P.add(cyl(0.03, 1.05, 12), COL.light, [x, cw.y + 0.525, cw.z1]);
      if (Math.round((x - cw.x0) / 2) % 2 === 0) P.add(box(0.1, 0.1, deep + 0.5), COL.steel, [x, cw.y - 0.13, mz - 0.2]);
    }
    const lz = cw.z1 + 0.14;
    for (const k of [-1, 1]) P.add(box(0.06, cw.y + 1.1, 0.06), COL.light, [cw.ladder + k * 0.26, (cw.y + 1.1) / 2, lz]);
    for (let y = 0.35; y < cw.y + 1; y += 0.32) P.add(cyl(0.02, 0.52, 12), COL.light, [cw.ladder, y, lz], [0, 0, HALF]);
    for (let y = 2.4; y < cw.y + 1; y += 0.9) P.add(new THREE.TorusGeometry(0.4, 0.025, 8, 24, Math.PI), COL.yellow, [cw.ladder, y, lz], [HALF, 0, 0]);
    for (const a of [0.5, HALF, Math.PI - 0.5]) P.add(box(0.04, cw.y - 1.3, 0.02), COL.yellow, [cw.ladder + Math.cos(a) * 0.4, (cw.y + 3.3) / 2, lz + Math.sin(a) * 0.4]);
  }
  // paint on the floor: the lane from the lobby to the screen, a hatched box before each wing’s door
  for (const k of [-1, 1]) P.add(box(0.1, 0.02, H.z1 - H.z0 - 1.6), COL.yellow, [k * 2.3, 0.021, (H.z0 + H.z1) / 2]);
  for (const d of plan.doors.filter((x) => x.id.startsWith('hall-') && x.id !== 'hall-screen')) {
    const across = d.axis === 'x';
    const inX = across ? 0 : d.x < 0 ? 1 : -1;
    const inZ = across ? 1 : 0;
    const mx = d.x + inX * 1.5;
    const mz = d.z + inZ * 1.5;
    const [w, dp] = across ? [d.w + 0.6, 2.4] : [2.4, d.w + 0.6];
    for (const k of [-1, 1]) {
      P.add(box(w, 0.02, 0.1), COL.yellow, [mx, 0.021, mz + (k * dp) / 2]);
      P.add(box(0.1, 0.02, dp), COL.yellow, [mx + (k * w) / 2, 0.021, mz]);
    }
    for (let i = -2; i <= 2; i++) P.add(box(0.1, 0.02, 2.2), COL.yellow, [mx + (across ? i * 0.8 : 0), 0.021, mz + (across ? 0 : i * 0.8)], [0, across ? 0.6 : 0.6 + HALF, 0]);
  }
  // the machining centre: its cabin, the window to its work lit from inside, its desk and its lamp
  {
    const m = SET.mill;
    P.add(box(m.w, m.h, m.d), COL.light, [m.x, m.h / 2, m.z]);
    P.add(box(m.w + 0.06, 0.3, m.d + 0.06), COL.dark, [m.x, 0.15, m.z]);
    P.add(box(m.w + 0.06, 0.16, m.d + 0.06), COL.steel, [m.x, m.h - 0.08, m.z]);
    P.add(box(1.7, 1.2, 0.06), COL.dark, [m.x - 0.5, 1.55, m.z + m.d / 2 + 0.01]);
    G.add(box(1.5, 1.0, 0.02), dim(LIT.cyan, 0.1), [m.x - 0.5, 1.55, m.z + m.d / 2 + 0.05]);
    for (const k of [-0.25, 0.25]) P.add(box(0.05, 1.0, 0.04), COL.dark, [m.x - 0.5 + k * 2, 1.55, m.z + m.d / 2 + 0.06]);
    G.add(box(1.5, 0.03, 0.03), LIT.cyan, [m.x - 0.5, 2.1, m.z + m.d / 2 + 0.06]);
    P.add(cyl(0.09, 0.5, 16), COL.steel, [m.x - 0.5, 1.75, m.z + m.d / 2 + 0.07]);
    P.add(box(0.6, 0.9, 0.12), COL.dark, [m.x + 1.2, 1.5, m.z + m.d / 2 + 0.07]);
    G.add(box(0.44, 0.3, 0.02), LIT.green, [m.x + 1.2, 1.7, m.z + m.d / 2 + 0.14]);
    P.add(cyl(0.03, 0.5, 12), COL.dark, [m.x + m.w / 2 - 0.3, m.h + 0.25, m.z]);
    G.add(cyl(0.07, 0.12, 16), LIT.green, [m.x + m.w / 2 - 0.3, m.h + 0.56, m.z]);
    G.add(cyl(0.07, 0.12, 16), dim(LIT.amber, 0.25), [m.x + m.w / 2 - 0.3, m.h + 0.7, m.z]);
    for (const k of [-1, 1]) P.add(cyl(0.12, 0.6, 16), COL.steel, [m.x + k * 0.9, m.h + 0.3, m.z - 0.5]);
  }
  // the press: its bed, its two columns and its crown (the ram between them moves)
  {
    const m = SET.press;
    P.add(box(m.w, 0.9, m.d), COL.steel, [m.x, 0.45, m.z]);
    P.add(box(m.w - 0.5, 0.12, m.d - 0.4), COL.light, [m.x, 0.96, m.z]);
    for (const k of [-1, 1]) {
      P.add(cyl(0.16, m.h - 0.9, 20), COL.light, [m.x + k * (m.w / 2 - 0.3), 0.9 + (m.h - 0.9) / 2, m.z]);
      P.add(box(0.5, 0.2, 0.5), COL.dark, [m.x + k * (m.w / 2 - 0.3), 1.0, m.z]);
    }
    P.add(box(m.w, 0.8, m.d), COL.yellow, [m.x, m.h - 0.4, m.z]);
    P.add(cyl(0.34, 0.5, 20), COL.dark, [m.x, m.h + 0.25, m.z]);
    G.add(cyl(0.08, 0.12, 16), LIT.amber, [m.x + m.w / 2 - 0.25, m.h + 0.06, m.z + m.d / 2 - 0.25]);
    P.add(new THREE.RingGeometry(1.75, 1.9, 4, 1, Math.PI / 4), COL.yellow, [m.x, 0.021, m.z], [-HALF, 0, 0]);
  }
  // a pallet of crates by the mill
  {
    const m = SET.pallet;
    P.add(box(m.w, 0.16, m.d), COL.wood, [m.x, 0.08, m.z]);
    for (const [dx, dz, y, yaw] of [[-0.5, -0.5, 0.16, 0.05], [0.5, -0.5, 0.16, -0.08], [-0.5, 0.5, 0.16, 0.1], [0.5, 0.5, 0.16, 0], [-0.3, -0.2, 0.86, 0.3], [0.45, 0.35, 0.86, -0.2]]) crate(P, m.x + dx, y, m.z + dz, 0.9, 0.7, yaw);
  }
  // overhead, clear of the crane’s run: the air duct along the south wall with its vents, the pipes along the north
  {
    const y = H.h - 1.35;
    const z = H.z1 - 2.3;
    P.add(cyl(0.5, H.x1 - H.x0 - 2, 24), COL.light, [0, y, z], [0, 0, HALF]);
    for (let x = H.x0 + 4; x < H.x1 - 3; x += 8) {
      P.add(cyl(0.54, 0.16, 24), COL.steel, [x, y, z], [0, 0, HALF]);
      P.add(box(0.9, 0.5, 0.9), COL.steel, [x + 4, y - 0.55, z]);
      P.add(box(0.06, 1.35 - 0.5, 0.06), COL.dark, [x, H.h - (1.35 - 0.5) / 2, z]);
    }
    [COL.red, COL.light, COL.yellow].forEach((colour, i) => P.add(cyl(0.09, H.x1 - H.x0 - 2, 12), colour, [0, cw.y + 2.2 + i * 0.3, H.z0 + 1.05], [0, 0, HALF]));
    for (let x = H.x0 + 3; x < H.x1 - 2; x += 6) P.add(box(0.08, 1.0, 0.3), COL.dark, [x, cw.y + 2.5, H.z0 + 1.0]);
  }
  // the things to do’s consoles and the belt’s panel (projectsUse.js), in the floor’s own meshes
  dressUse(P, G, things?.spots ?? [], { COL, LIT });
  mesh('hall', P, paint, 'floor');
  mesh('hall', G, glow, 'floor-glow');

  // what E does here, and the beacon on the chute while the belt is jammed
  const using = createUse({ doing, inRoom, keep, at: [c.x1 + 0.6, TOP + 0.2, c.z] });
  // the belt, running once it is mended (its own clock, held while it is jammed)
  let tb = 0;
  const rubber = keep(beltTexture());
  rubber.repeat.set(len / 1.3, 1);
  const beltMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(len, c.w).rotateX(-HALF)), keep(new THREE.MeshStandardMaterial({ map: rubber, roughness: 0.9, metalness: 0 })));
  beltMesh.position.set((c.x0 + c.x1) / 2, c.y, c.z);
  beltMesh.name = 'projects-belt';
  inRoom('hall', beltMesh);
  // its prototypes: the handheld, a fifth its size
  let protos = null;
  loads.push(modelIn('hall', `/models/universe/home/handheld${CUTS[tier] ?? ''}.glb`, BELT.count, 'prototypes').then((m) => (protos = m)));

  // the crane: the bridge on its rails (it goes along x), the trolley on the bridge (along z)
  const bridge = new THREE.Group();
  const trolley = new THREE.Group();
  {
    const span = cr.z1 - cr.z0 + 0.5;
    const mz = (cr.z0 + cr.z1) / 2;
    const B = createBag();
    const BG = createBag();
    for (const k of [-1, 1]) {
      B.add(box(0.42, 0.8, span), COL.yellow, [k * 0.62, cr.y, mz]);
      B.add(box(0.5, 0.08, span), COL.dark, [k * 0.62, cr.y - 0.44, mz]);
    }
    for (const z of [cr.z0, cr.z1]) {
      B.add(box(2.4, 0.5, 0.55), COL.dark, [0, cr.y - 0.15, z]);
      for (const k of [-1, 1]) B.add(cyl(0.2, 0.22, 16), COL.light, [k * 0.9, cr.y - 0.36, z], [HALF, 0, 0]);
      BG.add(cyl(0.09, 0.14, 12), LIT.amber, [0, cr.y + 0.2, z]);
    }
    bridge.add(new THREE.Mesh(keep(B.build()), paint));
    if (!low) bridge.add(new THREE.Mesh(keep(BG.build()), glow)); // (its amber end lamps, left out on low)
    const T = createBag();
    const TG = createBag();
    const TA = createBag();
    T.add(box(1.7, 0.4, 1.5), COL.dark, [0, cr.y + 0.6, 0]);
    T.add(box(1.0, 0.5, 0.9), COL.steel, [0, cr.y + 1.0, 0]);
    // (the hoist under it: its drum, its motor and the cheeks that hold them)
    T.add(cyl(0.3, 0.9, 20), COL.light, [0, cr.y - 0.62, 0], [0, 0, HALF]);
    T.add(cyl(0.22, 0.5, 16), COL.yellow, [0.72, cr.y - 0.62, 0], [0, 0, HALF]);
    for (const k of [-1, 1]) T.add(box(0.08, 0.9, 0.7), COL.dark, [k * 0.48, cr.y - 0.42, 0]);
    // its lamp, the cone it throws and the pool it makes on the floor
    T.add(cyl(0.34, 0.2, 20, 0.2), COL.dark, [0.55, cr.y - 0.5, 0.5]);
    TG.add(cyl(0.3, 0.04, 20), LIT.cold, [0.55, cr.y - 0.62, 0.5]);
    if (!low) {
      TA.add(new THREE.CylinderGeometry(0.3, 1.9, cr.y - 0.7, 24, 1, true), dim(LIT.cold, 0.014), [0.55, (cr.y - 0.6) / 2, 0.5]);
    }
    trolley.add(new THREE.Mesh(keep(T.build()), paint), new THREE.Mesh(keep(TG.build()), glow));
    const cone = TA.build();
    if (cone) {
      const lit = keep(mergeGeometries([cone, pool(3.2, dim(LIT.cold, 0.2)).translate(0.55, 0.045, 0.5)], false));
      cone.dispose();
      const m = new THREE.Mesh(lit, beam);
      m.renderOrder = 2;
      trolley.add(m);
    }
    bridge.add(trolley);
    bridge.traverse((o) => (o.frustumCulled = false));
    bridge.name = 'projects-crane';
    inRoom('hall', bridge);
  }
  // its cable (a metre long, scaled to its drop), the hook’s block, and the crate it carries
  const cable = new THREE.Mesh(keep(cyl(0.03, 1, 12).translate(0, -0.5, 0)), paint);
  cable.material = keep(new THREE.MeshStandardMaterial({ color: COL.dark, roughness: 0.6, metalness: 0.6 }));
  cable.frustumCulled = false;
  trolley.add(cable);
  const hook = new THREE.Group();
  {
    const K = createBag();
    K.add(box(0.36, 0.3, 0.22), COL.yellow, [0, 0.15, 0]);
    K.add(cyl(0.13, 0.1, 16), COL.dark, [0, 0.16, 0], [HALF, 0, 0]);
    K.add(new THREE.TorusGeometry(0.11, 0.03, 8, 20, Math.PI * 1.4), COL.dark, [0, -0.1, 0], [0, 0, -2.2]);
    for (const k of [-1, 1]) K.add(cyl(0.012, 0.42, 12), COL.dark, [k * 0.22, -0.32, 0], [0, 0, k * 0.55]);
    const block = new THREE.Mesh(keep(K.build()), paint);
    const L = createBag();
    crate(L, 0, -1.4, 0);
    const carried = new THREE.Mesh(keep(L.build()), paint);
    hook.add(block, carried);
    hook.userData.carried = carried;
    hook.traverse((o) => (o.frustumCulled = false));
    trolley.add(hook);
  }
  // (a crate waiting on the chute, and the one set down on the stack)
  // (on low neither: the crane’s own is enough, two draws fewer on the busiest floor)
  const waiting = low ? null : (() => {
    const W = createBag();
    crate(W, c.x1 + 0.6 + (cr.pick[0] - (c.x1 + 0.6)), TOP, cr.pick[1]);
    return mesh('hall', W, paint, 'crate-waiting');
  })();
  const setDown = low ? null : (() => {
    const W = createBag();
    crate(W, cr.drop[0], TOP, cr.drop[1]);
    return mesh('hall', W, paint, 'crate-down');
  })();
  // the arms: a link a kind, instanced over the five (the turret on its post, the upper link, the forearm,
  // the tool)
  const arms = (() => {
    const n = SET.arms.length;
    const turret = createBag();
    turret.add(cyl(0.4, 0.3, 20), COL.orange, [0, 0.15, 0]);
    for (const k of [-1, 1]) turret.add(box(0.1, 0.55, 0.5), COL.orange, [k * 0.3, 0.45, 0]);
    turret.add(cyl(0.2, 0.74, 16), COL.dark, [0, ARM.shoulder - 0.55, 0], [0, 0, HALF]);
    const upper = createBag();
    upper.add(box(0.3, ARM.l1, 0.34), COL.orange, [0, ARM.l1 / 2, 0]);
    upper.add(cyl(0.25, 0.5, 16), COL.orange, [0, 0, 0], [0, 0, HALF]);
    upper.add(cyl(0.21, 0.46, 16), COL.dark, [0, ARM.l1, 0], [0, 0, HALF]);
    upper.add(cyl(0.05, ARM.l1 * 0.7, 12), COL.light, [0, ARM.l1 * 0.5, 0.22]);
    const fore = createBag();
    fore.add(box(0.22, ARM.l2 - 0.2, 0.24), COL.orange, [0, ARM.l2 / 2, 0]);
    fore.add(cyl(0.18, 0.34, 16), COL.orange, [0, 0, 0], [0, 0, HALF]);
    fore.add(cyl(0.12, 0.3, 16), COL.dark, [0, ARM.l2, 0], [0, 0, HALF]);
    fore.add(box(0.08, 0.5, 0.3), COL.dark, [0, ARM.l2 * 0.35, 0]);
    const tool = createBag();
    tool.add(cyl(0.1, 0.12, 16), COL.dark, [0, -0.06, 0]);
    tool.add(cyl(0.035, ARM.tool - 0.1, 12, 0.06), COL.light, [0, -0.1 - (ARM.tool - 0.1) / 2, 0]);
    return { turret: many('hall', turret.build(), paint, n, 'arm-turret'), upper: many('hall', upper.build(), paint, n, 'arm-upper'), fore: many('hall', fore.build(), paint, n, 'arm-fore'), tool: many('hall', tool.build(), paint, n, 'arm-tool') };
  })();
  // the welders’ arcs: a bead at the tip, its sparks, the orange on the floor under it
  const welders = SET.arms.map((a, i) => (a.job === 'weld' ? i : -1)).filter((i) => i >= 0);
  const bead = many('hall', new THREE.SphereGeometry(0.11, 16, 12), glow, welders.length, 'weld-bead');
  // faceted: a spark is a splinter of light, a few pixels long
  // (on low, no sparks: the bead burns alone, a draw less on the busiest floor)
  const sparks = low ? null : many('hall', new THREE.BoxGeometry(0.025, 0.025, 0.14), glow, welders.length * SPARKS, 'weld-sparks');
  const washes = low ? null : many('hall', pool(2.6, dim(LIT.weld, 0.16), 28), beam, welders.length, 'weld-wash');
  if (washes) washes.renderOrder = 2;
  for (const m of [bead, sparks].filter(Boolean)) {
    const n = m.geometry.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([LIT.weld.r, LIT.weld.g, LIT.weld.b], i * 3);
    m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  // the turntable, and the rover being built on it
  const table = new THREE.Group();
  {
    const T = createBag();
    T.add(cyl(SET.cell.r - 0.1, 0.3, 40), COL.dark, [0, 0.15, 0]);
    T.add(cyl(SET.cell.r - 0.3, 0.05, 40), COL.steel, [0, 0.32, 0]);
    for (let i = 0; i < 8; i++) T.add(box(0.1, 0.02, SET.cell.r * 1.5), COL.light, [0, 0.35, 0], [0, (i * Math.PI) / 8, 0]);
    // (on low, the rover being built is the table’s own: a chassis, its wheels and a dome, no draw of its own)
    if (low) {
      T.add(box(1.7, 0.42, 1.1), COL.light, [0, 0.78, 0]);
      T.add(new THREE.SphereGeometry(0.5, 16, 12, 0, Math.PI * 2, 0, HALF), COL.steel, [-0.2, 0.99, 0]);
      for (const [wx, wz] of [[-0.6, -0.62], [0.6, -0.62], [-0.6, 0.62], [0.6, 0.62]]) T.add(cyl(0.27, 0.2, 16), COL.dark, [wx, 0.63, wz], [HALF, 0, 0]);
    }
    table.add(new THREE.Mesh(keep(T.build()), paint));
    table.position.set(SET.cell.x, 0, SET.cell.z);
    table.name = 'projects-turntable';
    inRoom('hall', table);
  }
  // (the rover on high and mid: the space kit’s, by its URL)
  if (!low) loads.push(
    load('/kit/space/rover.glb')
      .catch(() => null)
      .then((gltf) => {
        if (!gltf || gone) return;
        gltf.scene.updateMatrixWorld(true);
        const node = gltf.scene.getObjectByName('Rover_Round') ?? gltf.scene.getObjectByName('Rover_1');
        const got = node && partsOf(node);
        if (!got) return;
        const k = Math.min(3 / Math.max(got.size[0], got.size[2]), 2.1 / got.size[1]);
        for (const part of got.parts) {
          const m = new THREE.Mesh(keep(part.geometry), keep(part.material));
          m.scale.setScalar(k);
          m.position.y = 0.36;
          table.add(m);
        }
      }),
  );

  // the press’s ram
  const ram = new THREE.Group();
  {
    const m = SET.press;
    const B = createBag();
    B.add(cyl(0.26, 1.5, 20), COL.light, [0, 0.75, 0]);
    B.add(box(m.w - 0.9, 0.3, m.d - 0.5), COL.dark, [0, -0.15, 0]);
    ram.add(new THREE.Mesh(keep(B.build()), paint));
    ram.position.set(m.x, m.h - 1.3, m.z);
    ram.children[0].frustumCulled = false;
    ram.name = 'projects-press-ram';
    inRoom('hall', ram);
  }

  // ══ the test range ══
  const R = rooms.range;
  const rg = SET.range;
  let targets = null;
  const hangers = many('range', cyl(0.025, 1, 12).translate(0, 0.5, 0), paint, rg.lanes.length, 'target-hangers');
  {
    const n = hangers.geometry.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([COL.light.r, COL.light.g, COL.light.b], i * 3);
    hangers.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const flashes = many('range', new THREE.TorusGeometry(0.78, 0.035, 8, 40), glow, rg.lanes.length, 'target-flash');
  const bolts = many('range', new THREE.BoxGeometry(0.05, 0.05, 1.1), glow, rg.lanes.length, 'bolts');
  for (const [m, colour] of [[flashes, LIT.green], [bolts, LIT.cyan]]) {
    const n = m.geometry.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([colour.r, colour.g, colour.b], i * 3);
    m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const TARGET_Y = 1.95;
  const RAIL_Y = 3.2;
  {
    const RP = createBag();
    const RG = createBag();
    const mx = (R.x0 + R.x1) / 2;
    strips(RP, RG, R, 0.7, [mx - 4, mx + 4], [R.z0 + 6, R.z1 - 5], 5);
    // the rail the targets hang from, the backstop behind them, its grid lit
    RP.add(box(R.x1 - R.x0 - 2, 0.22, 0.22), COL.steel, [mx, RAIL_Y, rg.rail]);
    for (const x of [R.x0 + 1.2, R.x1 - 1.2]) RP.add(box(0.2, RAIL_Y, 0.2), COL.steel, [x, RAIL_Y / 2, rg.rail]);
    RP.add(box(R.x1 - R.x0 - 2.6, 3.3, 0.25), COL.dark, [mx, 1.65, rg.rail - 0.55]);
    for (let y = 0.5; y < 3.3; y += 0.7) RG.add(box(R.x1 - R.x0 - 2.8, 0.025, 0.02), dim(LIT.cyan, 0.55), [mx, y, rg.rail - 0.41]);
    for (let x = R.x0 + 2; x < R.x1 - 1.9; x += 2) RG.add(box(0.025, 3.1, 0.02), dim(LIT.cyan, 0.4), [x, 1.6, rg.rail - 0.41]);
    // the lanes painted on the floor, a probe on each barrier looking down its own
    for (const x of rg.lanes) {
      for (const k of [-1, 1]) RP.add(box(0.08, 0.02, rg.line - 0.8 - rg.rail), COL.yellow, [x + k * 1.9, 0.02, (rg.line - 0.8 + rg.rail) / 2]);
      RP.add(cyl(0.16, 0.12, 16), COL.dark, [x, 1.35, rg.line]);
      RP.add(cyl(0.05, 0.3, 12), COL.light, [x, 1.5, rg.line]);
      RP.add(box(0.26, 0.2, 0.5), COL.steel, [x, 1.72, rg.line - 0.05]);
      RG.add(cyl(0.06, 0.03, 16), LIT.cyan, [x, 1.72, rg.line - 0.31], [HALF, 0, 0]);
    }
    mesh('range', RP, paint, 'range');
    mesh('range', RG, glow, 'range-glow');
  }
  loads.push(modelIn('range', `/models/universe/home/projects/dartboard${CUTS[tier] ?? ''}.glb`, rg.lanes.length, 'targets').then((m) => (targets = m)));

  // ══ the fabricator ══
  const F = rooms.fab;
  const f = SET.fab;
  const BED = 0.95; // the bed’s top
  const PRINT_H = 2.5; // the print’s height when whole
  const GANTRY_Y = f.h - 0.55;
  // the print’s shape, its radius by its height (a small rocket on its stand)
  const profile = (u) => (u < 0.06 ? 0.62 : u < 0.12 ? 0.62 - ((u - 0.06) / 0.06) * 0.24 : u < 0.68 ? 0.38 + Math.sin(((u - 0.12) / 0.56) * Math.PI) * 0.07 : Math.max(0.03, 0.38 * Math.cos(((u - 0.68) / 0.32) * HALF) ** 0.8));
  {
    const FP = createBag();
    const FG = createBag();
    strips(FP, FG, F, 0.7, [(F.x0 + F.x1) / 2], [F.z0 + 3, F.z1 - 3], 7);
    for (const kx of [-1, 1])
      for (const kz of [-1, 1]) {
        FP.add(box(0.22, f.h, 0.22), COL.steel, [f.x + (kx * (f.w - 0.22)) / 2, f.h / 2, f.z + (kz * (f.d - 0.22)) / 2]);
        FP.add(box(0.5, 0.08, 0.5), COL.dark, [f.x + (kx * (f.w - 0.22)) / 2, 0.04, f.z + (kz * (f.d - 0.22)) / 2]);
      }
    for (const k of [-1, 1]) {
      FP.add(box(f.w, 0.22, 0.22), COL.steel, [f.x, f.h - 0.11, f.z + (k * (f.d - 0.22)) / 2]);
      FP.add(box(0.22, 0.22, f.d), COL.steel, [f.x + (k * (f.w - 0.22)) / 2, f.h - 0.11, f.z]);
      // (the rails the gantry runs on)
      FP.add(box(0.12, 0.12, f.d - 0.4), COL.light, [f.x + k * (f.w / 2 - 0.3), GANTRY_Y - 0.15, f.z]);
    }
    FP.add(box(f.w - 0.9, BED - 0.1, f.d - 0.9), COL.dark, [f.x, (BED - 0.1) / 2, f.z]);
    FP.add(box(f.w - 1.1, 0.1, f.d - 1.1), COL.light, [f.x, BED - 0.05, f.z]);
    for (const k of [-1, 1]) {
      FG.add(box(f.w - 0.9, 0.04, 0.03), LIT.cyan, [f.x, BED - 0.16, f.z + k * (f.d / 2 - 0.44)]);
      FG.add(box(0.03, 0.04, f.d - 0.9), LIT.cyan, [f.x + k * (f.w / 2 - 0.44), BED - 0.16, f.z]);
    }
    // its reels of filament, on the frame’s east side
    [COL.orange, COL.print, COL.yellow].forEach((colour, i) => {
      FP.add(cyl(0.36, 0.14, 24), colour, [f.x + f.w / 2 + 0.12, 1.4 + i * 0.95, f.z - 0.9 + i * 0.9], [0, 0, HALF]);
      FP.add(cyl(0.1, 0.2, 16), COL.dark, [f.x + f.w / 2 + 0.12, 1.4 + i * 0.95, f.z - 0.9 + i * 0.9], [0, 0, HALF]);
    });
    // what it has made, crated by the door
    crate(FP, F.x0 + 2.2, 0, F.z1 - 2.2, 0.9, 0.8, 0.2);
    crate(FP, F.x0 + 3.3, 0, F.z1 - 2.0, 0.9, 0.8, -0.1);
    crate(FP, F.x0 + 2.7, 0.8, F.z1 - 2.1, 0.8, 0.7, 0.5);
    mesh('fab', FP, paint, 'printer');
    mesh('fab', FG, glow, 'printer-glow');
  }
  const gantry = new THREE.Group();
  const head = new THREE.Group();
  const nozzle = new THREE.Mesh(keep(cyl(0.035, 1, 12).translate(0, -0.5, 0)), cable.material);
  const tip = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 16, 12)), keep(new THREE.MeshBasicMaterial({ color: LIT.weld, toneMapped: false })));
  {
    const GB = createBag();
    GB.add(box(f.w - 0.5, 0.2, 0.26), COL.yellow, [0, 0, 0]);
    gantry.add(new THREE.Mesh(keep(GB.build()), paint));
    const HB = createBag();
    HB.add(box(0.5, 0.46, 0.5), COL.dark, [0, -0.2, 0]);
    HB.add(cyl(0.12, 0.2, 16, 0.2), COL.steel, [0, -0.52, 0]);
    head.add(new THREE.Mesh(keep(HB.build()), paint), nozzle, tip);
    nozzle.position.y = -0.6;
    gantry.add(head);
    gantry.position.set(f.x, GANTRY_Y, f.z);
    gantry.traverse((o) => (o.frustumCulled = false));
    gantry.name = 'projects-gantry';
    inRoom('fab', gantry);
  }
  const print = many('fab', cyl(1, 1, 28).translate(0, 0.5, 0), keep(grain(new THREE.MeshStandardMaterial({ color: COL.print, roughness: 0.75, metalness: 0.05 }), 'plaster', { repeat: 2, strength: 0.5, tier })), LAYERS, 'print');
  for (let i = 0; i < LAYERS; i++) {
    const r = profile((i + 0.5) / LAYERS);
    print.setMatrixAt(i, put(f.x, BED + (i * PRINT_H) / LAYERS, f.z, 0, r, PRINT_H / LAYERS, r));
  }
  print.count = 0;
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1, 0.03, 8, 40).rotateX(HALF)), tip.material);
  ring.name = 'projects-print-ring';
  ring.frustumCulled = false;
  inRoom('fab', ring);

  // ══ the arcade ══
  const AR = rooms.arcade;
  {
    const AP = createBag();
    const AG = createBag();
    const mx = (AR.x0 + AR.x1) / 2;
    const mz = (AR.z0 + AR.z1) / 2;
    // the console’s dais, a ring of light over it and its glow on the floor
    AP.add(cyl(2.0, 0.12, 40), COL.dark, [mx, 0.06, mz]);
    AG.add(new THREE.TorusGeometry(2.0, 0.03, 8, 56), LIT.green, [mx, 0.13, mz], [HALF, 0, 0]);
    AG.add(new THREE.TorusGeometry(1.9, 0.05, 10, 56), LIT.green, [mx, AR.h - 1.1, mz], [HALF, 0, 0]);
    for (let i = 0; i < 4; i++) AP.add(cyl(0.015, 1.1, 12), COL.dark, [mx + Math.cos(i * HALF + 0.8) * 1.9, AR.h - 0.55, mz + Math.sin(i * HALF + 0.8) * 1.9]);
    for (const [r, colour] of [[2.6, LIT.magenta], [2.75, LIT.cyan]]) AG.add(new THREE.TorusGeometry(r, 0.03, 8, 40, Math.PI), colour, [mx + 1.25, 0.12, mz], [0, HALF, 0]);
    // neon along the long walls, over the cabinets
    AG.add(box(AR.x1 - AR.x0 - 3, 0.06, 0.06), LIT.magenta, [mx, AR.h - 1.5, AR.z0 + 1.0]);
    AG.add(box(AR.x1 - AR.x0 - 3, 0.06, 0.06), LIT.cyan, [mx, AR.h - 1.9, AR.z0 + 1.0]);
    AG.add(box(AR.x1 - AR.x0 - 3, 0.06, 0.06), LIT.magenta, [mx, AR.h - 1.5, AR.z1 - 1.0]);
    AG.add(box(AR.x1 - AR.x0 - 3, 0.06, 0.06), LIT.cyan, [mx, AR.h - 1.9, AR.z1 - 1.0]);
    mesh('arcade', AP, paint, 'arcade');
    mesh('arcade', AG, glow, 'arcade-glow');
    if (!low) {
      const wash = new THREE.Mesh(keep(pool(4.4, dim(LIT.green, 0.2), 40).translate(mx, 0.14, mz)), beam);
      wash.name = 'projects-arcade-wash';
      wash.renderOrder = 2;
      inRoom('arcade', wash);
    }
  }
  // the cabinet that plays is the station’s own (projectsUse.js), the keepsake by it; the rest two makes in turn
  const own = standOwn({ cut: CUTS[tier] ?? '', modelIn, setAll, put, cabinet: SET.arcade.cabinets[0], bed: [f.x + f.w / 2 - 0.75, BED, f.z + f.d / 2 - 0.75] });
  loads.push(...own.loads);
  const cabs = SET.arcade.cabinets.slice(1);
  for (const [k, url] of ['/models/c137/arcade.glb', '/models/c137/roy-cabinet.glb'].entries()) {
    const mine = cabs.filter((_, i) => i % 2 === k);
    loads.push(
      modelIn('arcade', url, mine.length, 'cabinets').then((m) => {
        if (!m) return;
        const scale = 2.05 / m.size[1];
        mine.forEach(([x, z, yaw], i) => setAll(m, i, put(x, 0, z, yaw, scale)));
      }),
    );
  }

  // ══ stepped with who walks ══
  let t = 0;
  const tipAt = new THREE.Vector3();
  const arcs = []; // where each welder’s arc is and how strong, for its light (lit())
  const craneLens = [0, 0, 0]; // where the crane’s lamp is, for its light
  function stepArms() {
    let w = 0;
    SET.arms.forEach((a, i) => {
      const p = armAt(t, i, a.job);
      const yaw = a.yaw + p.turn;
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      // the shoulder, the elbow and the wrist, out along the way it faces (yaw 0 is north, −z)
      const r1 = ARM.l1 * Math.sin(p.lift);
      const y1 = ARM.shoulder + ARM.l1 * Math.cos(p.lift);
      const r2 = r1 + ARM.l2 * Math.sin(p.lift + p.bend);
      const y2 = y1 + ARM.l2 * Math.cos(p.lift + p.bend);
      arms.turret.setMatrixAt(i, put(a.x, 0.55, a.z, yaw));
      arms.upper.setMatrixAt(i, put(a.x, ARM.shoulder, a.z, yaw, 1, 1, 1, -p.lift));
      arms.fore.setMatrixAt(i, put(a.x - sy * r1, y1, a.z - cy * r1, yaw, 1, 1, 1, -(p.lift + p.bend)));
      arms.tool.setMatrixAt(i, put(a.x - sy * r2, y2, a.z - cy * r2, yaw));
      if (a.job !== 'weld') return;
      tipAt.set(a.x - sy * r2, y2 - ARM.tool, a.z - cy * r2);
      const on = calm && p.spark > 0 ? 0.6 : p.spark;
      arcs[w] = { at: [tipAt.x, tipAt.y, tipAt.z], k: Math.min(1, on) }; // (its light, projects.js’s row)
      bead.setMatrixAt(w, put(tipAt.x, tipAt.y, tipAt.z, 0, on > 0 ? 0.5 + on : 0));
      washes?.setMatrixAt(w, put(tipAt.x, 0.37, tipAt.z, 0, on > 0 ? 0.6 + on * 0.5 : 0));
      for (let k = 0; k < SPARKS; k++) {
        // each spark thrown out and falling, born again a few times a second
        const age = (t * 2.6 + k * 0.618 + i) % 1;
        const dir = k * 2.399 + i;
        const out = 0.9 + ((k * 7) % 5) * 0.22;
        const sx = tipAt.x + Math.cos(dir) * out * age;
        const sz = tipAt.z + Math.sin(dir) * out * age;
        const sY = tipAt.y + 0.9 * age - 2.6 * age * age;
        sparks?.setMatrixAt(w * SPARKS + k, put(sx, Math.max(0.36, sY), sz, -dir + HALF, on > 0.15 && !calm ? 1 - age * 0.6 : 0));
      }
      w += 1;
    });
    for (const m of [arms.turret, arms.upper, arms.fore, arms.tool, bead, sparks, washes]) if (m) m.instanceMatrix.needsUpdate = true;
  }
  function stepCrane() {
    const p = craneAt(t);
    bridge.position.x = p.x;
    trolley.position.z = p.z;
    craneLens.splice(0, 3, p.x + 0.55, cr.y - 0.7, p.z + 0.5);
    // the hook: up under the hoist, or down so the crate it holds stands on the chute or the stack
    const up = cr.y - 2.3;
    const down = TOP + 1.4;
    const y = up + (down - up) * p.drop;
    hook.position.y = y;
    cable.position.y = cr.y - 0.9;
    cable.scale.y = Math.max(0.05, cr.y - 0.9 - y - 0.28);
    hook.userData.carried.visible = p.loaded;
    const home = Math.hypot(p.x - cr.drop[0], p.z - cr.drop[1]) < 0.02;
    if (waiting) waiting.visible = !p.loaded && !home;
    if (setDown) setDown.visible = !p.loaded;
  }
  function stepHall(dt) {
    stepCrane();
    stepArms();
    if (!using.jammed()) tb += dt;
    rubber.offset.x = -((tb * BELT.speed) / 1.3) % 1;
    if (protos) {
      const k = 0.5 / protos.size[1];
      for (let i = 0; i < BELT.count; i++) {
        const x = beltAt(tb, i);
        // (out of the hood and into the chute: it grows from nothing at one end and goes to nothing at the other)
        const edge = Math.min(1, (x - c.x0) / 0.5, (c.x1 - x) / 0.5);
        setAll(protos, i, put(x, c.y + 0.01, c.z, HALF + i * 0.4, k * Math.max(0, edge)));
      }
    }
    table.rotation.y += dt * 0.14;
    // (the ram: from under the crown down onto the bed’s plate)
    ram.position.y = SET.press.h - 1.1 - pressAt(t) * (SET.press.h - 1.1 - 1.36);
  }
  function stepRange() {
    rg.lanes.forEach((lane, i) => {
      const p = targetAt(t, i);
      if (targets) setAll(targets, i, put(p.x, TARGET_Y - targets.size[1] / 2, rg.rail + 0.3, 0, 1 + p.hit * 0.06));
      hangers.setMatrixAt(i, put(p.x, TARGET_Y + 0.68, rg.rail + 0.3, 0, 1, RAIL_Y - TARGET_Y - 0.78, 1));
      flashes.setMatrixAt(i, put(p.x, TARGET_Y, rg.rail + 0.42, 0, p.hit > 0 ? 0.4 + (1 - p.hit) * 0.75 : 0));
      const z = rg.line - 0.4 + (rg.rail + 0.5 - (rg.line - 0.4)) * Math.max(0, p.bolt);
      bolts.setMatrixAt(i, put(lane + (p.x - lane) * Math.max(0, p.bolt), 1.72 + (TARGET_Y - 1.72) * Math.max(0, p.bolt), z, 0, p.bolt < 0 ? 0 : 1));
    });
    for (const m of [hangers, flashes, bolts]) m.instanceMatrix.needsUpdate = true;
  }
  function stepFab() {
    const p = printAt(t - using.printFrom());
    own.show(Boolean(doing?.seen('use', 'print')) && (using.printFrom() === 0 || p.done >= 1));
    const top = BED + PRINT_H * p.done;
    gantry.position.z = f.z + p.z;
    head.position.x = p.x;
    const reach = GANTRY_Y - 0.6 - top - 0.05;
    nozzle.scale.y = Math.max(0.05, reach);
    tip.position.y = -0.6 - reach;
    tip.visible = p.done < 1;
    print.count = Math.min(LAYERS, Math.ceil(p.done * LAYERS));
    const r = profile(Math.min(0.999, p.done));
    ring.position.set(f.x, top, f.z);
    ring.scale.set(r, 1, r);
    ring.visible = p.done > 0 && p.done < 1;
  }
  // (drawn once before anything is shown, so the first frame has everything where it is)
  stepHall(0);
  using.step(0);
  stepRange();
  stepFab();

  return {
    ready: Promise.all(loads).then(() => undefined),
    update(dt) {
      t += dt;
      using.step(t);
      // (each room’s own, only while it is drawn)
      if (bridge.visible) stepHall(dt);
      if (hangers.visible) stepRange();
      if (gantry.visible) stepFab();
    },
    use: (spot) => using.use(spot),
    offers: (spot) => using.offers(spot),
    // what its lamps read (projects.js’s rows): the crane’s lamp where it is, each welder’s arc
    lit: () => ({ t, crane: craneLens, arcs }),
    dispose() {
      gone = true;
    },
  };
}
