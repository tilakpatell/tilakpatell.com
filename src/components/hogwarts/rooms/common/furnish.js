// The common rooms’ and the dormitories’ own furniture, beyond what all of
// them share (./shared.js): a school trunk, a pouffe, a window seat, a
// four-poster with its curtains hung on a rail and a quilt on it, a carved
// high-backed chair, a round-topped door, a stack of barrels, a pot of
// something growing. Built into a room’s kit as static pieces.
//
//   trunk(kit, { at, ry, open, colour }) → [x, y, z]: the trunk’s middle (a lid up when open)
//   pouffe(kit, { at, cloth, r })   tuffet(kit, { at, cloth, trim, ry, s }) (a buttoned drum, piped)   seat(kit, { at, ry, w, cloth }) (a window seat’s cushion on a stone ledge)
//   fourPoster(kit, { at, ry, hangings, quilt, len, w, carved }) → [x, z]: the foot’s middle
//   carvedChair(kit, { at, ry, cloth })
//   roundDoor(kit, { at, ry, r, wood }) a round door in a wall (its middle at `at`, facing out along ry)
//   pot(kit, { at, s, clay }) → [x, y, z]: the soil’s middle (for the plant’s leaves)
//   brickMaterial({ colour, mortar, course }), marbleMaterial({ colour, vein }) (below)

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, color, float, floor, fract, hash, mix, mx_fractal_noise_float, normalWorld, positionGeometry, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { frame } from '../parts/furniture';

const soft = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.005, h / 2 - 0.005, d / 2 - 0.005));

export function trunk(kit, { at, ry = 0, open = false, colour = '#4a2e1c' }) {
  const f = frame(kit, { at, ry });
  const hide = kit.paint(colour, { rough: 0.7, scan: 'adobe', metres: 0.5, strength: 0.3 });
  f.add(hide, soft(0.9, 0.42, 0.5, 0.03), { y: 0.21 });
  // brass corners, two leather straps round it, the lock on the front
  for (const x of [-0.44, 0.44]) for (const z of [-0.24, 0.24]) f.box('brass', x, 0, z, 0.05, 0.44, 0.05);
  for (const x of [-0.24, 0.24]) f.box('darkoak', x, 0, 0, 0.07, 0.43, 0.515);
  f.box('brass', 0, 0.3, 0.255, 0.1, 0.1, 0.02);
  if (open) {
    // (the lid up against its stay, the inside lined; a jumper folded in it, a book)
    f.add(hide, soft(0.9, 0.06, 0.5, 0.02), { y: 0.65, z: -0.47, rx: -1.75 });
    f.box(kit.paint('#8a7a5a', { rough: 0.95 }), 0, 0.42, 0, 0.84, 0.005, 0.44);
    f.add(kit.paint('#5a1a16', { rough: 0.95 }), soft(0.36, 0.08, 0.28, 0.03), { x: -0.18, y: 0.38 });
    f.box(kit.paint('#2a3a5a', { rough: 0.6 }), 0.2, 0.34, 0.02, 0.22, 0.06, 0.3, { ry: 0.3 });
  } else f.add(hide, soft(0.92, 0.08, 0.52, 0.03), { y: 0.42 });
  return [at[0], at[1] + 0.45, at[2]];
}

// a pouffe: a tuffet in the cloth, piped in a darker shade of it (it was a squashed ball)
export function pouffe(kit, { at, cloth = '#7a1c22', r = 0.3 }) {
  tuffet(kit, { at, cloth, trim: shade(cloth, 0.6), s: r / 0.29, ry: at[0] * 3.1 + at[2] });
}
const shade = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// a tuffet: a buttoned drum of cloth, its top domed and sat in, piped in another colour round its top and foot,
// on four short turned feet
export function tuffet(kit, { at, cloth, trim, ry = 0, s = 1 }) {
  const [x, y, z] = at;
  // (from its foot up, so its faces are outward)
  const body = lathe([[0.27, 0.07], [0.285, 0.1], [0.29, 0.2], [0.285, 0.32], [0.27, 0.36], [0.22, 0.385], [0.12, 0.395], [0.001, 0.4]], kit.tier === 'low' ? 12 : 20);
  kit.add(kit.cloth(cloth), body, { at: [x, y, z], ry, scale: s });
  // (on low the drum alone: fewer triangles than the stool and cushion it replaced)
  if (kit.tier === 'low') return;
  const pipe = kit.cloth(trim, { sheen: 0.5 });
  kit.add(pipe, new THREE.TorusGeometry(0.278, 0.014, 4, 24).rotateX(Math.PI / 2), { at: [x, y + 0.345 * s, z], scale: s });
  kit.add(pipe, new THREE.TorusGeometry(0.272, 0.014, 4, 24).rotateX(Math.PI / 2), { at: [x, y + 0.075 * s, z], scale: s });
  // (the buttons pulled into the top, and the cloth puckered round each)
  for (let b = 0; b < 5; b++) {
    const t = ry + (b / 5) * Math.PI * 2;
    const [bx, bz] = b === 4 ? [0, 0] : [Math.sin(t) * 0.14 * s, Math.cos(t) * 0.14 * s];
    kit.add(pipe, new THREE.SphereGeometry(0.016, 6, 4), { at: [x + bx, y + (b === 4 ? 0.396 : 0.389) * s, z + bz], scale: s });
  }
  for (let f = 0; f < 4; f++) {
    const t = ry + Math.PI / 4 + (f / 4) * Math.PI * 2;
    kit.add('darkoak', lathe([[0.001, 0], [0.025, 0.0], [0.032, 0.03], [0.022, 0.06], [0.03, 0.075], [0.001, 0.075]], 8), { at: [x + Math.sin(t) * 0.2 * s, y, z + Math.cos(t) * 0.2 * s], scale: s });
  }
}

export function seat(kit, { at, ry = 0, w = 1.2, cloth = '#7a1c22', d = 0.5 }) {
  const f = frame(kit, { at, ry });
  f.box('freestone', 0, 0, 0, w, 0.44, d);
  f.add(kit.cloth(cloth), soft(w - 0.06, 0.1, d - 0.04, 0.04), { y: 0.49 });
}

// a four-poster: turned posts, a panelled head, the curtains on a rail round the tester (drawn back at the
// foot, hanging full at the head), a valance, a quilt in the house’s colour turned down over the sheet
export function fourPoster(kit, { at, ry = 0, hangings = '#7a1c22', quilt = null, len = 2.1, w = 1.3, h = 2.3, carved = 'darkoak' }) {
  const f = frame(kit, { at, ry });
  const cloth = kit.cloth(hangings, { side: THREE.DoubleSide, sheen: 0.45 });
  f.box(carved, 0, 0.22, 0, w, 0.22, len);
  f.add(kit.cloth('#ebe4d4', { weave: 0.004, sheen: 0.15, nap: 0.1 }), soft(w - 0.08, 0.2, len - 0.1, 0.06), { y: 0.54, z: 0.02 });
  f.add(kit.cloth(quilt ?? hangings, { weave: 0.008, nap: 0.24 }), soft(w - 0.02, 0.06, len * 0.66, 0.03), { y: 0.66, z: len * 0.16 });
  f.add(kit.cloth('#f3eee2', { weave: 0.004, sheen: 0.15, nap: 0.1 }), soft(w - 0.36, 0.14, 0.38, 0.06), { y: 0.72, z: -len / 2 + 0.3 });
  // the posts, turned; the head panelled to the tester
  for (const x of [-w / 2, w / 2]) for (const z of [-len / 2, len / 2]) {
    f.cyl(carved, x, 0, z, 0.05, 0.05, h, { seg: 8 });
    f.add(carved, new THREE.SphereGeometry(0.07, 8, 6), { x, y: 0.75, z });
    f.add(carved, new THREE.SphereGeometry(0.06, 8, 6), { x, y: h + 0.04, z });
  }
  f.box(carved, 0, 0.44, -len / 2, w, 1.1, 0.06);
  f.box(carved, 0, 1.56, -len / 2, w, 0.08, 0.08);
  // the tester and its valance, the curtains
  f.box(carved, 0, h - 0.08, 0, w + 0.1, 0.08, len + 0.1);
  for (const [x, z, ww, dd] of [[0, -len / 2 - 0.03, w + 0.12, 0.03], [0, len / 2 + 0.03, w + 0.12, 0.03], [-w / 2 - 0.03, 0, 0.03, len + 0.12], [w / 2 + 0.03, 0, 0.03, len + 0.12]]) f.box(cloth, x, h - 0.38, z, ww, 0.3, dd);
  for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) {
    for (const [z, d] of [[len / 2 - 0.16, 0.28], [-len / 2 + 0.45, 0.8]]) {
      // (gathered: three folds side by side)
      for (let k = 0; k < 3; k++) f.cyl(cloth, x + (k - 1) * 0.02, 0.15, z + (k - 1) * d * 0.3, 0.035 + d * 0.06, 0.05 + d * 0.06, h - 0.5, { seg: 8 });
    }
  }
  return f.to(0, len / 2 + 0.4);
}

// a high-backed chair carved in dark oak, its seat in leather
export function carvedChair(kit, { at, ry = 0, cloth = '#1a1e1a', mat = 'darkoak' }) {
  const f = frame(kit, { at, ry });
  for (const x of [-0.24, 0.24]) {
    f.box(mat, x, 0, 0.22, 0.06, 0.48, 0.06);
    f.box(mat, x, 0, -0.22, 0.06, 1.45, 0.07);
    f.add(mat, new THREE.ConeGeometry(0.05, 0.16, 8), { x, y: 1.53, z: -0.22 });
  }
  f.add(kit.paint(cloth, { rough: 0.6, scan: 'adobe', metres: 0.4, strength: 0.3 }), soft(0.56, 0.08, 0.52, 0.03), { y: 0.48 });
  // the back: a frame and a carved panel in it, a crest rail over it
  f.box(mat, 0, 0.6, -0.22, 0.46, 0.06, 0.05);
  f.box(mat, 0, 1.32, -0.22, 0.5, 0.12, 0.06);
  f.box(mat, 0, 0.66, -0.235, 0.36, 0.64, 0.025);
  for (let i = 0; i < 3; i++) f.add(mat, new THREE.TorusGeometry(0.07, 0.014, 5, 12), { y: 0.82 + i * 0.16, z: -0.215 });
  f.box(mat, 0, 0.12, 0, 0.46, 0.04, 0.04);
}

export function roundDoor(kit, { at, ry = 0, r = 0.95, wood = 'oak', ring = 'brass' }) {
  const f = frame(kit, { at, ry });
  const planks = 6;
  for (let i = 0; i < planks; i++) {
    const x = -r + ((i + 0.5) * 2 * r) / planks;
    const tall = 2 * Math.sqrt(Math.max(0, r * r - x * x)) - 0.04;
    f.box(i % 2 ? wood : 'board', x, -tall / 2, 0, (2 * r) / planks - 0.015, tall, 0.08);
  }
  f.add('darkoak', new THREE.TorusGeometry(r + 0.04, 0.06, 6, 32), { z: 0.03 });
  f.add(ring, new THREE.SphereGeometry(0.07, 10, 8), { z: 0.08 });
  f.add('iron', new THREE.BoxGeometry(2 * r * 0.8, 0.05, 0.02), { y: r * 0.35, z: 0.05 });
  f.add('iron', new THREE.BoxGeometry(2 * r * 0.8, 0.05, 0.02), { y: -r * 0.35, z: 0.05 });
}

export function pot(kit, { at, s = 1, clay = '#a0582e' }) {
  const mat = kit.paint(clay, { rough: 0.9, scan: 'adobe', metres: 0.4, strength: 0.3 });
  kit.add(mat, new THREE.LatheGeometry([[0.09, 0], [0.12, 0.03], [0.15, 0.2], [0.17, 0.22], [0.165, 0.25]].map(([r, y]) => new THREE.Vector2(r * s, y * s)), 12), { at });
  kit.cyl(kit.paint('#3a2a1c', { rough: 1 }), at[0], at[1] + 0.2 * s, at[2], 0.145 * s, 0.145 * s, 0.03 * s, { seg: 12 });
  return [at[0], at[1] + 0.23 * s, at[2]];
}

// Two surfaces the scans don’t have, drawn in the shader from where they are in the world, so a face of any size
// has its courses at the right scale with no stretching and no seam:
//   brickMaterial({ colour, mortar, course }) → a material: brick in courses (each brick its own shade, the
//     mortar between, the joints staggered), on whichever face of a piece it’s seen (by the face’s normal)
//   marbleMaterial({ colour, vein }) → a material: polished white marble, grey veins wandering through it
// (dispose them with the room: they are not the kit’s)
export function brickMaterial({ colour = '#8a4a30', mortar = '#b8a88e', course = 0.075 } = {}) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  const p = positionWorld;
  const n = abs(normalWorld);
  // (the face’s own plane: x-facing faces read z and y, z-facing x and y, up-facing x and z)
  const u = n.x.greaterThan(n.z).select(p.z, p.x);
  const v = n.y.greaterThan(0.7).select(p.z, p.y);
  const row = floor(v.div(course));
  const along = u.div(course * 3).add(row.mod(2).mul(0.5));
  const cell = vec2(floor(along), row);
  const f = vec2(fract(along), fract(v.div(course)));
  const joint = smoothstep(0.0, 0.05, f.x).mul(smoothstep(1.0, 0.95, f.x)).mul(smoothstep(0.0, 0.12, f.y)).mul(smoothstep(1.0, 0.88, f.y));
  const shade = hash(cell.x.add(cell.y.mul(157))).mul(0.35).add(0.8);
  const grain = mx_fractal_noise_float(p.mul(9), 3).mul(0.12).add(1);
  m.colorNode = mix(color(mortar).mul(grain), color(colour).mul(shade).mul(grain), joint);
  m.roughnessNode = mix(float(1), float(0.86), joint);
  return m;
}

export function marbleMaterial({ colour = '#c9c2b6', vein = '#5e5852' } = {}) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.18, metalness: 0 });
  // (a vein is where a warped noise crosses zero: thin, wandering and forking, never a regular band)
  // (from where it is in the room's own frame, as the cloth and the limewash: parts/surfaces.js)
  const p = positionGeometry.mul(1.3);
  const warp = mx_fractal_noise_float(p.mul(0.7), 3);
  const field = mx_fractal_noise_float(p.add(vec3(warp.mul(0.9), warp.mul(0.4), warp.mul(0.7))), 4);
  const veins = smoothstep(0.035, 0.0, abs(field)).mul(0.8).add(smoothstep(0.12, 0.0, abs(field)).mul(0.2));
  // (a warm cloud through it and the veins clear: lighter and fainter, it read as a white block in the firelight)
  const cloud = mx_fractal_noise_float(p.mul(0.5), 3).mul(0.3).add(0.97);
  m.colorNode = mix(color(colour).mul(cloud), color(vein), veins.mul(0.85));
  m.roughnessNode = mix(float(0.24), float(0.4), veins);
  return m;
}
