// Walt and Jesse's RV with its home-made wings, built here: the universe
// map's ship (public/models/universe/rv-wings.glb) and the one wing the
// cockpit swings out of the RV's side (public/models/cockpit/rv-wing.glb).
// The geometry is three's builders (scripts/rv/kit.mjs), the two atlases
// are painted as layers at 8,192 and their normal maps taken from the height
// (scripts/rv/paint.mjs), occlusion is ray traced into them, and where things
// are is scripts/rv/plan.mjs's. About eight minutes.
// Nothing is fetched: the output is committed.
//
//   node scripts/build-rv.mjs [--out <dir>]     (the default is public/models)
//
// It prints where the jets and the wingtips' lights are on each file as it
// is written (raw, as the code that flies them reads them:
// cockpit/vehicles/rvNodesWings.js's FLYER and WING_RAW, universe/shipModelsCore.js's POD),
// and then the lighter cut is `node scripts/lighter-cuts.mjs --only models/universe/rv-wings --force`.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mkdir } from 'node:fs/promises';
import { dirname, join as joinPath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { at, bakeTexels, byFace, join, lathe, loft, mapped, mirrorZ, pipe, prep, rod, swatch, webp, writeGlb } from './rv/kit.mjs';
import { A, BODY_PX, SWATCH, WA, WING_PX, WSWATCH, paintBody, paintWing } from './rv/paint.mjs';
import { ARCH, AXLE_Y, BODY, DOOR, TYRE, WHEELS, WINDOWS, WING } from './rv/plan.mjs';

const ROOT = joinPath(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : joinPath(ROOT, 'public', 'models');
const SPAN_RAW = 1.9016; // the files' size, as the first models came: the wingspan

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sw = (name) => swatch(SWATCH[name], BODY_PX);
const ws = (name) => swatch(WSWATCH[name], WING_PX);
const rbox = (w, h, d, r = 0.02, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
const body = [];
const put = (list, g, uv) => list.push(prep(g, uv));

// ── the shell: a loft of rounded sections from the nose to the tail ──
const HW = BODY.halfW;
function topAt(x) {
  const [sx, sy] = BODY.screenTop;
  if (x <= sx) return BODY.noseTop + ((x + BODY.half) / (sx + BODY.half)) * (sy - BODY.noseTop);
  const bx = sx + 0.3; // the brow, a quarter turn up to the roof
  if (x < bx) {
    const t = (x - sx) / (bx - sx);
    return sy + (BODY.y1 - sy) * Math.sin((t * Math.PI) / 2) ** 0.8;
  }
  if (x > BODY.half - 0.12) return BODY.y1 - 0.07 * ((x - (BODY.half - 0.12)) / 0.12) ** 2;
  return BODY.y1;
}
function bottomAt(x) {
  let y = BODY.y0;
  for (const xw of WHEELS) if (Math.abs(x - xw) < ARCH) y = Math.max(y, AXLE_Y + Math.sqrt(ARCH * ARCH - (x - xw) ** 2));
  if (x > 3.4) y = Math.max(y, BODY.y0 + 0.16 * ((x - 3.4) / 1.4)); // the tail's sweep up
  return y;
}
function section(x, inset = 0) {
  const y0 = bottomAt(x) + inset;
  const y1 = topAt(x) - inset;
  const hw = HW - inset;
  const rt = Math.min(0.15, (y1 - y0) / 2 - 0.01);
  const rb = Math.min(0.045, (y1 - y0) / 2 - 0.01);
  const ring = [];
  const arc = (cz, cy, r, a0) => {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * (Math.PI / 2);
      ring.push(V(x, cy + Math.sin(a) * r, cz + Math.cos(a) * r));
    }
  };
  arc(hw - rt, y1 - rt, rt, 0); // +z top
  arc(-hw + rt, y1 - rt, rt, Math.PI / 2);
  arc(-hw + rb, y0 + rb, rb, Math.PI);
  arc(hw - rb, y0 + rb, rb, (3 * Math.PI) / 2);
  return ring;
}
function shell() {
  const xs = new Set();
  for (let x = -BODY.half + 0.03; x <= BODY.half - 0.03 + 1e-6; x += 0.12) xs.add(+x.toFixed(4));
  for (const xw of WHEELS) for (let i = 0; i <= 28; i++) xs.add(+(xw - ARCH * Math.cos((i / 28) * Math.PI)).toFixed(4));
  for (let i = 0; i <= 10; i++) xs.add(+(BODY.screenTop[0] + 0.3 * (i / 10)).toFixed(4));
  xs.add(BODY.screenTop[0]);
  const list = [...xs].sort((a, b) => a - b);
  const rings = [section(-BODY.half, 0.03), section(-BODY.half + 0.012, 0.006), ...list.map((x) => section(x)), section(BODY.half - 0.012, 0.006), section(BODY.half, 0.03)];
  const g = loft(rings, { capStart: true, capEnd: true });
  const { left, right, roof, front, rear } = A;
  const under = SWATCH.under;
  return prep(
    g,
    byFace((n) => {
      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);
      if (n.y < -0.45 && ay >= az) return () => [under.x + 48, under.y + 48];
      if (az >= ax && az >= ay) return n.z > 0 ? (p) => [left.X(p.x), left.Y(p.y)] : (p) => [right.X(p.x), right.Y(p.y)];
      if (ay >= ax) return (p) => [roof.X(p.x), roof.Y(p.z)];
      return n.x < 0 ? (p) => [front.X(p.z), front.Y(p.y)] : (p) => [rear.X(p.z), rear.Y(p.y)];
    }, BODY_PX),
  );
}

// a ring (a frame round a window) in the x, y plane, standing `d` proud
function frame(w, h, t, d, r = 0.05) {
  const rr = (W, H, R) => {
    const s = new THREE.Shape();
    s.moveTo(-W / 2 + R, -H / 2);
    s.lineTo(W / 2 - R, -H / 2);
    s.absarc(W / 2 - R, -H / 2 + R, R, -Math.PI / 2, 0);
    s.lineTo(W / 2, H / 2 - R);
    s.absarc(W / 2 - R, H / 2 - R, R, 0, Math.PI / 2);
    s.lineTo(-W / 2 + R, H / 2);
    s.absarc(-W / 2 + R, H / 2 - R, R, Math.PI / 2, Math.PI);
    s.lineTo(-W / 2, -H / 2 + R);
    s.absarc(-W / 2 + R, -H / 2 + R, R, Math.PI, Math.PI * 1.5);
    return s;
  };
  const s = rr(w + t * 2, h + t * 2, r + t);
  const hole = new THREE.Path(rr(w, h, r).getPoints(6).reverse());
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 });
}

function wheel() {
  const w = 0.12;
  const tyre = [[0.262, -w + 0.012], [0.3, -w - 0.004], [0.35, -w - 0.012], [0.395, -w + 0.002], [0.414, -w + 0.022], [TYRE, -w + 0.04]];
  for (const z of [-0.05, 0, 0.05]) tyre.push([TYRE, z - 0.012], [TYRE - 0.012, z - 0.008], [TYRE - 0.012, z + 0.008], [TYRE, z + 0.012]);
  tyre.push([TYRE, w - 0.04], [0.414, w - 0.022], [0.395, w - 0.002], [0.35, w + 0.012], [0.3, w + 0.004], [0.262, w - 0.012]);
  // the rim: its lip, a dished disc, the hub
  const rim = [[0.262, w - 0.012], [0.268, w - 0.002], [0.262, w + 0.006], [0.25, w + 0.004], [0.24, w - 0.02], [0.215, w - 0.05], [0.13, w - 0.062], [0.105, w - 0.05], [0.1, w - 0.01], [0.085, w + 0.012], [0.05, w + 0.02], [0, w + 0.022]];
  const back = [[0, -w + 0.03], [0.262, -w + 0.012]];
  const g = join([lathe(tyre, 'z', 64), lathe(rim, 'z', 64), lathe(back, 'z', 32)]);
  const lugs = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const c = new THREE.CylinderGeometry(0.011, 0.011, 0.022, 6).rotateX(Math.PI / 2);
    lugs.push(at(c, Math.cos(a) * 0.118, Math.sin(a) * 0.118, w - 0.045));
  }
  const { tyre: T, tread } = A;
  const mappedWheel = prep(
    g,
    byFace((n, m) => {
      const r = Math.hypot(m.x, m.y);
      if (Math.abs(n.z) < 0.55 && r > 0.385) return (p) => [tread.R.x + ((Math.atan2(p.y, p.x) / (Math.PI * 2) + 1) % 1) * tread.R.w, tread.R.y + ((p.z + w) / (2 * w)) * tread.R.h];
      return (p) => [T.X(p.x), T.Y(p.y)];
    }, BODY_PX),
  );
  // (the tread's wrap: a face across the seam takes the nearer end)
  const uv = mappedWheel.attributes.uv.array;
  for (let t = 0; t < uv.length; t += 6) {
    const us = [uv[t], uv[t + 2], uv[t + 4]];
    const lo = tread.R.x / BODY_PX;
    const span = tread.R.w / BODY_PX;
    if (us.every((u) => u >= lo - 1e-6 && u <= lo + span + 1e-6) && Math.max(...us) - Math.min(...us) > span / 2) for (let k = 0; k < 3; k++) if (uv[t + k * 2] < lo + span / 2) uv[t + k * 2] = lo + span;
  }
  return join([mappedWheel, prep(join(lugs), sw('chrome'))]);
}

function bodyParts() {
  body.push(shell());
  // the windows' frames, and the bar a sliding one closes on
  for (const [name, s] of [['left', 1], ['right', -1]])
    for (const [x, y, w, h] of WINDOWS[name]) {
      const f = at(frame(w, h, 0.028, 0.022), x, y, s > 0 ? HW - 0.004 : -HW - 0.018);
      put(body, f, sw('black'));
      if (w > 1) put(body, at(rbox(0.03, h, 0.02, 0.006), x, y, s * (HW + 0.008)), sw('black'));
      put(body, at(rbox(w + 0.12, 0.022, 0.03, 0.008), x, y + h / 2 + 0.06, s * (HW + 0.012)), sw('alu')); // the drip rail over it
    }
  // the door: its frame, handle, hinges and the step under it
  const [dx0, dx1, dy0, dy1] = DOOR;
  put(body, at(frame(dx1 - dx0, dy1 - dy0, 0.022, 0.014, 0.03), (dx0 + dx1) / 2, (dy0 + dy1) / 2, -HW - 0.012), sw('alu'));
  put(body, at(rbox(0.05, 0.13, 0.035, 0.012), dx1 - 0.09, 1.72, -HW - 0.02), sw('chrome'));
  put(body, at(rbox(0.028, 0.06, 0.02, 0.006), dx1 - 0.09, 1.9, -HW - 0.014), sw('chrome'));
  for (const y of [1.0, 1.75, 2.5]) put(body, at(rbox(0.03, 0.1, 0.022, 0.006), dx0 + 0.012, y, -HW - 0.014), sw('steel'));
  put(body, at(rbox(dx1 - dx0 - 0.06, 0.03, 0.26, 0.01), (dx0 + dx1) / 2, 0.52, -HW - 0.09), sw('steel'));
  for (const x of [dx0 + 0.06, dx1 - 0.06]) put(body, rod([x, 0.52, -HW - 0.2], [x, 0.7, -HW + 0.02], 0.012, 8), sw('steel'));
  // trim: the belt's strip, the skirt's, the gutters, the arches' rubber
  for (const s of [1, -1]) {
    put(body, at(rbox(9.2, 0.026, 0.02, 0.008), 0, 1.115, s * (HW + 0.004)), sw('alu'));
    put(body, pipe([[-4.15, 2.945, s * (HW - 0.012)], [0, 2.95, s * (HW - 0.012)], [4.7, 2.945, s * (HW - 0.012)]], 0.016, { seg: 8, steps: 24 }), sw('alu'));
    for (const xw of WHEELS) {
      const pts = [];
      for (let i = 0; i <= 20; i++) pts.push([xw - Math.cos((i / 20) * Math.PI) * (ARCH + 0.012), AXLE_Y + Math.sin((i / 20) * Math.PI) * (ARCH + 0.012), s * (HW + 0.004)]);
      pts[0][1] = pts[20][1] = BODY.y0;
      put(body, pipe(pts, 0.026, { seg: 8, steps: 60 }), sw('black'));
    }
    // the clearance lamps along the side, and the mirrors
    for (const [x, c] of [[-4.2, 'amber'], [0, 'amber'], [4.6, 'red']]) put(body, at(rbox(0.11, 0.045, 0.03, 0.014), x, 2.92, s * (HW - 0.01)), sw(c));
    put(body, pipe([[-4.3, 2.35, s * (HW - 0.02)], [-4.52, 2.42, s * (HW + 0.2)], [-4.56, 2.2, s * (HW + 0.36)], [-4.52, 1.95, s * (HW + 0.2)], [-4.3, 1.9, s * (HW - 0.02)]], 0.014, { seg: 8, steps: 40 }), sw('chrome'));
    put(body, at(rbox(0.05, 0.4, 0.2, 0.02), -4.58, 2.2, s * (HW + 0.36)), sw('black'));
    put(body, at(rbox(0.006, 0.36, 0.17, 0.002, 1), -4.552, 2.2, s * (HW + 0.36)), sw('mirror'));
    // a mud flap behind each back wheel
    put(body, at(rbox(0.02, 0.36, 0.5, 0.006), WHEELS[1] + ARCH + 0.04, 0.36, s * (HW - 0.28)), sw('rubber'));
  }
  // the nose: the grille's bars, the lamps, the bumper, the wipers, the brow's lamps
  const fx = -BODY.half;
  for (let i = 0; i < 6; i++) put(body, at(rbox(0.02, 0.016, 1.08, 0.006), fx - 0.008, 0.86 + i * 0.05, 0), sw('chrome'));
  put(body, at(frame(1.12, 0.33, 0.02, 0.02, 0.02).rotateY(-Math.PI / 2), fx + 0.004, 0.985, 0), sw('chrome'));
  for (const s of [1, -1]) {
    put(body, at(frame(0.52, 0.17, 0.022, 0.03, 0.02).rotateY(-Math.PI / 2), fx + 0.004, 1.0, s * 0.84), sw('chrome'));
    for (const dz of [-0.13, 0.13]) {
      put(body, at(rbox(0.03, 0.145, 0.235, 0.012), fx - 0.004, 1.0, s * 0.84 + dz), sw('white'));
      put(body, at(rbox(0.012, 0.1, 0.16, 0.03), fx - 0.02, 1.0, s * 0.84 + dz), sw('white'));
    }
    put(body, at(rbox(0.03, 0.07, 0.36, 0.014), fx - 0.004, 0.83, s * 0.84), sw('amber'));
    // a wiper, lying along the bottom of its pane
    const w0 = [-4.795 + 0.03, 1.63, s * 0.2];
    const w1 = [-4.795 + 0.05, 1.7, s * 0.95];
    put(body, rod(w0, w1, 0.008, 6), sw('black'));
    put(body, rod([w0[0] - 0.012, 1.58, s * 0.2], w0, 0.012, 6), sw('steel'));
  }
  put(body, at(rbox(0.035, 1.24, 0.05, 0.012).rotateZ(Math.atan2(BODY.screenTop[0] + BODY.half, BODY.screenTop[1] - BODY.noseTop) * -1), (fx + BODY.screenTop[0]) / 2 - 0.012, (BODY.noseTop + BODY.screenTop[1]) / 2 + 0.03, 0), sw('black')); // the post between the panes
  put(body, at(rbox(0.18, 0.2, 2.52, 0.05, 4), fx - 0.1, 0.56, 0), sw('chrome'));
  for (const s of [1, -1]) put(body, at(rbox(0.05, 0.26, 0.09, 0.02), fx - 0.2, 0.56, s * 0.62), sw('rubber'));
  put(body, at(rbox(0.012, 0.15, 0.3, 0.004, 1), fx - 0.195, 0.56, 0), sw('white'));
  for (const z of [-1.0, -0.22, 0, 0.22, 1.0]) put(body, at(rbox(0.05, 0.04, 0.1, 0.016), BODY.screenTop[0] + 0.085, 2.925, z), sw('amber'));
  // the tail: the bumper, the lamps, the ladder, the window's frame, the pipe
  const tx = BODY.half;
  put(body, at(rbox(0.11, 0.11, 2.46, 0.012), tx + 0.1, 0.62, 0), sw('chrome'));
  for (const s of [1, -1]) {
    put(body, rod([tx - 0.1, 0.62, s * 0.8], [tx + 0.06, 0.62, s * 0.8], 0.03, 8), sw('steel'));
    put(body, at(rbox(0.03, 0.46, 0.17, 0.012), tx + 0.004, 1.42, s * 1.0), sw('black'));
    for (const [y, c] of [[1.56, 'red'], [1.42, 'amber'], [1.28, 'white']]) put(body, at(rbox(0.03, 0.115, 0.135, 0.02), tx + 0.016, y, s * 1.0), sw(c));
  }
  for (const z of [-1.0, -0.22, 0, 0.22, 1.0]) put(body, at(rbox(0.04, 0.04, 0.1, 0.014), tx - 0.012, 2.9, z), sw('red'));
  put(body, at(frame(1.32, 0.62, 0.028, 0.022).rotateY(Math.PI / 2), tx - 0.004, 2.16, 0), sw('black'));
  put(body, at(rbox(0.012, 0.15, 0.3, 0.004, 1), tx + 0.012, 0.92, 0), sw('white'));
  for (const z of [-0.95, -0.6]) put(body, pipe([[tx + 0.09, 0.72, z], [tx + 0.09, 2.6, z], [tx + 0.08, 3.0, z], [tx - 0.08, 3.14, z], [tx - 0.45, 3.14, z], [tx - 0.5, 3.03, z]], 0.014, { seg: 8, steps: 60 }), sw('chrome'));
  for (let y = 0.95; y < 2.9; y += 0.3) put(body, rod([tx + 0.09, y, -0.95], [tx + 0.09, y, -0.6], 0.012, 8), sw('chrome'));
  for (const y of [1.0, 2.5]) for (const z of [-0.95, -0.6]) put(body, rod([tx - 0.01, y, z], [tx + 0.09, y, z], 0.01, 6), sw('chrome'));
  put(body, pipe([[2.9, 0.3, 0.75], [4.2, 0.3, 0.8], [4.7, 0.32, 0.86], [4.95, 0.34, 0.9]], 0.035, { seg: 10, steps: 24 }), sw('rust'));
  // the roof: the air conditioner, two vents, the rack, the aerial, the awning
  const ac = A.ac;
  put(body, at(rbox(1.08, 0.26, 0.78, 0.07, 5), 0.6, BODY.y1 + 0.11, 0), byFace((n) => (n.y > 0.6 ? (p) => [ac.X(p.x - 0.6), ac.Y(p.z)] : () => [SWATCH.shroud.x + 48, SWATCH.shroud.y + 48]), BODY_PX));
  put(body, at(rbox(1.16, 0.03, 0.86, 0.01), 0.6, BODY.y1 + 0.005, 0), sw('black'));
  for (const [x, z] of [[-2.2, 0], [2.6, 0.3]]) {
    put(body, at(rbox(0.42, 0.07, 0.42, 0.02), x, BODY.y1 + 0.03, z), sw('shroud'));
    put(body, at(rbox(0.46, 0.035, 0.46, 0.015).rotateZ(0.18), x + 0.02, BODY.y1 + 0.11, z), sw('white'));
  }
  for (const [x, z] of [[1.9, -0.7], [-1.0, 0.75], [3.4, -0.2]]) {
    put(body, rod([x, BODY.y1 - 0.02, z], [x, BODY.y1 + 0.16, z], 0.03, 10), sw('black'));
    put(body, rod([x, BODY.y1 + 0.16, z], [x, BODY.y1 + 0.18, z], 0.045, 10), sw('black'));
  }
  for (const s of [1, -1]) {
    put(body, pipe([[2.2, BODY.y1 - 0.02, s * 0.98], [2.24, BODY.y1 + 0.2, s * 0.98], [3.3, BODY.y1 + 0.21, s * 0.98], [4.4, BODY.y1 + 0.2, s * 0.98], [4.44, BODY.y1 - 0.02, s * 0.98]], 0.016, { seg: 8, steps: 50 }), sw('chrome'));
    for (const x of [2.8, 3.35, 3.9]) put(body, rod([x, BODY.y1 - 0.02, s * 0.98], [x, BODY.y1 + 0.2, s * 0.98], 0.012, 8), sw('chrome'));
  }
  for (const x of [2.24, 4.4]) put(body, rod([x, BODY.y1 + 0.2, -0.98], [x, BODY.y1 + 0.2, 0.98], 0.014, 8), sw('chrome'));
  // (the aerial: a mast, folded down, and its two bars)
  put(body, rod([-0.9, BODY.y1, -0.2], [-0.9, BODY.y1 + 0.1, -0.2], 0.05, 12), sw('shroud'));
  put(body, rod([-0.9, BODY.y1 + 0.1, -0.2], [-1.9, BODY.y1 + 0.14, -0.2], 0.014, 8), sw('alu'));
  for (const dx of [0, 0.12]) put(body, rod([-1.8 - dx, BODY.y1 + 0.14, -0.75], [-1.8 - dx, BODY.y1 + 0.14, 0.35], 0.008, 6), sw('alu'));
  const aw = A.awning.R;
  const roll = new THREE.CylinderGeometry(0.075, 0.075, 4.3, 20, 1).rotateZ(Math.PI / 2);
  put(body, at(roll, 0.55, 2.83, -HW - 0.1), mapped((p, n) => [aw.x + ((p.x + 1.6) / 4.3) * aw.w, aw.y + ((Math.atan2(n.y, n.z) / (Math.PI * 2) + 1) % 1) * aw.h * 0.98 + 1], BODY_PX));
  for (const x of [-1.62, 2.72]) {
    put(body, rod([x - 0.03, 2.83, -HW - 0.1], [x + 0.03, 2.83, -HW - 0.1], 0.085, 14), sw('white'));
    put(body, rod([x, 2.83, -HW - 0.08], [x, 1.2, -HW - 0.03], 0.016, 8), sw('alu'));
    put(body, at(rbox(0.06, 0.08, 0.03, 0.008), x, 1.18, -HW - 0.014), sw('steel'));
  }
  // underneath: the frame, the axles, the tanks, the wheels (the back ones doubled)
  put(body, at(rbox(8.9, 0.34, 1.5, 0.04), -0.1, 0.52, 0), sw('under'));
  put(body, at(rbox(1.3, 0.3, 0.7, 0.08), 0.3, 0.36, 0.2), sw('under'));
  put(body, rod([1.2, 0.33, -0.3], [3.0, 0.33, -0.3], 0.13, 12), sw('rust'));
  for (const xw of WHEELS) put(body, rod([xw, AXLE_Y, -1.0], [xw, AXLE_Y, 1.0], 0.07, 12), sw('under'));
  put(body, at(new THREE.SphereGeometry(0.2, 16, 10), WHEELS[1], AXLE_Y, 0), sw('under'));
  const wh = wheel();
  const spots = [[WHEELS[0], HW - 0.15, 1], [WHEELS[1], HW - 0.15, 1], [WHEELS[1], HW - 0.42, -1]];
  for (const [x, z, face] of spots) {
    const one = at(face > 0 ? wh.clone() : mirrorZ(wh), x, AXLE_Y, z); // (the inner of a pair shows its other face)
    one.userData.mapped = true;
    body.push(one, mirrorZ(one));
  }
}
// ── a wing, the right one's twin: out along +z from the body's side ──
// the section: a NACA 2413, blunt at the back
function airfoil(n = 22) {
  const m = 0.02;
  const pc = 0.4;
  const t = 0.13;
  const up = [];
  const lo = [];
  for (let i = 0; i <= n; i++) {
    const x = 0.5 * (1 - Math.cos((i / n) * Math.PI));
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const yc = x < pc ? (m / pc ** 2) * (2 * pc * x - x * x) : (m / (1 - pc) ** 2) * (1 - 2 * pc + 2 * pc * x - x * x);
    up.push([x, yc + yt]);
    lo.push([x, yc - yt]);
  }
  return [...up, ...lo.reverse().slice(0, -1)]; // from the nose over the top, back along the bottom
}
const wingAt = (s) => {
  const k = s / WING.span;
  const chord = WING.chord + (WING.tip - WING.chord) * k;
  return { chord, x0: WING.x0 + (WING.chord - chord) * 0.3, y: WING.y + Math.tan((WING.dihedral * Math.PI) / 180) * s, z: HW + s };
};
function wing() {
  const out = [];
  const foil = airfoil();
  const rings = [];
  const stations = [];
  for (let i = 0; i <= 16; i++) stations.push([(i / 16) * (WING.span - 0.12), 1]);
  for (const [ds, k] of [[0.05, 0.93], [0.09, 0.78], [0.115, 0.5], [0.12, 0.16]]) stations.push([WING.span - 0.12 + ds, k]); // the tip, rounded off
  for (const [s, k] of stations) {
    const w = wingAt(s);
    rings.push(foil.map(([fx, fy]) => V(w.x0 + (0.5 + (fx - 0.5) * (0.6 + 0.4 * k)) * w.chord, w.y + fy * w.chord * k, w.z)));
  }
  const skin = loft(rings, { capEnd: true });
  const { top, bottom } = WA;
  out.push(
    prep(
      skin,
      byFace((n) => {
        const G = n.y >= 0 ? top : bottom;
        return (p) => {
          const s = Math.min(WING.span, Math.max(0, p.z - HW));
          const w = wingAt(s);
          return [G.X(s), G.R.y + Math.min(1, Math.max(0, (p.x - w.x0) / w.chord)) * G.R.h];
        };
      }, WING_PX),
    ),
  );
  // the tip's lamp, the flap's tracks
  const tip = wingAt(WING.span - 0.02);
  out.push(prep(at(new THREE.SphereGeometry(0.045, 12, 8).scale(1.6, 0.8, 1), tip.x0 + tip.chord * 0.3, tip.y + 0.03, tip.z + 0.02), ws('chrome')));
  for (const s of [0.9, 2.2, 3.7]) {
    const w = wingAt(s);
    out.push(prep(at(rbox(0.5, 0.07, 0.045, 0.02), w.x0 + w.chord * 0.78, w.y - 0.075, w.z), ws('paint')));
  }
  // the jet: its pod, the fan in its mouth, the cone in its tail, the pylon it hangs by
  const w = wingAt(WING.pod);
  const L = 1.95;
  const px = w.x0 - 0.55; // its mouth, ahead of the leading edge
  const py = w.y - 0.47;
  const outer = [[0.262, 0.36], [0.268, 0.06], [0.285, 0.008], [0.305, 0], [0.325, 0.03], [0.35, 0.2], [0.362, 0.5], [0.36, 0.9], [0.335, 1.3], [0.285, 1.65], [0.24, L], [0.222, L], [0.218, 1.55]];
  const N = WA.nacelle.R;
  const pod = prep(
    lathe(outer, 'x', 56),
    byFace((n, m) => {
      const r = Math.hypot(m.y, m.z);
      const inside = (m.x < 0.36 && r < 0.27) || (m.x > 1.5 && r < 0.225 && n.y * m.y + n.z * m.z < 0);
      if (inside) return () => [WSWATCH.dark.x + 48, WSWATCH.dark.y + 48];
      return (p) => [N.x + Math.min(1, Math.max(0, p.x / L)) * N.w, N.y + ((Math.atan2(p.z, -p.y) / (Math.PI * 2) + 1.5) % 1) * N.h];
    }, WING_PX),
  );
  seamFix(pod, N.y / WING_PX, N.h / WING_PX, 1);
  const parts = [pod];
  parts.push(prep(lathe([[0, 0.12], [0.05, 0.16], [0.09, 0.26], [0.1, 0.34], [0.1, 0.4]], 'x', 24), ws('chrome'))); // the spinner
  parts.push(prep(at(new THREE.CircleGeometry(0.265, 32).rotateY(-Math.PI / 2), 0.4, 0, 0), ws('dark')));
  const blades = [];
  for (let i = 0; i < 18; i++) {
    const b = new THREE.BoxGeometry(0.012, 0.17, 0.085).rotateY(0.6).translate(0.34, 0.185, 0).rotateX((i / 18) * Math.PI * 2);
    blades.push(b);
  }
  parts.push(prep(join(blades), ws('blade')));
  parts.push(prep(lathe([[0.2, 1.5], [0.13, 1.56], [0.13, 1.7], [0.1, 1.9], [0.04, 2.08], [0, 2.1]], 'x', 28), ws('hot'))); // the tail cone
  parts.push(prep(at(new THREE.CircleGeometry(0.22, 28).rotateY(Math.PI / 2), 1.52, 0, 0), ws('dark')));
  for (const g of parts) out.push(at(g, px, py, w.z));
  const P = WA.pylon.R;
  const py0 = w.y - 0.05;
  const pyl = at(rbox(1.25, py0 - (py + 0.3), 0.09, 0.04, 4), px + 0.95, (py0 + py + 0.3) / 2, w.z);
  out.push(prep(pyl, mapped((p) => [P.x + ((p.x - (px + 0.325)) / 1.25) * P.w, P.y + (1 - (p.y - (py + 0.3)) / (py0 - (py + 0.3))) * P.h], WING_PX)));
  return { parts: out, traced: [out[0], pod, out[out.length - 1]], jet: [px + L + 0.05, py, w.z], tip: [tip.x0 + tip.chord * 0.3, tip.y + 0.03, tip.z + 0.02], top: WING.y + 0.085 * WING.chord };
}
// a wrapped map's seam (v from v0 over `span`): a face across it takes the far end
function seamFix(g, v0, span, comp) {
  const uv = g.attributes.uv.array;
  for (let t = 0; t < uv.length; t += 6) {
    const vs = [0, 1, 2].map((k) => uv[t + k * 2 + comp]);
    if (vs.every((v) => v >= v0 - 1e-6 && v <= v0 + span + 1e-6) && Math.max(...vs) - Math.min(...vs) > span / 2) for (let k = 0; k < 3; k++) if (uv[t + k * 2 + comp] < v0 + span / 2) uv[t + k * 2 + comp] += span;
  }
}

// how the wings are held on: a plate bolted to the side, two struts from the skirt
function mounts() {
  const out = [];
  out.push(prep(at(rbox(WING.chord + 0.3, 0.5, 0.03, 0.008), WING.x0 + WING.chord / 2, WING.y + 0.06, HW + 0.012), ws('steel')));
  const bolts = [];
  for (let i = 0; i < 8; i++) for (const dy of [-0.14, 0.26]) bolts.push(at(new THREE.CylinderGeometry(0.02, 0.02, 0.022, 6).rotateX(Math.PI / 2), WING.x0 - 0.05 + i * ((WING.chord + 0.1) / 7), WING.y + dy, HW + 0.035));
  out.push(prep(join(bolts), ws('chrome')));
  for (const f of [0.28, 0.62]) {
    const w = wingAt(1.9);
    const a = [w.x0 + w.chord * f, w.y - 0.07, w.z];
    const b = [WING.x0 + WING.chord * f, 0.52, HW + 0.02];
    out.push(prep(rod(a, b, 0.032, 10), ws('steel')));
    out.push(prep(at(rbox(0.16, 0.12, 0.05, 0.012), b[0], b[1], b[2]), ws('steel')));
    out.push(prep(at(rbox(0.14, 0.04, 0.14, 0.012), a[0], a[1] + 0.02, a[2]), ws('steel')));
  }
  return out;
}

// everything about its own middle, the wingspan (or `size`) SPAN_RAW across, with the points asked for
function fitted(list, points, across) {
  const g = join(list);
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  const size = g.boundingBox.getSize(new THREE.Vector3());
  const k = SPAN_RAW / size[across];
  g.translate(-c.x, -c.y, -c.z).scale(k, k, k);
  const raw = Object.fromEntries(Object.entries(points).map(([name, p]) => [name, p.map((v, i) => +((v - c.getComponent(i)) * k).toFixed(4))]));
  return { g, raw, k, size: size.toArray().map((v) => +(v * k).toFixed(4)) };
}

bodyParts();
const w = wing();
const m = mounts();
const wingSide = [...w.parts, ...m];
// the light: every texel of the shell, of a wing's skin, of its pod and pylon, open to the sky or shut, by rays cast
// against the whole RV (the parts that share a swatch of plain finish keep the corners' own bake, scripts/bake-ao.mjs)
const scene = [...body, ...wingSide, ...wingSide.map(mirrorZ)];
const bodyTraced = bakeTexels({ mapped: [body[0]], scene, grid: 1024 });
const wingTraced = bakeTexels({ mapped: w.traced, scene, grid: 768 });
console.log('traced', JSON.stringify({ body: [bodyTraced.texels, bodyTraced.rays], wing: [wingTraced.texels, wingTraced.rays] }));
const bodyMaps = await paintBody(bodyTraced); // (one at a time: a layer at 8,192 is 200 MB as it is painted)
const wingMaps = await paintWing(wingTraced);
const fly = { body: fitted([...body, ...wingSide, ...wingSide.map(mirrorZ)], { jet: w.jet, tip: w.tip }, 'z') };
// (the two sets of the whole RV, cut by the same fit)
const whole = join([...body]);
const wingsBoth = join([...wingSide, ...wingSide.map(mirrorZ)]);
const all = join([whole, wingsBoth]);
all.computeBoundingBox();
const c = all.boundingBox.getCenter(new THREE.Vector3());
for (const g of [whole, wingsBoth]) g.translate(-c.x, -c.y, -c.z).scale(fly.body.k, fly.body.k, fly.body.k);
await mkdir(joinPath(OUT, 'universe'), { recursive: true });
await mkdir(joinPath(OUT, 'cockpit'), { recursive: true });
const bodyWebp = await webp(bodyMaps);
const wingWebp = await webp(wingMaps);
await writeGlb(joinPath(OUT, 'universe', 'rv-wings.glb'), 'RV', [
  { name: 'RV_Body', geometry: whole, maps: bodyWebp },
  { name: 'RV_Wings', geometry: wingsBoth, maps: wingWebp },
]);
console.log('universe/rv-wings.glb', JSON.stringify({ size: fly.body.size, ...fly.body.raw, metres: +(1 / fly.body.k).toFixed(4), tris: (whole.attributes.position.count + wingsBoth.attributes.position.count) / 3 }));
// the one wing, the right one: its root at +z and its tip at −z, its leading edge at −x
const right = w.parts.map(mirrorZ);
const one = fitted(right, { jet: [w.jet[0], w.jet[1], -w.jet[2]], tip: [w.tip[0], w.tip[1], -w.tip[2]], top: [0, w.top, 0] }, 'z');
await writeGlb(joinPath(OUT, 'cockpit', 'rv-wing.glb'), 'Wing', [{ name: 'RV_Wing', geometry: one.g, maps: wingWebp }]);
console.log('cockpit/rv-wing.glb', JSON.stringify({ size: one.size, ...one.raw, tris: one.g.attributes.position.count / 3 }));
