// You at the RV’s wheel: a driver in plain clothes (a faded flannel shirt,
// jeans), built from code and seen as a driver sees himself, hands and
// forearms and a lap. Jesse is beside you and Walt behind; this is no one
// of theirs. Shared by ./rv.js and its node twin (./rvNodes.js): three’s
// own geometry and the IK’s plain maths (lib/three/ik), the materials and
// the painted textures made by the caller’s kit (`std`, `painted`).
//
// The hands (./rvHands.js), one mesh on a bone each, are children of the
// wheel’s turning part, laid on the rim at ten to two, so they turn with it exactly and stay on it,
// whatever the wheel does; each is rolled round the rim so its forearm
// comes away toward its elbow, and the wrist rolls with the wheel as a
// driver’s does. The arms are one skinned mesh, a bone a length: the
// shoulders fixed in the seat (a breath, pressed back as it pulls away),
// each elbow found by two-bone IK from the shoulder to where its wrist is
// that frame, so the sleeve always ends at the hand. Body and legs are still.
//
//   buildDriver({ inside, wheel, spin, wheelR, eye, shifter, knob, std, painted, rng, cast, bin, M, roundedBox })
//     → { update(dt, t, { grip, push, reach, reduced }), dispose() }; called
//     before the cab’s parts are merged (`bin`: its shoes and belt go in
//     with the cab’s own materials, `M`)
//   grip 0…1: the squeeze (on the boost, on the pull away); push 0…1: pressed
//   back into the seat; reach 0…1: the right hand off the rim to the
//   shifter’s knob and back (the intro’s into-drive); reduced: no idle life

import * as THREE from 'three';
import { elbowFor } from '../../../lib/three/ik';
import { GRIP, bothHands, handGeometry, loft } from './rvHands';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;

// the seat’s: where you sit (the wheel’s hub is straight ahead of you)
const SEAT_X = -0.6;
const SHOULDER = { y: 1.0, z: 0.2, half: 0.185 }; // (sat a little in to the wheel, as a big one has you)
const HIPS = { y: 0.53, z: 0.38 };
// where each hand holds the rim (radians round from 3 o’clock), and which
// way its elbow goes (out from you and down)
const AT = { left: (5 * Math.PI) / 6, right: Math.PI / 6 };
const POLE = { left: new V3(-0.55, -1, 0.2).normalize(), right: new V3(0.55, -1, 0.2).normalize() };
const TILE = 0.08; // the flannel’s check, metres
const FACE = 0.6; // how much the back of a hand turns up to you, against its forearm’s line

// ── the cloth ──

// A faded flannel check, slate and ink with a rust and a mustard line,
// woven (each band’s colour over the other’s) and washed out in places.
function flannel(painted, r) {
  return painted(
    256,
    256,
    (g, W, H) => {
      g.fillStyle = '#5f7184';
      g.fillRect(0, 0, W, H);
      const band = (at, w, col, a) => {
        g.fillStyle = `rgba(${col},${a})`;
        g.fillRect(at * W, 0, w * W, H);
        g.fillRect(0, at * H, W, w * H);
      };
      band(0.0, 0.34, '34,44,58', 0.55);
      band(0.5, 0.16, '34,44,58', 0.4);
      band(0.42, 0.03, '150,64,44', 0.75);
      band(0.78, 0.018, '204,168,98', 0.7);
      // (the twill: fine diagonal threads over it all)
      for (let y = 0; y < H; y += 2) {
        g.fillStyle = y % 4 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
        for (let x = (y / 2) % 4; x < W; x += 4) g.fillRect(x, y, 2, 1);
      }
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(255,248,236,0.06)' : 'rgba(10,14,20,0.08)';
        g.fillRect(r() * W, r() * H, 1 + r() * 2, 1);
      }
    },
    { repeat: [1 / TILE, 1 / TILE] },
  );
}

// the weave’s relief and a crease or two, for any cloth
function weave(painted, r, { creases = 0 } = {}) {
  return painted(
    256,
    256,
    (g, W, H) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 2) for (let x = (y / 2) % 3; x < W; x += 3) g.fillRect(x, y, 1, 1);
      for (let i = 0; i < creases; i++) {
        const y = r() * H;
        const gr = g.createLinearGradient(0, y - 6, 0, y + 6);
        gr.addColorStop(0, 'rgba(255,255,255,0)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
        gr.addColorStop(1, 'rgba(0,0,0,0.3)');
        g.fillStyle = gr;
        g.save();
        g.translate(W / 2, y);
        g.rotate((r() - 0.5) * 0.5);
        g.fillRect(-W, -6, W * 2, 12);
        g.restore();
      }
      const img = g.getImageData(0, 0, W, H);
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (r() - 0.5) * 30;
        img.data[i] += n;
        img.data[i + 1] += n;
        img.data[i + 2] += n;
      }
      g.putImageData(img, 0, 0);
    },
    { srgb: false, repeat: [1, 1] },
  );
}

// denim, worn paler at the knee and along the thigh’s top
function denim(painted, r) {
  return painted(
    256,
    256,
    (g, W, H) => {
      g.fillStyle = '#3e5571';
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x += 3) {
          g.fillStyle = (x + y) % 6 < 3 ? 'rgba(220,228,236,0.09)' : 'rgba(8,16,30,0.1)';
          g.fillRect((x + y) % W, y, 2, 1);
        }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(210,220,232,${0.04 + r() * 0.06})`;
        g.fillRect(r() * W, r() * H, 6 + r() * 20, 1);
      }
    },
    { repeat: [1 / 0.12, 1 / 0.12] },
  );
}

// skin’s fine relief: pores and the creases across the knuckles, laid out
// about twice as large as they were (fewer to a finger: a tile ~11 times
// round and along one) and a little softer, so they read on a hand at the
// wheel instead of thinning into the mipmaps’ grey
function skinBump(painted, r) {
  return painted(
    128,
    128,
    (g, W, H) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 1100; i++) {
        const s = 1 + r() * 1.6;
        g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.16)';
        g.fillRect(r() * W, r() * H, s, s);
      }
      g.strokeStyle = 'rgba(0,0,0,0.2)';
      g.lineWidth = 1.6;
      for (let i = 0; i < 12; i++) {
        const y = r() * H;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 8, W * 0.7, y + (r() - 0.5) * 8, W, y);
        g.stroke();
      }
    },
    { srgb: false, repeat: [11, 11] },
  );
}

// ── the shapes ──

// a ring for loft: centred at `c`, across `x` and out along `z`
const ring = (c, x, z, w, d, o = {}) => ({ c, x, z, w, d, p: 2.2, ...o });

// a sleeve’s rings along +y from 0 to `len`: [y, half width, half depth]
// (an upper arm’s or a forearm’s), the cuff’s lip turned back inside
function sleeve(len, profile, { cuff = false } = {}) {
  const X = new V3(1, 0, 0);
  const Z = new V3(0, 0, 1);
  const rings = profile.map(([y, w, d]) => ring(new V3(0, y * len, 0), X, Z, w, d));
  if (cuff) {
    const end = len + 0.012;
    rings.push(ring(new V3(0, end - 0.004, 0), X, Z, 0.0372, 0.0335), ring(new V3(0, end, 0), X, Z, 0.0362, 0.0325), ring(new V3(0, end - 0.002, 0), X, Z, 0.0336, 0.03), ring(new V3(0, end - 0.03, 0), X, Z, 0.033, 0.0292));
  }
  return loft(rings, { around: 20 });
}

// the cloth’s uv in metres round as well as along (so the check is square
// whichever part it’s on)
function metric(g, around) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * around);
  return g;
}

// the bones’ weights: every vertex of `g` on bone `i`, or handed over to
// bone `to` along it (all `i`’s short of y = `from`, all `to`’s past `at`)
function weigh(g, i, { to = -1, from = 0, at = 0 } = {}) {
  const n = g.attributes.position.count;
  const y = g.attributes.position;
  const idx = new Uint16Array(n * 4);
  const w = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const share = to < 0 ? 0 : THREE.MathUtils.smoothstep(y.getY(k), from, at);
    idx[k * 4] = i;
    idx[k * 4 + 1] = Math.max(0, to);
    w[k * 4] = 1 - share;
    w[k * 4 + 1] = share;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
  return g;
}

function merge(list) {
  const out = new THREE.BufferGeometry();
  const keys = Object.keys(list[0].attributes);
  let count = 0;
  let icount = 0;
  for (const g of list) {
    count += g.attributes.position.count;
    icount += g.index.count;
  }
  for (const k of keys) {
    const s = list[0].attributes[k].itemSize;
    const Arr = list[0].attributes[k].array.constructor;
    const arr = new Arr(count * s);
    let o = 0;
    for (const g of list) {
      arr.set(g.attributes[k].array, o);
      o += g.attributes[k].array.length;
    }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  const idx = new Uint32Array(icount);
  let o = 0;
  let base = 0;
  for (const g of list) {
    for (let i = 0; i < g.index.count; i++) idx[o + i] = g.index.array[i] + base;
    o += g.index.count;
    base += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  list.forEach((g) => g.dispose());
  return out;
}

// the body in the seat, under the arms: a shirt’s front over the chest and
// belly, tucked in, still (no one sees more of himself than that)
function torso() {
  const X = new V3(1, 0, 0);
  const Z = new V3(0, 0, -1);
  const rings = [
    [HIPS.y - 0.02, HIPS.z + 0.01, 0.175, 0.125],
    [0.62, 0.355, 0.17, 0.13],
    [0.74, 0.35, 0.168, 0.135],
    [0.86, 0.36, 0.175, 0.13],
    [0.96, 0.375, 0.19, 0.12],
    [1.03, 0.39, 0.2, 0.1],
    [1.07, 0.4, 0.12, 0.07],
  ].map(([y, z, w, d]) => ring(new V3(SEAT_X, y, z), X, Z, w, d, { p: 2.4 }));
  return metric(loft(rings, { around: 24 }), 1.05);
}

// a leg from the hip to the ankle, the thigh flat on the seat’s cushion
function leg(sx) {
  const X = new V3(1, 0, 0);
  const x = SEAT_X + sx * 0.095;
  const thigh = [
    [x, HIPS.y, HIPS.z, 0.088, 0.078],
    [x + sx * 0.004, 0.55, 0.22, 0.082, 0.068],
    [x + sx * 0.008, 0.565, 0.06, 0.072, 0.06],
    [x + sx * 0.01, 0.575, -0.04, 0.063, 0.057],
  ].map(([cx, y, z, w, d]) => ring(new V3(cx, y, z), X, new V3(0, 1, 0), w, d, { below: d * 0.8 }));
  // the knee, round, and the shin down to the ankle, under the dash
  const knee = new V3(x + sx * 0.012, 0.565, -0.085);
  const ankle = new V3(x + sx * 0.03, 0.13, -0.33);
  const down = new V3().subVectors(ankle, knee).normalize();
  const fwd = new V3().crossVectors(X, down).normalize();
  const shin = [
    [0, 0.058, 0.06],
    [0.08, 0.05, 0.054],
    [0.25, 0.048, 0.05],
    [0.45, 0.04, 0.042],
    [1, 0.036, 0.04],
  ].map(([k, w, d]) => ring(knee.clone().lerp(ankle, k), X, fwd, w, d));
  return metric(loft([...thigh, ...shin], { around: 16 }), 0.48);
}

// ── the driver ──

export function buildDriver({ inside, wheel, spin, wheelR, eye = [-0.6, 1.22, 0.22], shifter = null, knob = null, std, painted, rng, cast = false, bin = null, M = null, roundedBox = null }) {
  const r = rng(29);
  const owned = [];
  const own = (x) => (owned.push(x), x);
  const skin = own(std({ vertexColors: true, roughness: 0.56, metalness: 0, bumpMap: skinBump(painted, r), bumpScale: 0.55 }));
  const shirt = own(std({ map: flannel(painted, r), bumpMap: weave(painted, r, { creases: 7 }), bumpScale: 1.2, roughness: 0.93 }));
  const jeans = own(std({ map: denim(painted, r), bumpMap: weave(painted, r, { creases: 5 }), bumpScale: 1.4, roughness: 0.96 }));
  for (const m of [skin, shirt, jeans]) for (const t of [m.map, m.bumpMap]) if (t) owned.push(t);

  // the wheel’s turning part, in the cab’s space (each frame: it turns)
  const toCab = new THREE.Matrix4();
  const fromCab = new THREE.Matrix4();
  const frame = () => {
    wheel.updateMatrix();
    spin.updateMatrix();
    toCab.multiplyMatrices(wheel.matrix, spin.matrix);
    fromCab.copy(toCab).invert();
  };
  frame();

  // ── the hands, on the rim ──
  const sides = ['left', 'right'];
  const shoulder = {
    left: new V3(SEAT_X - SHOULDER.half, SHOULDER.y, SHOULDER.z),
    right: new V3(SEAT_X + SHOULDER.half, SHOULDER.y, SHOULDER.z),
  };
  const grips = {}; // each hand’s bone, in the wheel’s turning space: on the rim, or off it
  const shapes = {};
  const seen = new V3(...eye).applyMatrix4(fromCab); // (your eyes, in the wheel’s turning space at rest)
  const pose = {}; // each hand’s place on the rim: { q, p } in the wheel’s turning space
  const q = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  // The hand’s frame put round a bar: `along` the bar (its thumb’s way),
  // centred at `c`; rolled about it so the forearm leaves toward `elbow`
  // and its back is toward `eye` (all in one space). → { q, p }: the hand’s
  // turn and where its wrist’s origin goes.
  const holdBar = (left, c, along, elbow, eye) => {
    const dir = GRIP.dir.clone();
    if (left) dir.x = -dir.x;
    qa.setFromUnitVectors(dir, along);
    const back = new V3();
    const out = new V3();
    const toElbow = new V3().subVectors(elbow, c).normalize();
    const toEye = new V3().subVectors(eye, c).normalize();
    let best = -9;
    let bestQ = null;
    for (let i = 0; i < 180; i++) {
      q.setFromAxisAngle(along, (i / 180) * TAU).multiply(qa);
      back.set(0, -1, 0).applyQuaternion(q);
      out.set(0, 0, 1).applyQuaternion(q);
      // (the forearm’s way, and the back of the hand turned up to you a
      // little more than that alone would: the wrist bends, as a driver’s does)
      const k = back.dot(toElbow) + FACE * out.dot(toEye);
      if (k > best) {
        best = k;
        bestQ = q.clone();
      }
    }
    const at = GRIP.at.clone();
    if (left) at.x = -at.x;
    return { q: bestQ, p: c.clone().sub(at.applyQuaternion(bestQ)) };
  };
  // the arm’s lengths: set once the wrists are found, so each reaches with
  // its elbow a little bent wherever the wheel turns
  const len = { a: 0.32, b: 0.29 };
  const wristAt = (side, out) => out.set(0, 0, 0).applyQuaternion(pose[side].q).add(pose[side].p);
  for (const side of sides) {
    const left = side === 'left';
    const a = AT[side];
    const c = new V3(Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0);
    // (toward 12 o’clock, either hand)
    const along = new V3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(left ? -1 : 1);
    // the elbow, roughly: twice, the hand rolled to the forearm each time
    const S = shoulder[side].clone().applyMatrix4(fromCab);
    let elbow = S.clone().lerp(c, 0.5).add(POLE[side].clone().transformDirection(fromCab).multiplyScalar(0.12));
    for (let k = 0; k < 2; k++) {
      pose[side] = holdBar(left, c, along, elbow, seen);
      const W = wristAt(side, new V3());
      elbow = elbowFor(S, W, len.a, len.b, POLE[side].clone().transformDirection(fromCab), new V3());
    }
    // (made round the rim’s curve: the hub’s way, in the hand’s own frame)
    const toward = c.clone().negate().normalize().applyQuaternion(pose[side].q.clone().invert());
    shapes[side] = handGeometry({ left, curve: { R: wheelR, toward } });
    const bone = new THREE.Bone();
    bone.matrixAutoUpdate = false;
    bone.matrix.compose(pose[side].p, pose[side].q, new V3(1, 1, 1));
    spin.add(bone);
    grips[side] = bone;
  }
  // (the two as one mesh, a draw in each of the frame’s passes, not two:
  // each hand rigid on its bone, the bones placed in the wheel’s turning
  // space, so with no bind’s offsets the mesh draws each hand where it is)
  const hands = new THREE.SkinnedMesh(bothHands(shapes.left, shapes.right), skin);
  spin.add(hands);
  hands.bind(new THREE.Skeleton([grips.left, grips.right], [new THREE.Matrix4(), new THREE.Matrix4()]), new THREE.Matrix4());
  hands.castShadow = cast;
  hands.receiveShadow = cast;
  hands.frustumCulled = false;
  owned.push(hands.geometry, hands.skeleton);
  // (the furthest either wrist gets from its shoulder as the wheel turns,
  // over by a little: the arms are that long, the elbows never locked)
  {
    let far = 0;
    const W = new V3();
    for (let turn = -0.8; turn <= 0.8; turn += 0.1) {
      spin.rotation.z = turn;
      frame();
      for (const side of sides) far = Math.max(far, wristAt(side, W).applyMatrix4(toCab).distanceTo(shoulder[side]));
    }
    spin.rotation.z = 0;
    frame();
    const sum = Math.max(0.62, far / 0.92);
    len.a = sum * 0.53;
    len.b = sum * 0.47;
  }

  // ── the arms, a bone a length, and the shirt over the chest ──
  // (each arm’s upper, fore and cuff; the cuff’s is at the wrist, turned
  // with the hand, so the sleeve’s end bends with the wrist round the hand)
  const bones = [0, 1, 2, 3, 4, 5, 6].map(() => new THREE.Bone());
  const upper = { left: bones[0], right: bones[3] };
  const fore = { left: bones[1], right: bones[4] };
  const cuff = { left: bones[2], right: bones[5] };
  const parts = [];
  const around = (w, d) => Math.max(1, Math.round((Math.PI * (w + d)) / TILE)) * TILE;
  for (let i = 0; i < 2; i++) {
    // (from the round of the shoulder, closed: a look aside sees it)
    const up = sleeve(len.a, [
      [-0.24, 0.003, 0.003],
      [-0.234, 0.0145, 0.0135],
      [-0.208, 0.032, 0.03],
      [-0.15, 0.0485, 0.045],
      [-0.06, 0.056, 0.052],
      [0.08, 0.055, 0.051],
      [0.5, 0.049, 0.046],
      [0.92, 0.046, 0.043],
      [1.06, 0.041, 0.039],
      [1.13, 0.02, 0.02],
    ]);
    parts.push(weigh(metric(up, around(0.05, 0.047)), i * 3));
    const fo = sleeve(
      len.b,
      [
        [-0.08, 0.042, 0.04],
        [0.02, 0.046, 0.043],
        [0.25, 0.045, 0.041],
        [0.6, 0.041, 0.038],
        [0.78, 0.039, 0.0355],
        [0.79, 0.0375, 0.034],
        [0.97, 0.0372, 0.0336],
      ],
      { cuff: true },
    );
    parts.push(weigh(metric(fo, around(0.043, 0.04)), i * 3 + 1, { to: i * 3 + 2, from: len.b - 0.1, at: len.b - 0.035 }));
  }
  parts.push(weigh(torso(), 6));
  const arms = new THREE.SkinnedMesh(merge(parts), shirt);
  arms.add(...bones);
  for (const side of sides) cuff[side].position.y = len.b;
  arms.updateMatrixWorld(true);
  arms.bind(new THREE.Skeleton(bones));
  arms.castShadow = cast;
  arms.receiveShadow = cast;
  arms.frustumCulled = false;
  inside.add(arms);
  owned.push(arms.geometry, arms.skeleton);

  // ── the legs, still, in jeans ──
  // (under the dash, nothing they’d shade shows: they take shadows, cast none,
  // and so cost no draw in the light’s passes)
  const legs = new THREE.Mesh(merge([leg(-1), leg(1)]), jeans);
  legs.receiveShadow = cast;
  inside.add(legs);
  owned.push(legs.geometry);
  // the shoes on the floor under the dash, and the belt, in the cab’s own
  // materials (merged with it: no draw of their own)
  if (bin && M && roundedBox) {
    for (const sx of [-1, 1]) {
      const x = SEAT_X + sx * 0.125;
      bin.add(M.brown, roundedBox(0.1, 0.085, 0.27, 0.035), [x, 0.05, -0.42], [-0.04, sx * 0.08, 0]);
      bin.add(M.rubber, roundedBox(0.104, 0.022, 0.28, 0.008), [x, 0.011, -0.42], [0, sx * 0.08, 0]);
    }
    const X = new V3(1, 0, 0);
    const Z = new V3(0, 0, -1);
    bin.put(M.brown, loft([0.562, 0.58, 0.598].map((y) => ring(new V3(SEAT_X, y, 0.372), X, Z, 0.177, 0.135, { p: 2.4 })), { around: 24 }));
    bin.add(M.satin, roundedBox(0.05, 0.034, 0.012, 0.005), [SEAT_X, 0.58, 0.234], [0.12, 0, 0]);
  }

  // ── each frame ──
  const S = new V3();
  const W = new V3();
  const E = new V3();
  const back = new V3();
  const ref = new V3();
  const pole = new V3();
  const basis = new THREE.Matrix4();
  const X = new V3();
  const Y = new V3();
  const Z = new V3();
  // a bone at `from`, its length along +y to `to`, turned about that by `toward`
  const lay = (b, from, to, toward) => {
    Y.subVectors(to, from).normalize();
    Z.copy(toward).addScaledVector(Y, -toward.dot(Y)).normalize();
    X.crossVectors(Y, Z);
    basis.makeBasis(X, Y, Z);
    b.quaternion.setFromRotationMatrix(basis);
    b.position.copy(from);
  };
  // the knob, as the right hand takes it (in the wheel’s turning space)
  const knobAt = new V3();
  const knobAlong = new V3();
  const reachQ = new THREE.Quaternion();
  const reachP = new V3();
  const lift = new V3();
  const ONE = new V3(1, 1, 1);
  let squeeze = 0;
  let tapK = 0;
  return {
    len,
    update(dt, t, { grip = 0, push = 0, reach = 0, reduced = false } = {}) {
      frame();
      const still = reduced ? 0 : 1;
      // the squeeze, eased in; and now and then, the right hand’s first
      // finger taps the rim twice (not while it’s squeezing)
      squeeze += (grip - squeeze) * Math.min(1, dt * 6);
      const beat = (t % 9.5) / 9.5;
      const tap = still * (1 - squeeze) * (beat > 0.82 ? Math.max(0, Math.sin(((beat - 0.82) / 0.18) * Math.PI * 2)) : 0);
      tapK += (tap - tapK) * Math.min(1, dt * 14);
      hands.morphTargetInfluences[0] = squeeze;
      hands.morphTargetInfluences[1] = squeeze * (1 - reach);
      hands.morphTargetInfluences[2] = tapK * (1 - reach);
      // the right hand: on the rim, or off it to the shifter’s knob and back,
      // out round the rim’s edge on the way
      if (reach > 0 && knob && shifter) {
        knob.updateMatrix();
        shifter.updateMatrix();
        // (the knob in the wheel’s turning space: the wheel’s own frame, then back through the turn)
        m4.multiplyMatrices(wheel.matrix, shifter.matrix).multiply(knob.matrix).premultiply(fromCab);
        knobAt.setFromMatrixPosition(m4);
        knobAlong.set(-1, 0, 0).transformDirection(m4);
        S.copy(shoulder.right).applyMatrix4(fromCab);
        pole.copy(POLE.right).transformDirection(fromCab);
        const held = holdBar(false, knobAt, knobAlong, elbowFor(S, knobAt, len.a, len.b, pole, E), seen);
        const k = THREE.MathUtils.smootherstep(reach, 0, 1);
        reachQ.slerpQuaternions(pose.right.q, held.q, k);
        reachP.lerpVectors(pose.right.p, held.p, k);
        // (out past the rim and up off it, most at the middle of the move)
        lift.set(Math.cos(AT.right), Math.sin(AT.right), 0.9).multiplyScalar(0.07 * Math.sin(Math.PI * k));
        reachP.add(lift);
        grips.right.matrix.compose(reachP, reachQ, ONE);
      } else grips.right.matrix.compose(pose.right.p, pose.right.q, ONE);
      // the arms: a breath, pressed back as it pulls away
      const breath = still * Math.sin(t * 1.25);
      for (const side of sides) {
        const h = grips[side];
        S.copy(shoulder[side]);
        S.y += 0.004 * breath;
        S.z += 0.003 * breath + 0.022 * push;
        W.set(0, 0, 0).applyMatrix4(h.matrix).applyMatrix4(toCab);
        pole.copy(POLE[side]);
        elbowFor(S, W, len.a, len.b, pole, E);
        lay(upper[side], S, E, pole);
        // (the forearm turned halfway with the wrist: the back of the hand’s way, and the elbow’s)
        back.set(0, 0, 1).transformDirection(h.matrix).transformDirection(toCab);
        ref.copy(pole).lerp(back, 0.5);
        lay(fore[side], E, W, ref);
        // (the cuff on the wrist, as the hand’s turned)
        m4.multiplyMatrices(toCab, h.matrix);
        m4.decompose(cuff[side].position, cuff[side].quaternion, X);
      }
    },
    dispose() {
      hands.removeFromParent();
      for (const side of sides) grips[side].removeFromParent();
      arms.removeFromParent();
      legs.removeFromParent();
      for (const o of owned) o?.dispose?.();
    },
  };
}
