// The Room of Requirement’s hall of hidden things (parts/needs.js’s `hide`):
// a hall the size of a church, heaped to the roof with everything ever
// hidden in the castle, lanes between the hills. Dressed as the rebuilt rooms
// are (the design’s §4.4: a room is not a box with a texture): clustered
// piers up the side walls under a hammerbeam roof, a pointed bay round every
// high window and tracery in it, a plinth and a string course; the light
// coming down from the windows in dusty shafts; and in the heaps things you
// know (wardrobes, trunks, chairs stacked on chairs, brooms, books, a mirror)
// among the thousands you don’t. The things are instanced, three draws; the
// rest is the room’s kit, a draw a material; the shafts one draw, the
// shadows under the hills another.
//
//   rng(seed) → () → 0 … 1
//   surface(top, k) → a hill’s height a share k of its radius out
//   heaps(hills, { seed, each }) → [{ at, ry, rx, rz, s, kind, colour }] (pure: the test counts them)
//   hallOfHidden(kit, group, [cx, cz], { tier }) → { hills, cupboard, cabinet, card, dispose() } (the lights and the walk are needs.js’s)

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { float, mx_noise_float, positionWorld, smoothstep, time, uv, vec3 } from 'three/tsl';
import { instanced } from '../kit';
import { chair } from './furniture';
import { createWindows } from './glass';
import { createShades } from './light';
import { hammerbeam } from './roof';
import { PROFILES, archMould, course, shaft } from './stone';
import { bookpile, dressBox, windowDress } from '../common/dress';

export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const JUNK = ['#6a4a2a', '#4a3a2a', '#8a6a4a', '#3a3530', '#7a2a22', '#2a3a4a', '#9a8a6a', '#b8a070', '#5a5a52', '#2a2a26', '#c8b890', '#6a2a3a'];

// a hill’s height at a share of its radius out: rounded at the top, spreading at the foot
export const surface = (top, k) => top * (1 - k) ** 1.4;

// hills of things: from each hill’s middle out, lower as they spread, every
// thing its own size and turn (pure: the test counts them)
export function heaps(hills, { seed = 3, each = 420 } = {}) {
  const rnd = rng(seed);
  const out = [];
  for (const [hx, hz, R, top] of hills)
    for (let i = 0; i < each; i++) {
      // (on the hill’s slope, a little sunk into it: a heap is things resting on things)
      const r = R * Math.sqrt(rnd());
      const t = rnd() * Math.PI * 2;
      const s = 0.18 + rnd() * rnd() * 0.9;
      const lift = surface(top, r / R) - s * (0.15 + rnd() * 0.35);
      out.push({ at: [hx + Math.cos(t) * r, Math.max(0, lift), hz + Math.sin(t) * r], ry: rnd() * Math.PI * 2, rx: (rnd() - 0.5) * 0.9, rz: (rnd() - 0.5) * 0.9, s, kind: rnd() < 0.68 ? 'box' : rnd() < 0.8 ? 'cyl' : 'ball', colour: JUNK[Math.floor(rnd() * JUNK.length)] });
    }
  return out;
}

// the light down from the high windows: a long soft band from each, brightest
// at the glass and gone before the floor, dust turning slowly in it (one draw,
// added over whatever is behind it, never written to depth)
function shaftMaterial() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  m.userData.noHouse = true;
  const p = uv();
  const across = smoothstep(0, 0.35, p.x).mul(smoothstep(1, 0.65, p.x));
  const along = smoothstep(0, 0.25, p.y).mul(p.y.mul(0.8).add(0.2));
  const dust = mx_noise_float(vec3(positionWorld.x.mul(0.9), positionWorld.y.mul(0.9).sub(time.mul(0.05)), positionWorld.z.mul(0.9))).mul(0.35).add(0.75);
  m.colorNode = vec3(1.0, 0.86, 0.62).mul(across).mul(along).mul(dust).mul(float(0.075));
  return m;
}

// each shaft two bands crossed along its slant (so it reads from down the hall and from across it)
function shaftGeometry(shafts) {
  const pos = [];
  const uvs = [];
  const idx = [];
  const quad = (a, b, c, d) => {
    const n = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    // (u across the band, v from the floor end, 0, to the window, 1)
    uvs.push(0, 1, 1, 1, 1, 0, 0, 0);
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  };
  for (const { top, foot, w } of shafts) {
    const [tx, ty, tz] = top;
    const [fx, fy, fz] = foot;
    // across in z (the band seen down the hall) and across in its slant’s plane (seen from the side)
    quad([tx, ty, tz - w / 2], [tx, ty, tz + w / 2], [fx, fy, fz + w * 0.8], [fx, fy, fz - w * 0.8]);
    const dx = fx - tx;
    const dy = fy - ty;
    const l = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [(-dy / l) * w * 0.5, (dx / l) * w * 0.5];
    quad([tx - nx, ty - ny, tz], [tx + nx, ty + ny, tz], [fx + nx * 1.6, fy + ny * 1.6, fz], [fx - nx * 1.6, fy - ny * 1.6, fz]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// the things you know among the heaps: a wardrobe leaning, a trunk, chairs stacked on chairs, a broom, a mirror
function wardrobe(kit, x, z, ry, lean) {
  kit.box('darkoak', x, 0, z, 1.3, 2.3, 0.65, { ry, rz: lean });
  // (its doors’ meeting and their mouldings, its cornice proud of the top)
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const front = (d) => [x + s * d, z + c * d];
  const [fx, fz] = front(0.34);
  kit.box('oak', fx, 0.15, fz, 0.04, 2.0, 0.03, { ry, rz: lean });
  kit.box('brass', fx + c * 0.08, 1.1, fz - s * 0.08, 0.03, 0.12, 0.03, { ry, rz: lean });
  kit.box('oak', x, 2.3 * Math.cos(lean), z, 1.45, 0.12, 0.75, { ry, rz: lean });
}

function trunk(kit, x, y, z, ry, tilt, leather) {
  kit.box(kit.paint(leather, { rough: 0.8 }), x, y, z, 0.95, 0.5, 0.55, { ry, rx: tilt });
  for (const d of [-0.3, 0.3]) kit.box('iron', x + Math.cos(ry) * d, y - 0.005, z - Math.sin(ry) * d, 0.05, 0.51, 0.56, { ry, rx: tilt });
  kit.box('brass', x + Math.sin(ry) * 0.28, y + 0.34, z + Math.cos(ry) * 0.28, 0.1, 0.1, 0.02, { ry, rx: tilt });
}

function broom(kit, x, z, ry, lean) {
  const [dx, dz] = [Math.sin(ry), Math.cos(ry)];
  const top = [x + dx * Math.sin(lean) * 1.6, 1.6 * Math.cos(lean), z + dz * Math.sin(lean) * 1.6];
  const g = new THREE.CylinderGeometry(0.018, 0.022, 1.6, 6);
  g.translate(0, 0.8, 0);
  kit.add('oak', g, { at: [x, 0.35, z], ry, rx: lean });
  kit.add(kit.paint('#8a7444', { rough: 1 }), new THREE.ConeGeometry(0.12, 0.45, 8, 1, true).translate(0, 0.2, 0), { at: [x, 0.02, z], ry, rx: lean });
  return top;
}

function mirror(kit, x, y, z, ry) {
  kit.box('gold', x, y, z, 0.9, 1.7, 0.08, { ry, rx: -0.18 });
  kit.box(kit.paint('#5a6670', { rough: 0.12, metal: 0.9 }), x + Math.sin(ry) * 0.045, y + 0.1, z + Math.cos(ry) * 0.045, 0.72, 1.5, 0.01, { ry, rx: -0.18 });
}

export function hallOfHidden(kit, group, [cx, cz], { tier }) {
  const W = 16;
  const L = 22;
  const H = 18;
  const SPRING = 12; // the roof’s wall plate: the side walls’ windows stand under it
  const low = tier === 'low';
  kit.box('stonedark', cx - W - 0.5, 0, cz, 1, H, L * 2 + 2);
  kit.box('stonedark', cx + W + 0.5, 0, cz, 1, H, L * 2 + 2);
  kit.box('stonedark', cx, 0, cz - L - 0.5, W * 2, H, 1);
  kit.box('stonedark', cx, 0, cz + L + 0.5, W * 2, H, 1);
  kit.box('flags', cx, -0.3, cz, W * 2, 0.3, L * 2);

  // the roof: hammerbeam trusses every bay, the boards over them pitched to the ridge, purlins between
  const truss = hammerbeam({ half: W, spring: SPRING, peak: H - 0.4, thick: 0.4, drop: 3.4, reach: 2.6 });
  // (a bay is 8 m: a pier and a truss at each of its ends, a window in its middle)
  const PIERS = [-20, -12, -4, 4, 12, 20];
  const BAYS = [-16, -8, 0, 8, 16];
  for (const z of PIERS) kit.add('roofoak', truss.clone(), { at: [cx, 0, cz + z] });
  truss.dispose();
  const pitch = Math.atan2(H - 0.4 - SPRING, W);
  const slope = Math.hypot(W, H - 0.4 - SPRING);
  for (const s of [-1, 1]) {
    // (the boards lie on the rafters’ backs, a quarter of a metre over their line)
    kit.box('roofoak', cx + (s * W) / 2, SPRING + (H - 0.4 - SPRING) / 2 + 0.25, cz, slope + 0.6, 0.2, L * 2 + 1, { rz: -s * pitch });
    for (const k of [0.3, 0.62]) kit.box('roofoak', cx + s * W * (1 - k), SPRING + (H - 0.4 - SPRING) * k + 0.05, cz, 0.3, 0.34, L * 2, { rz: -s * pitch });
  }

  // the side walls in bays: a clustered pier between each pair of windows, from a plinth to the wall plate,
  // a pointed bay round each window, the windows’ tracery and glass, a string course under them
  const lights = [];
  for (const z of BAYS) for (const s of [-1, 1]) lights.push({ z, s });
  for (const s of [-1, 1]) {
    const face = cx + s * W;
    const ry = -s * (Math.PI / 2);
    for (const z of PIERS) {
      kit.add('freestone', shaft(0.34, SPRING - 0.6, { base: 0.9, cap: 0.7, seg: low ? 8 : 12 }), { at: [face - s * 0.36, 0, cz + z] });
      // (a lesser shaft each side of it)
      if (!low) for (const dz of [-0.55, 0.55]) kit.add('freestone', shaft(0.14, SPRING - 0.6, { base: 0.8, cap: 0.5, seg: 8, square: false }), { at: [face - s * 0.2, 0, cz + z + dz] });
    }
    for (const z of BAYS) kit.add('freestone', archMould(7.0, SPRING - 1.2, PROFILES.roll, { point: 0.5, n: low ? 6 : 10 }), { at: [face, 0, cz + z], ry });
    kit.add('freestone', course(PROFILES.plinth, L * 2), { at: [face, 0, cz - s * L], ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
    kit.add('freestone', course(PROFILES.string, L * 2), { at: [face, 8.6, cz - s * L], ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  for (const { z, s } of lights) windowDress(kit, { at: [cx + s * W, 9, cz + z], w: 1.8, h: 5.4, ry: -s * (Math.PI / 2), wall: 'stonedark', lights: 2 });
  // (and the end walls’ own plinth; a cornice runs round the top of the walls under the roof)
  kit.add('freestone', course(PROFILES.plinth, W * 2), { at: [cx - W, 0, cz - L], ry: 0 });
  kit.add('freestone', course(PROFILES.plinth, W * 2), { at: [cx + W, 0, cz + L], ry: Math.PI });
  dressBox(kit, { W, L, H: SPRING + 0.4, walls: '', at: [cx, 0, cz] });
  // (and a great window high in the far gable, over the biggest hill)
  const GABLE = { at: [cx, 11.4, cz - L], w: 3.4, h: 5.6 };
  windowDress(kit, { at: GABLE.at, w: GABLE.w, h: GABLE.h, ry: 0, wall: 'stonedark', lights: 3 });
  const glass = createWindows([...lights.map(({ z, s }) => ({ at: [cx + s * (W - 0.02), 9, cz + z], w: 1.8, h: 5.4, ry: -s * (Math.PI / 2) })), { at: [cx, GABLE.at[1], cz - L + 0.02], w: GABLE.w, h: GABLE.h, ry: 0 }]);
  glass.set({ day: 0.85, dusk: 0.15 });
  group.add(glass.group);
  // the light coming down from them: from the west’s windows only (the sun’s side), across the lanes and onto the hills
  const shafts = lights.filter((l) => l.s < 0).map(({ z }) => ({ top: [cx - W + 0.2, 11.6, cz + z], foot: [cx - W + 13, 0.4, cz + z + 3], w: 1.7 }));
  const shaftGeo = shaftGeometry(shafts);
  const shaftMat = shaftMaterial();
  const beams = new THREE.Mesh(shaftGeo, shaftMat);
  beams.name = 'requirement:shafts';
  beams.renderOrder = 2;
  beams.frustumCulled = false;
  group.add(beams);

  // the hills of things, with lanes between them
  const hills = [
    [cx - 9, cz - 12, 6.5, 9],
    [cx + 9, cz - 10, 7, 11],
    [cx - 10, cz + 4, 6, 7],
    [cx + 10, cz + 6, 6.5, 8],
    [cx, cz - 20, 9, 14],
  ];
  const each = { low: 160, mid: 300, high: 460, ultra: 600 }[tier] ?? 400;
  // (the biggest hill, against the far wall, twice over: at one share like the rest it was a dark slope with things dotted on it)
  const junk = [...heaps(hills, { seed: 13, each }), ...heaps([hills[4]], { seed: 17, each })];
  // (each hill’s core under its things, so no gap shows the floor through it)
  for (const [x, z, R, top] of hills) {
    const prof = Array.from({ length: 9 }, (_, i) => new THREE.Vector2(R * (1 - i / 8) * 0.96 + 0.01, surface(top, 1 - i / 8) * 0.92));
    kit.add(kit.paint('#46392c', { rough: 1 }), new THREE.LatheGeometry(prof.reverse(), 16), { at: [x, 0, z] });
  }
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.4, 0.45, 1, 8), ball: new THREE.SphereGeometry(0.5, 12, 8) };
  const mat = new MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.05 });
  for (const kind of Object.keys(geos)) {
    const these = junk.filter((j) => j.kind === kind);
    const s = (j) => (kind === 'box' ? [j.s, j.s * (0.4 + (j.s * 7) % 0.8), j.s * 0.8] : [j.s * 0.6, j.s, j.s * 0.6]);
    group.add(instanced(geos[kind], mat, these.map((j) => ({ at: j.at, ry: j.ry, rx: j.rx, rz: j.rz, s: s(j) })), { colours: these.map((j) => j.colour) }));
  }
  // the things you know, at the hills’ feet and on their flanks (inside the hills’ colliders: the lanes stay clear)
  const rnd = rng(29);
  const LEATHER = ['#5a2a1a', '#2a3a2a', '#3a2a3a', '#6a4a2a', '#1e2a3a'];
  hills.forEach(([hx, hz, R, top], h) => {
    const at = (k, a) => [hx + Math.cos(a) * R * k, hz + Math.sin(a) * R * k];
    const a0 = rnd() * Math.PI * 2;
    // a wardrobe leaning into the hill, a trunk or two on its flank, a stack of chairs, a broom, books
    const [wx, wz] = at(0.84, a0);
    wardrobe(kit, wx, wz, -a0 + Math.PI / 2, (rnd() - 0.5) * 0.25);
    for (let i = 0; i < 2; i++) {
      const a = a0 + 0.9 + i * 0.7;
      const k = 0.55 + i * 0.2;
      const [tx, tz] = at(k, a);
      trunk(kit, tx, surface(top, k) * 0.9 - 0.15, tz, -a, (rnd() - 0.5) * 0.5, LEATHER[(h + i) % LEATHER.length]);
    }
    const [sx, sz] = at(0.86, a0 - 0.8);
    for (let i = 0; i < 3 + (h % 2); i++) chair(kit, { at: [sx + (rnd() - 0.5) * 0.06, i * 0.52, sz + (rnd() - 0.5) * 0.06], ry: -a0 + 0.8 + (rnd() - 0.5) * 0.5 });
    const [bx, bz] = at(0.88, a0 + 2.6);
    broom(kit, bx, bz, -a0 - 2.6 + Math.PI, 0.32);
    const [px, pz] = at(0.82, a0 - 1.7);
    bookpile(kit, { at: [px, 0, pz], n: 5 + (h % 3), ry: rnd() * 3, seed: 7 + h });
    if (h % 2 === 0) {
      const [mx, mz] = at(0.5, a0 + 0.3);
      mirror(kit, mx, surface(top, 0.5) * 0.85, mz, -a0 - 0.3 + Math.PI / 2 + Math.PI);
    }
  });
  // (the dark under each hill’s spreading foot, and under the cupboard and the cabinet)
  const cupboard = [cx + 3.2, cz - 2];
  const cabinet = [cx - 3.6, cz - 6];
  const shades = createShades([...hills.map(([x, z, R]) => ({ at: [x, 0, z], w: R * 2.5, d: R * 2.5, k: 0.9 })), { at: [cupboard[0], 0, cupboard[1]], w: 2.2, d: 1.5 }, { at: [cabinet[0], 0, cabinet[1]], w: 2.0, d: 1.7 }], { k: 0.6 });
  group.add(shades.mesh);

  // a cupboard by the lane, the old bust on it in a wig and a tarnished tiara
  kit.box('darkoak', cupboard[0], 0, cupboard[1], 1.4, 1.5, 0.7);
  kit.cyl(kit.paint('#cfc8b8', { rough: 0.6 }), cupboard[0], 1.5, cupboard[1], 0.2, 0.26, 0.3, { seg: 12 });
  kit.add(kit.paint('#cfc8b8', { rough: 0.6 }), new THREE.SphereGeometry(0.2, 12, 10), { at: [cupboard[0], 2.0, cupboard[1]], scale: [0.85, 1.05, 0.9] });
  kit.add(kit.paint('#d8d0c0', { rough: 1 }), new THREE.SphereGeometry(0.22, 10, 8), { at: [cupboard[0], 2.1, cupboard[1] - 0.03], scale: [1, 0.7, 1] });
  const tiara = new THREE.TorusGeometry(0.15, 0.014, 5, 18, Math.PI);
  kit.add(kit.paint('#a89a6a', { rough: 0.45, metal: 0.8 }), tiara, { at: [cupboard[0], 2.16, cupboard[1] + 0.05], rx: -0.4 });
  // faceted: the diadem’s cut stone
  kit.add(kit.paint('#7ab8d8', { rough: 0.2, metal: 0.3 }), new THREE.OctahedronGeometry(0.03, 0), { at: [cupboard[0], 2.33, cupboard[1] + 0.11] });
  // the tall black cabinet, its gilt worn
  kit.box(kit.paint('#121014', { rough: 0.5 }), cabinet[0], 0, cabinet[1], 1.3, 2.6, 0.9);
  kit.box(kit.paint('#8a7240', { rough: 0.4, metal: 0.8 }), cabinet[0], 2.6, cabinet[1], 1.4, 0.12, 1.0);
  kit.box(kit.paint('#8a7240', { rough: 0.4, metal: 0.8 }), cabinet[0], 1.2, cabinet[1] + 0.46, 0.05, 0.3, 0.02);
  // the card at the top of the biggest hill, a glint of gold
  const card = [cx + 9, 10.4, cz - 10];
  kit.box(kit.glow('#ffd36a', 2.4), card[0], card[1], card[2], 0.12, 0.17, 0.01, { ry: 0.6, rx: -0.3 });
  return {
    hills,
    cupboard,
    cabinet,
    card,
    dispose() {
      for (const g of Object.values(geos)) g.dispose();
      mat.dispose();
      glass.dispose();
      shaftGeo.dispose();
      shaftMat.dispose();
      shades.dispose();
    },
  };
}
