// Your arms in the cruiser: a lab coat’s sleeves from shoulders out of
// sight, a shirt’s cuff in each, and a cartoon’s hand at each wrist, every
// hand closed round what it holds (./cruiser.js and its node twin build them
// the same way, from here). The arms are rigged: a sleeve is one shape from
// the shoulder to the wrist on three bones, the upper arm’s, the forearm’s
// and the hand’s, handed from one to the next over the elbow and the wrist
// (so it bends there like cloth, not like pipes jointed with balls); the
// hands are the hand bones’ own, and the gun rides the right one. The two
// arms are three skinned meshes on one skeleton, coat, shirt and skin: three
// draws and three ink lines for both (each mesh `userData.riderArm`, its line
// drawn from `userData.hull`, outwardHull’s). A hand is a cartoon’s, as the
// show draws Rick’s and Morty’s: a palm and wrist in one smooth shape (the
// ball of the thumb full under it, the knuckles’ line slanted), four fingers
// curled joint by joint over and round a bar of the radius it’s made for,
// three millimetres apart so they never run together, the knuckles’ heads on
// its back and a thumb round the bar’s back; vertex colours darken its folds
// (the webs, the joints’ creases, the palm’s hollow, the wrist in the cuff),
// and the sleeves’ turned-in lips. Set on its bar it wraps it: the wheel’s rim
// in the left, the throttle’s handle or the portal gun’s grip in the right.
//
//   gripHand(skin, { r, side, slant }) → Mesh: the hand, its wrist at the
//     origin, the fingers along +z, the back of the hand +y; the bar it
//     holds runs through `mesh.userData.grip` (a hand-space point) along
//     `userData.along`: x, or turned `slant` about y (a diagonal grip)
//   FINGERS: each finger’s place on the bar, knuckle, thickness and bones
//   outwardHull(geometry) → the copy an ink line round a skinned mesh is drawn from
//   riderArms({ ship, M, eye, who }) → { arms, pose(a, w), grip(a, P,
//     A, back, roll), aim(a, w, dir, up), meshes, skeleton }: the two arms
//     (each { side, hand, upper, fore, e, w, pole }, `hand` the hand’s bone,
//     its frame gripHand’s), dressed as `who` (WEAR: Rick’s lab coat over a
//     shirt’s cuff, in M.coat, M.shirt and M.skin; Morty’s short-sleeved
//     T-shirt and bare arms, in M.tee and M.mortySkin);
//     `grip` closes a hand on a bar through P along A, the back of the hand
//     towards `back`, the knuckles in line with the forearm, and bends the
//     arm to it, the elbow where the forearm comes square to the bar; `aim` puts the wrist at w pointing along dir (the gun hand)
//   onRim(wheel, angle, P, A, back): a wheel’s rim where a hand takes it
//   elbow(S, W, a, b, pole, out), squareElbow(S, W, A, pole, a, b, out, lean),
//     setBetween(mesh, a, b), UP: the bones’ maths
//
// Everything is in the ship’s space (the arms are its children).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft, mirrorX, wrap } from './rvHands';

export const UP = new THREE.Vector3(0, 1, 0);

// Two bones, shoulder to wrist: where the elbow goes, bent towards `pole`.
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
export function elbow(S, W, a, b, pole, out) {
  _d.subVectors(W, S);
  const len = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, _d.length()));
  _d.normalize();
  const x = (a * a - b * b + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return out.copy(S).addScaledVector(_d, x).addScaledVector(_p, h);
}

// The way to bend an elbow for a hand on a bar along `A`: of the ways round
// the shoulder–wrist line from `pole` (the arm’s natural one, out and down)
// to 70° either side, the one that brings the forearm nearest the slope to
// the bar its hand holds it at (`lean`, the forearm’s share along A: 0 for
// a hand square to its bar, more for one that takes it diagonally), so the
// wrist needn’t bend sideways (a hand can’t much: its fingers are curled
// round the bar); held to the natural way the more the further it turns,
// and the elbow kept well below the shoulder (in the ship’s up, +y, as the
// arms are). Found among 5° steps, then closed in on (golden sections), so
// it moves smoothly as the bar does.
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _e = new THREE.Vector3();
const _f = new THREE.Vector3();
const _t = new THREE.Vector3();
const STEP = (5 * Math.PI) / 180;
const GOLD = (Math.sqrt(5) - 1) / 2;
export function squareElbow(S, W, A, pole, a, b, out, lean = 0) {
  _t.subVectors(W, S).normalize();
  _a.copy(pole).addScaledVector(_t, -pole.dot(_t)).normalize();
  _b.crossVectors(_t, _a);
  const way = (psi, to) => to.copy(_a).multiplyScalar(Math.cos(psi)).addScaledVector(_b, Math.sin(psi));
  const cost = (psi) => {
    elbow(S, W, a, b, way(psi, _f), _e);
    _f.subVectors(W, _e).normalize();
    // (and never up past the shoulder: a wing, not an arm)
    return Math.abs(_f.dot(A) - lean) + 0.3 * psi * psi + 8 * Math.max(0, _e.y - S.y + 0.14);
  };
  let at = 0;
  let least = Infinity;
  for (let k = -14; k <= 14; k++) {
    const c = cost(k * STEP);
    if (c < least) [least, at] = [c, k * STEP];
  }
  let lo = at - STEP;
  let hi = at + STEP;
  for (let i = 0; i < 14; i++) {
    const m1 = hi - GOLD * (hi - lo);
    const m2 = lo + GOLD * (hi - lo);
    if (cost(m1) < cost(m2)) hi = m2;
    else lo = m1;
  }
  return way((lo + hi) / 2, out);
}

// Where on a wheel’s rim (radius `R` in the wheel’s own space, its plane
// xy, facing +z) a hand holds it at `angle` (from three o’clock): the rim’s
// middle there, its way along, and the way the back of the hand faces (out
// from the hub and back towards you), in the wheel’s parent’s space.
const _r = new THREE.Vector3();
export function onRim(wheel, angle, P, A, back, R = 0.17) {
  wheel.updateMatrix();
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  P.set(c, s, 0).multiplyScalar(R).applyMatrix4(wheel.matrix);
  A.set(-s, c, 0).applyQuaternion(wheel.quaternion);
  back.copy(_r.set(c * 0.5, s * 0.5, 0.85)).applyQuaternion(wheel.quaternion);
}

// A length of tube between two points: a cylinder stood on its end, set
// between them (the node twin’s cables use it).
export function setBetween(mesh, a, b) {
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  _d.subVectors(b, a);
  mesh.scale.set(1, Math.max(0.001, _d.length()), 1);
  mesh.quaternion.setFromUnitVectors(UP, _d.normalize());
}

// the hand’s sizes: the palm’s thickness, where along it the bar sits
const PALM_T = 0.028;
const BAR_Z = 0.066;
// the fingers, first (by the thumb) to little, a right hand’s: where each
// crosses the bar, along it from the hand’s middle (so each pair stands 3 mm
// apart however the bar slants across the palm), how far out along the hand
// its knuckle is (the first furthest: the knuckles’ line slants), its
// thickness and its three bones
export const FINGERS = Object.freeze([
  { t: 0.027, z: 0.0705, r: 0.0078, len: [0.037, 0.024, 0.02] },
  { t: 0.0081, z: 0.0695, r: 0.0081, len: [0.039, 0.026, 0.021] },
  { t: -0.0107, z: 0.0665, r: 0.0077, len: [0.037, 0.024, 0.02] },
  { t: -0.0281, z: 0.0615, r: 0.0067, len: [0.03, 0.019, 0.017] },
]);
// the thumb’s thickness, root to tip
const THUMB = [0.0112, 0.0106, 0.0099, 0.0093];
// The palm and the wrist, one shape lofted from inside the shirt’s cuff to the
// knuckles: [z, half width, half depth on the back, on the palm, the palm’s
// cupping, the thumb’s ball under it, how far its end slants with the knuckles].
// The wrist is narrower at the cuff’s end, so it stays inside the cuff however
// far the wrist bends, and round enough at the cuff’s lip to leave no gap.
const PALM = [
  [-0.026, 0.0215, 0.0175, 0.0175, 0, 0, 0],
  [-0.014, 0.0245, 0.0205, 0.0205, 0, 0, 0],
  [-0.003, 0.0262, 0.0218, 0.0218, 0, 0, 0],
  [0.008, 0.0275, 0.019, 0.019, 0, 0.15, 0],
  [0.02, 0.031, 0.0168, 0.0172, 0.06, 0.55, 0],
  [0.033, 0.0352, 0.0158, 0.0162, 0.14, 0.95, 0],
  [0.046, 0.0381, 0.015, 0.0148, 0.2, 0.85, 0.04],
  [0.057, 0.0395, 0.0142, 0.013, 0.22, 0.35, 0.1],
  [0.065, 0.0393, 0.0128, 0.0108, 0.2, 0, 0.15],
  [0.071, 0.0362, 0.0092, 0.0078, 0.12, 0, 0.15],
  [0.0755, 0.0285, 0.0048, 0.0042, 0.05, 0, 0.15],
  [0.0772, 0.016, 0.0012, 0.0012, 0, 0, 0.15],
];
// the warm dark skin goes in its folds, multiplied into its colour: the webs
// between the fingers, the creases over their joints, the palm’s hollow and
// the wrist in the shade of the cuff
const FOLD = new THREE.Color(0.66, 0.5, 0.45);
// and a cloth’s grey where it’s turned in (a cuff’s lip, a sleeve’s end)
const TURNED = new THREE.Color(0.58, 0.59, 0.64);
const V3 = THREE.Vector3;
const { clamp, smoothstep: step } = THREE.MathUtils;

// each vertex of `g` white, `fold(i)` of the way to `into` (its colour, as
// three multiplies a vertex colour into the material’s)
function shaded(g, fold, into = FOLD) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = clamp(fold(i), 0, 1);
    c[i * 3] = 1 + (into.r - 1) * k;
    c[i * 3 + 1] = 1 + (into.g - 1) * k;
    c[i * 3 + 2] = 1 + (into.b - 1) * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// A lofted shape’s rings and their points: (ring, column) of vertex i, and
// round the ring the column’s cos and sin (+cos its `x`, +sin its back)
const AROUND = { palm: 32, digit: 12 };
const spot = (i, around) => {
  const k = Math.floor(i / (around + 1));
  const a = ((i % (around + 1)) / around) * Math.PI * 2;
  return [k, Math.cos(a), Math.sin(a)];
};

// A finger or the thumb, one smooth shape: lofted along `line` (a curve, the
// bone’s middle), `radius(s)` thick at s metres along it and a little fuller
// over each of its `joints` (a knuckle’s head on its back), round at the tip;
// its back the way `across` × the line turns (away from the bar), so its
// side `across` is the bar’s way. `fold(s, side, back)` its shading.
function digit(line, { radius, joints, across, fold }) {
  const L = line.getLength();
  const n = Math.max(10, Math.ceil(L / 0.0032));
  const rings = [];
  const at = [];
  const t = new V3();
  const ring = (c, s, w, d, below) => {
    const x = across.clone().addScaledVector(t, -across.dot(t)).normalize();
    rings.push({ c, x, z: new V3().crossVectors(x, t), w, d, below, p: 2 });
    at.push(s);
  };
  const knuckle = (s) => joints.reduce((sum, j) => sum + Math.exp(-(((s - j) / 0.0042) ** 2)), 0);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s = u * L;
    line.getTangentAt(u, t);
    const r = radius(s);
    const k = knuckle(s);
    ring(line.getPointAt(u), s, r * (1 + 0.035 * k), r * (1 + 0.1 * k), r * (0.97 - 0.03 * k));
  }
  // (the tip: rings closing over a quarter turn, a little flattened)
  const end = rings.at(-1).c;
  const r = radius(L);
  for (const a of [0.5, 0.85, 1.15, 1.38, Math.PI / 2]) ring(end.clone().addScaledVector(t, r * Math.sin(a) * 0.9), L + r * Math.sin(a), r * Math.cos(a) + 1e-5, r * Math.cos(a) + 1e-5, r * 0.97 * Math.cos(a) + 1e-5);
  const g = loft(rings, { around: AROUND.digit }).deleteAttribute('uv');
  return shaded(g, (i) => {
    const [k, ca, sa] = spot(i, AROUND.digit);
    return fold(at[k], ca, sa);
  });
}

// a line through a finger’s joints: straight along each bone, round each
// joint over `k` either side of it (so it bends there, as a finger does)
function jointed(joints, k = 0.0035) {
  const path = new THREE.CurvePath();
  let from = joints[0];
  for (let i = 1; i < joints.length - 1; i++) {
    const J = joints[i];
    const a = J.clone().addScaledVector(new V3().subVectors(J, joints[i - 1]).normalize(), -k);
    const b = J.clone().addScaledVector(new V3().subVectors(joints[i + 1], J).normalize(), k);
    path.add(new THREE.LineCurve3(from, a), new THREE.QuadraticBezierCurve3(a, J, b));
    from = b;
  }
  path.add(new THREE.LineCurve3(from, joints.at(-1)));
  return path;
}

// A right hand closed round a bar of radius `r` through G along `along`
// (slanted `slant` about the back of the hand’s normal): the palm and wrist,
// four fingers wrapped joint by joint (rvHands’s `wrap`: each bone along the
// line that just clears the bar), the thumb round its back, the knuckles’
// heads; every part shaded in its folds, and no point of it inside the bar.
function rightHand(r, slant) {
  // (a millimetre clear of the palm and the fingers, so the bar is never in
  // them; more for a slanted grip, whose finger roots and thumb cross it)
  const gap = 0.001 + 0.003 * Math.abs(Math.sin(slant));
  const G = new V3(0, -(PALM_T / 2 + r + gap), BAR_Z);
  // the bar’s way across the palm (slanted about the back of the hand’s
  // normal, the way a rim lies diagonally in a hand that holds it), and the
  // way round it towards the fingertips’ side
  const along = new V3(Math.cos(slant), 0, -Math.sin(slant));
  const out = new V3(Math.sin(slant), 0, Math.cos(slant));
  const Y = new V3(0, 1, 0);
  const across = along.clone().negate();
  const around = (rad, phi, t) => G.clone().addScaledVector(along, t).addScaledVector(out, rad * Math.sin(phi)).addScaledVector(Y, rad * Math.cos(phi));
  const on = (x, z) => x * along.x + (z - G.z) * along.z; // (a point on the palm, along the bar)
  const parts = [];

  // the fingers: each in its plane square to the bar, from inside the palm
  // to its knuckle on the knuckles’ line, then over the bar and round under it
  const knuckles = FINGERS.map((f, i) => {
    const base = G.clone().addScaledVector(along, f.t);
    const u = (f.z - base.z) / out.z;
    const inPlane = (p) => base.clone().addScaledVector(out, p.x).addScaledVector(Y, p.y);
    const radii = [f.r, f.r * 0.93, f.r * 0.86];
    const bones = wrap(new THREE.Vector2(u, -G.y), f.len, radii, new THREE.Vector2(), r + gap + 0.0004).map(inPlane);
    const root = inPlane(new THREE.Vector2(u - 0.013, -G.y - 0.0015));
    const line = jointed([root, ...bones]);
    const s = [0.013];
    for (const len of f.len) s.push(s.at(-1) + len);
    const toward = [i > 0, i < FINGERS.length - 1]; // (a finger beside it on the first’s side, the little’s)
    parts.push(
      digit(line, {
        across,
        joints: [s[0], s[1], s[2]],
        radius: (x) => f.r + (radii[1] - f.r) * step(x, s[1] - 0.004, s[1] + 0.004) + (radii[2] - radii[1]) * step(x, s[2] - 0.004, s[2] + 0.004),
        fold: (x, side, back) => {
          // the crease over each joint, deep on the palm’s side; the root
          // where it leaves the palm; its sides beside the next finger’s;
          // its underside in the hand’s own shade
          const crease = [s[1], s[2]].reduce((k, j) => k + Math.exp(-(((x - j) / 0.0026) ** 2)), 0) * (back < 0 ? 0.5 : 0.22);
          const root = (1 - step(x, s[0] - 0.002, s[0] + 0.009)) * (back > 0.5 ? 0.25 : 0.55);
          const beside = (side < 0 ? toward[0] : toward[1]) ? 0.24 * side * side * (back > 0.6 ? 0.4 : 1) : 0;
          return crease + root + beside + 0.12 * Math.max(0, -back);
        },
      }),
    );
    return bones[0];
  });

  // the knuckles’ heads, on the back of the hand over each finger’s root
  FINGERS.forEach((f, i) => {
    const k = new THREE.SphereGeometry(1, 14, 10).deleteAttribute('uv');
    k.applyMatrix4(new THREE.Matrix4().makeBasis(along, Y, out).scale(new V3(f.r * 1.1, f.r * 0.6, f.r * 1.2)).setPosition(knuckles[i].clone().addScaledVector(Y, 0.0047).addScaledVector(out, -0.002)));
    parts.push(shaded(k, (j) => 0.06 * Math.max(0, -k.attributes.normal.getY(j))));
  });

  // the thumb: from its root in the ball of the thumb, down past the bar’s
  // back, and round under it
  {
    const T = (rho) => r + gap + rho + 0.0007;
    const pts = [new V3(0.022, -0.007, 0.012), around(T(THUMB[1]) + 0.0025, 4.78, on(0.037, 0.03))];
    for (const phi of [4.55, 4.35, 4.15, 3.95, 3.75]) {
      const k = (4.78 - phi) / 1.03;
      pts.push(around(T(THREE.MathUtils.lerp(THUMB[1], THUMB[3], k)), phi, on(0.036 - 0.007 * k, 0.03 + 0.012 * k)));
    }
    const line = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const L = line.getLength();
    const seg = line.getLengths(pts.length - 1);
    const mcp = seg[1];
    parts.push(
      digit(line, {
        across,
        joints: [mcp, mcp + 0.5 * (L - mcp)],
        radius: (x) => (x < mcp ? THREE.MathUtils.lerp(THUMB[0], THUMB[1], x / mcp) : THREE.MathUtils.lerp(THUMB[1], THUMB[3], (x - mcp) / (L - mcp))),
        // (the web to the first finger on its back by the root, the crease
        // over its joint, its underside in the hand’s shade)
        fold: (x, side, back) => (1 - step(x, 0.006, 0.02)) * 0.35 * (1 - 0.5 * Math.max(0, back)) + Math.exp(-(((x - mcp - 0.5 * (L - mcp)) / 0.003) ** 2)) * 0.3 + 0.1 * Math.max(0, -back),
      }),
    );
  }

  // the palm and the wrist
  const rings = PALM.map(([z, w, d, below, cup, thenar, slants]) => ({ c: new V3(0, 0, z), x: new V3(-1, 0, 0), z: Y, w, d, below, p: 2.3, cup, thenar, slant: new V3(0, 0, -slants) }));
  const palm = loft(rings, { around: AROUND.palm }).deleteAttribute('uv');
  const roots = FINGERS.map((f, i) => [knuckles[i].x, f.r]);
  const [first, little] = [roots[0][0], roots.at(-1)[0]];
  const P = new V3();
  parts.push(
    shaded(palm, (i) => {
      const [, , sa] = spot(i, AROUND.palm);
      P.fromBufferAttribute(palm.attributes.position, i);
      // the wrist going into the cuff’s shade; the palm’s hollow; the webs
      // between the fingers’ roots at the knuckles’ edge
      const cuff = 0.62 * (1 - step(P.z, -0.024, 0.012));
      const hollow = sa < 0 ? 0.26 * Math.exp(-((P.x / 0.02) ** 2)) * Math.exp(-(((P.z - 0.045) / 0.016) ** 2)) : 0;
      const off = P.x > first || P.x < little ? -1 : Math.min(...roots.map(([x, rr]) => Math.abs(P.x - x) - rr));
      const web = 0.5 * step(off, -0.001, 0.0025) * step(P.z, 0.058, 0.07);
      return cuff + hollow + web;
    }),
  );

  // nothing in the bar: a point closer than its skin and the gap is set
  // back on it (the soft side of the hand, pressed flat where it holds)
  const d = new V3();
  const R0 = r + gap;
  for (const g of parts) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).sub(G);
      d.addScaledVector(along, -d.dot(along));
      const rho = d.length();
      if (rho >= R0 || rho < 1e-6) continue;
      d.multiplyScalar(R0 / rho - 1);
      p.setXYZ(i, p.getX(i) + d.x, p.getY(i) + d.y, p.getZ(i) + d.z);
    }
  }
  const geo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  for (const g of parts) g.dispose();
  return { geo, G, along };
}

// A hand closed round a bar of radius `r`: a right hand’s thumb on +x, a
// left hand the right’s mirror (made for the bar slanted the other way, so
// the mirror lies along this one)
export function gripHand(skin, { r = 0.02, side = 'r', slant = 0 } = {}) {
  const { geo, G } = rightHand(r, side === 'r' ? slant : -slant);
  if (side !== 'r') mirrorX(geo);
  const mesh = new THREE.Mesh(geo, skin);
  mesh.userData.grip = G;
  mesh.userData.along = new V3(Math.cos(slant), 0, -Math.sin(slant));
  mesh.userData.slant = slant;
  return mesh;
}

// the arm’s bones’ lengths, and where the shoulders are from your eyes (out
// of sight, a little ahead of them, as you lean to the wheel)
const UPPER = 0.32;
const FORE = 0.3;
const POLE = { l: new THREE.Vector3(-1, -0.6, 0.3), r: new THREE.Vector3(1, -0.7, 0.3) };
// how diagonally each hand takes its bar: the left the wheel’s rim (as a
// hand on a wheel does, the rim across the palm from the first knuckle to
// the heel), the right square to the throttle’s handle and the gun’s grip
const SLANT = { l: -0.5, r: 0 };
// the hand’s frame as it binds: its fingers on along the arm (+y), its back −z
const HAND_BIND = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

// A sleeve as it binds, straight up +y from the shoulder (0) to the wrist
// (UPPER + FORE): rings [y, half width, half depth], the shoulder’s end
// closed (a look down at your hands may see it), the cuff’s lip turned back
// inside. (A coat’s: full at the shoulder, a little give over the elbow,
// tapering down the forearm and flaring a touch to its cuff.)
const COAT_RINGS = [
  [-0.07, 0.004, 0.004],
  [-0.064, 0.024, 0.023],
  [-0.045, 0.047, 0.045],
  [-0.015, 0.057, 0.055],
  [0.06, 0.06, 0.057],
  [0.2, 0.0555, 0.0525],
  [UPPER - 0.03, 0.0525, 0.0495],
  [UPPER + 0.01, 0.0525, 0.05],
  [UPPER + 0.05, 0.0505, 0.0475],
  [UPPER + 0.15, 0.0475, 0.0445],
  [UPPER + FORE - 0.045, 0.0485, 0.0455],
  [UPPER + FORE - 0.012, 0.0525, 0.0495],
  [UPPER + FORE, 0.0505, 0.0475],
  [UPPER + FORE - 0.004, 0.045, 0.042],
  [UPPER + FORE - 0.03, 0.0435, 0.0405],
];
// the shirt’s cuff inside it, round the wrist: on the hand’s bone, as the
// wrist is, so the two never part; no deeper than the coat’s lip (so a bent
// wrist can’t swing it out through the sleeve), its own lip turned in deep
// enough that the wrist fills it
const SHIRT_RINGS = [
  [UPPER + FORE - 0.03, 0.0315, 0.0285],
  [UPPER + FORE - 0.016, 0.035, 0.032],
  [UPPER + FORE + 0.008, 0.035, 0.032],
  [UPPER + FORE + 0.012, 0.031, 0.028],
  [UPPER + FORE - 0.004, 0.028, 0.025],
  [UPPER + FORE - 0.02, 0.0275, 0.0245],
];
// Morty’s cut: a T-shirt’s short sleeve, its hem turned in, and the bare
// arm out of it to the wrist (into the hand’s own wrist)
const TEE_RINGS = [
  [-0.07, 0.004, 0.004],
  [-0.064, 0.026, 0.025],
  [-0.045, 0.05, 0.048],
  [-0.015, 0.06, 0.057],
  [0.06, 0.061, 0.058],
  [0.13, 0.06, 0.057],
  [0.136, 0.056, 0.053],
  [0.12, 0.053, 0.05],
];
const ARM_RINGS = [
  [0.08, 0.04, 0.038],
  [0.2, 0.037, 0.035],
  [UPPER - 0.02, 0.031, 0.03],
  [UPPER + 0.03, 0.033, 0.031],
  [UPPER + 0.14, 0.032, 0.029],
  [UPPER + FORE - 0.04, 0.027, 0.022],
  [UPPER + FORE + 0.004, 0.026, 0.02],
];
// what each driver wears, and in which of the cockpit’s materials (`M`’s
// names): the sleeve, the shirt’s cuff (if one shows) and the skin
export const WEAR = Object.freeze({
  rick: Object.freeze({ sleeve: COAT_RINGS, cuff: SHIRT_RINGS, arm: null, M: { sleeve: 'coat', cuff: 'shirt', skin: 'skin' } }),
  morty: Object.freeze({ sleeve: TEE_RINGS, cuff: null, arm: ARM_RINGS, M: { sleeve: 'tee', cuff: null, skin: 'mortySkin' } }),
});
// A sleeve (or a bare arm) lofted through its rings, shaded: a cloth grey
// where it’s turned in (a ring that runs back up the arm, and the shoulder’s
// closed end), or `fold(y)` of the way to `into` (Morty’s arm in the shade of
// his sleeve)
const tube = (rings, { fold = () => 0, into = TURNED } = {}) => {
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const around = 18;
  const g = loft(
    rings.map(([y, w, d]) => ({ c: new THREE.Vector3(0, y, 0), x: X, z: Z, w, d, p: 2 })),
    { around },
  ).deleteAttribute('uv');
  const turned = rings.map(([y, w], i) => w < 0.01 || (i > 0 && y < rings[i - 1][0]));
  return shaded(g, (i) => {
    const k = Math.floor(i / (around + 1));
    return turned[k] ? 0.75 : fold(rings[k][0]);
  }, into);
};
// Morty’s bare arm, in the shade of his sleeve’s hem
const ARM_SHADE = { fold: (y) => 0.5 * (1 - step(y, 0.1, 0.17)), into: FOLD };

// The ink line’s copy of a skinned shape: the same points on the same bones,
// its normals turned round. (A back-side material turns a skinned normal
// round once more, which drew the line in, not out, and hid it: on this copy
// it’s drawn out, as round every other shape; ./cruiser.js’s ink and the
// node twin’s use it where a mesh has one, as `userData.hull`.)
export function outwardHull(geo) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) if (k !== 'normal' && k !== 'color') g.setAttribute(k, a);
  const n = geo.attributes.normal.clone();
  for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  g.setAttribute('normal', n);
  if (geo.index) g.setIndex(geo.index);
  return g;
}

// each vertex of a bound sleeve on its arm’s bones: the upper arm’s to the
// forearm’s over the elbow, the forearm’s to the hand’s over the wrist (a
// smooth hand-over, so the cloth bends, not breaks)
export function sleeveWeights(y) {
  const atElbow = THREE.MathUtils.smoothstep(y, UPPER - 0.07, UPPER + 0.07);
  const atWrist = THREE.MathUtils.smoothstep(y, UPPER + FORE - 0.075, UPPER + FORE - 0.012);
  return [1 - atElbow, atElbow * (1 - atWrist), atElbow * atWrist];
}

// a geometry’s skin: every vertex on bones `first`, `first + 1`, `first + 2`
// by `weights(y)` (or all on one bone)
function weigh(g, first, weights) {
  const n = g.attributes.position.count;
  const idx = new Uint16Array(n * 4);
  const w = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const share = weights(g.attributes.position.getY(k));
    for (let j = 0; j < 3; j++) {
      idx[k * 4 + j] = first + j;
      w[k * 4 + j] = share[j];
    }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
  return g;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _g = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _palm = new THREE.Vector3();

// Turn `bone` so its +y runs `from` → `to`, its +z towards `toward` (or
// `pole`, where `toward` lies along it), and stretch it to reach.
function lay(bone, from, to, toward, pole, len) {
  _y.subVectors(to, from);
  const d = _y.length();
  _y.divideScalar(d || 1);
  _z.copy(toward).addScaledVector(_y, -toward.dot(_y));
  if (_z.lengthSq() < 1e-6) _z.copy(pole).addScaledVector(_y, -pole.dot(_y));
  _z.normalize();
  _x.crossVectors(_y, _z);
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  bone.position.copy(from);
  bone.scale.set(1, Math.max(0.5, d / len), 1);
}

export function riderArms({ ship, M, eye, who = 'rick' }) {
  const wear = WEAR[who] ?? WEAR.rick;
  const mat = (k) => (k ? (M[wear.M[k]] ?? M[WEAR.rick.M[k]]) : null);
  const SHOULDER = { l: new THREE.Vector3(eye[0] - 0.21, eye[1] - 0.29, eye[2] - 0.1), r: new THREE.Vector3(eye[0] + 0.21, eye[1] - 0.29, eye[2] - 0.1) };
  const rig = new THREE.Group();
  rig.name = 'rider-arms';
  ship.add(rig);
  // each arm’s three bones, as they bind: up +y from the origin
  const sides = ['l', 'r'];
  const bones = [];
  const arms = {};
  for (const side of sides) {
    const upper = new THREE.Bone();
    const fore = new THREE.Bone();
    const hand = new THREE.Bone();
    fore.position.y = UPPER;
    hand.position.y = UPPER + FORE;
    hand.quaternion.copy(HAND_BIND);
    upper.name = `${side}-upper`;
    fore.name = `${side}-fore`;
    hand.name = `${side}-hand`;
    rig.add(upper, fore, hand);
    bones.push(upper, fore, hand);
    arms[side] = { side, upper, fore, hand, e: new THREE.Vector3(), w: new THREE.Vector3(), pole: POLE[side].clone(), slant: 0, flip: 1 };
  }
  // (bound in the rig’s own space, whatever the ship’s is just now)
  const skeleton = new THREE.Skeleton(
    bones,
    bones.map((b) => (b.updateMatrix(), b.matrix.clone().invert())),
  );
  // the shapes, both arms’ in one mesh a material: the sleeves, the shirt’s
  // cuffs (Rick’s), the skin (Morty’s bare arms, and the hands: the left made
  // for the wheel’s rim, the right for the throttle and the gun’s grip), each
  // bound to its arm’s bones
  const handBind = new THREE.Matrix4().compose(new THREE.Vector3(0, UPPER + FORE, 0), HAND_BIND, new THREE.Vector3(1, 1, 1));
  const sleeve = [];
  const cuff = [];
  const skin = [];
  sides.forEach((side, i) => {
    sleeve.push(weigh(tube(wear.sleeve), i * 3, sleeveWeights));
    if (wear.cuff) cuff.push(weigh(tube(wear.cuff), i * 3, () => [0, 0, 1]));
    if (wear.arm) skin.push(weigh(tube(wear.arm, ARM_SHADE), i * 3, sleeveWeights));
    const hand = gripHand(null, { r: side === 'l' ? 0.0176 : 0.022, side, slant: SLANT[side] });
    arms[side].hand.userData.grip = hand.userData.grip;
    arms[side].slant = SLANT[side];
    skin.push(weigh(hand.geometry.applyMatrix4(handBind), i * 3, () => [0, 0, 1]));
  });
  const skinned = (parts, mat) => {
    // (a hand has no index, a loft has: all of a mesh’s one way or the other)
    const mixed = parts.some((g) => !g.index) && parts.some((g) => g.index);
    const geo = mergeGeometries(mixed ? parts.map((g) => (g.index ? g.toNonIndexed() : g)) : parts);
    for (const g of parts) g.dispose();
    const mesh = new THREE.SkinnedMesh(geo, mat);
    // (the bones carry it about the cabin: its bounds as bound say nothing)
    mesh.frustumCulled = false;
    // (the rider’s own, inked by the cockpit on its own line, the hull drawn out)
    mesh.userData.riderArm = true;
    mesh.userData.hull = outwardHull(geo);
    rig.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  };
  const meshes = [skinned(sleeve, mat('sleeve')), ...(cuff.length ? [skinned(cuff, mat('cuff'))] : []), skinned(skin, mat('skin'))];

  // the bones to a wrist at `w`, the hand as it’s turned: the upper arm
  // shoulder to elbow (bent out and down), the forearm elbow to wrist, both
  // rolled with the palm (so the sleeve doesn’t twist between them)
  const pose = (a, w) => {
    const S = SHOULDER[a.side];
    elbow(S, w, UPPER, FORE, a.pole, a.e);
    _palm.set(0, -1, 0).applyQuaternion(a.hand.quaternion);
    lay(a.upper, S, a.e, _palm, a.pole, UPPER);
    lay(a.fore, a.e, w, _palm, a.pole, FORE);
    a.hand.position.copy(w);
    a.w.copy(w);
  };

  // the hand on a bar: the knuckles along the forearm, square to the bar,
  // the back of the hand towards `back`, rolled `roll` about the bar; the
  // wrist where that leaves it (twice, so the forearm the knuckles follow is
  // the one the wrist ends up on)
  const place = (a, P, A, back, roll, from) => {
    _z.subVectors(P, from);
    _z.addScaledVector(A, -_z.dot(A)).normalize();
    _y.crossVectors(_z, A).normalize();
    if (_y.dot(back) < 0) _y.negate();
    if (roll) {
      _q.setFromAxisAngle(A, roll);
      _y.applyQuaternion(_q);
      _z.applyQuaternion(_q);
    }
    _x.crossVectors(_y, _z);
    // (which way along the bar the hand’s x lies, and a diagonal grip’s hand
    // turned about its back’s normal till its own way along the bar is the bar’s)
    a.flip = Math.sign(_x.dot(A)) || 1;
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    if (a.slant) a.hand.quaternion.multiply(_q.setFromAxisAngle(UP, -a.slant));
    _g.copy(a.hand.userData.grip).applyQuaternion(a.hand.quaternion);
    a.hand.position.copy(P).sub(_g);
  };
  const grip = (a, P, A, back, roll = 0) => {
    const S = SHOULDER[a.side];
    place(a, P, A, back, roll, S);
    for (let k = 0; k < 2; k++) {
      squareElbow(S, a.hand.position, A, POLE[a.side], UPPER, FORE, a.pole, -a.flip * Math.sin(a.slant));
      elbow(S, a.hand.position, UPPER, FORE, a.pole, a.e);
      place(a, P, A, back, roll, a.e);
    }
    pose(a, a.hand.position);
  };

  // the gun hand: the wrist at w, the barrel along dir, its top up
  const aim = (a, w, dir, up = UP) => {
    _z.copy(dir).normalize();
    _x.copy(up).addScaledVector(_z, -up.dot(_z)).normalize();
    if (a.side === 'l') _x.negate();
    _y.crossVectors(_z, _x);
    a.hand.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    a.pole.copy(POLE[a.side]);
    pose(a, w);
  };

  return { arms, pose, grip, aim, meshes, skeleton };
}
