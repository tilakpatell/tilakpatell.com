// A hand closed round a hilt, made in the file: for a figure whose clips never
// move its fingers (the Seven Forms figures' 36 clips key 22 bones, none of
// them a finger), the fingers' rest rotations are what every clip shows. This
// turns each finger's joints, in the file, so the hand closes round a handle
// `across` wide laid diagonally over the palm (pinky end toward the wrist, as a
// sword is held), each finger wrapped until its skin touches the handle, and
// adds a node `grip` under the hand at the hilt's middle: +y along the hilt
// toward the blade (out past the thumb), +z from the palm toward the handle.
// The other hand, which holds nothing, is given a relaxed curl. The handle is
// laid on the palm by how thick the palm stands over its bones, the thinner of
// the two hands' for both (palmOf, below). The mesh is not touched; the skin's
// weights only by the roll bones below; the rest is rest rotations and the node.
//
//   node scripts/rig-hilt-grip.mjs in.glb out.glb [--hand Right] [--across 0.04]
//        [--hilt 0.28] [--relax 0.35] [--hand-below m] [--no-roll] [--json]
//   --hand-below: how far the hilt's middle stands past the hand's middle finger, toward the blade
//   (negative: the hand above the middle, as the upper hand of two)
//   --span: how far along the handle either way of the hand a finger's skin is fitted to it (default 0.08 m)
//
// And two roll bones down each forearm (`<forearm>Roll1`, half way, 40% of
// the hand's turn; `<forearm>Roll2`, near the wrist, 75%), the forearm's skin
// eased from the forearm onto each in turn, for src/lib/three/forearmRoll.js
// to turn each frame: the clips turn a hand over up to 158°, which pinches a
// wrist to a third of its girth when the whole turn is at the wrist.
//
//   FINGERS, CONTACT, GAP, DEPTH
//   handFrame(at, side) → { wrist, knuckles, d, a, n, thumbAgrees }   the palm's axes from joint positions; n out
//     of the palm by the hand's handedness (the right hand's a × d, the left's d × a, as lib/three/saberGrip.js's
//     handOf has it), never by where the thumb happens to lie: a rest pose's thumb can sit level with the palm,
//     or above it, and a flip by it would lay the handle behind the hand (thumbAgrees says whether the thumb's
//     side agreed; on both saber fighters it does)
//   wrapAngle(pivot, next, axisPoint, axisDir, radius, sign, max) → radians   one joint's turn
//   ROLLS, addRolls(doc, { rolls, from }) → [roll names]   the roll bones and their weights, in a gltf-transform document
//   clearanceOf(points, axisPoint, axisDir, radius, span) → { min, p50 } skin minus the handle's surface
//   ACROSS_LEAST, ROUND_LEAST, ROUND_ALL, PALM_MOST: the lines a hand round a hilt keeps (degrees)
//   wrapOf({ fingers, palmAt, n, axisPoint, axisDir }) → { across, round, palm }   how a hand lies round a handle,
//     pure: across, each finger's middle joint's least angle from the handle's line (a finger round the handle
//     stands across it; one along it, near 0, passes the gap check all the same); round, how far each finger
//     sweeps round the handle's line from its first joint to its tip (degrees, the turns between its joints
//     summed: a finger laid flat by the handle sweeps little, one closed round it most of a turn); palm, the
//     angle between the palm's normal
//     and the way from the palm to the handle's line. fingers: { name → [joint1, joint2, joint3, tip] }
//   wrapProblems(w) → string[]   what is wrong with it against the lines
//   checkClips(file, animFile, { frames }) → per clip: each finger's least and greatest clearance from the
//     handle hung on `grip`, and the wrist's twist about the forearm (deg, from the bind)
//   node scripts/rig-hilt-grip.mjs check out.glb figure.anim [--frames 12]
//
// Run on both saber fighters by scripts/saber-hands.mjs, which checks every key of every clip.

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseGlb as parse } from './lib/glb-three.mjs';
import { readAnim, sampleAnim } from '../src/lib/three/sevenFormsAnim.js';
import { rollForearms, rollsOf } from '../src/lib/three/forearmRoll.js';

export const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
export const CONTACT = 0.001; // m: the skin aimed for just off the handle
export const GAP = 0.008; // m: the most a finger may stand off it (the order's line)
export const DEPTH = 0.006; // m: the most it may sink in
// m past the handle's surface a finger's bone line may be fitted to: its skin's thickness, from a thin finger to a gloved one
export const RADIUS = Object.freeze([0.002, 0.03]);
const V = () => new THREE.Vector3();
// A finger round a handle stands nearer across its line than along it; each sweeps round it, and the four
// together most of a turn; the palm faces it. Read off the hands as made: the four fingers of the right
// hands (the order's pass) sweep 217° and 274° together, their little fingers 31° and 52° alone; the
// duelist's left hand on a handle laid on its sleeve swept 105°, its index 8° and its little finger 7°.
export const ACROSS_LEAST = 45;
export const ROUND_LEAST = 20;
export const ROUND_ALL = 180;
export const PALM_MOST = 45;

const deg = THREE.MathUtils.radToDeg;
export function wrapOf({ fingers, palmAt, n, axisPoint, axisDir }) {
  const u = axisDir.clone().normalize();
  const flat = (p) => {
    const w = V().subVectors(p, axisPoint);
    return w.addScaledVector(u, -w.dot(u));
  };
  const across = {};
  const round = {};
  for (const [name, joints] of Object.entries(fingers)) {
    const [, j2, j3] = joints;
    const seg = V().subVectors(j3, j2).normalize();
    across[name] = deg(Math.acos(Math.min(1, Math.abs(seg.dot(u)))));
    let sweep = 0;
    for (let k = 1; k < joints.length; k++) {
      const a = flat(joints[k - 1]);
      const b = flat(joints[k]);
      sweep += Math.atan2(V().crossVectors(a, b).dot(u), a.dot(b));
    }
    round[name] = Math.abs(deg(sweep));
  }
  // (the palm's way to the handle: from the palm to the nearest point of its line)
  const toLine = flat(palmAt).negate();
  const palm = toLine.lengthSq() > 1e-12 ? deg(n.angleTo(toLine)) : 0;
  return { across, round, palm };
}

export function wrapProblems(w) {
  const out = [];
  for (const [k, a] of Object.entries(w.across)) if (a < ACROSS_LEAST) out.push(`${k} ${a.toFixed(0)}° from the handle’s line (along it, not round it)`);
  const four = Object.entries(w.round).filter(([k]) => k !== 'Thumb');
  for (const [k, r] of four) if (r < ROUND_LEAST) out.push(`${k} sweeps ${r.toFixed(0)}° round the handle`);
  const all = four.reduce((sum, [, r]) => sum + r, 0);
  if (four.length && all < ROUND_ALL) out.push(`the fingers sweep ${all.toFixed(0)}° round the handle together`);
  if (w.palm > PALM_MOST) out.push(`palm ${w.palm.toFixed(0)}° off the handle`);
  return out;
}

// the palm's axes: d along the fingers, a across from pinky to index, n out of the palm
export function handFrame({ wrist, index, middle, ring, pinky, thumbTip }, side = 'Right') {
  const knuckles = V().add(index).add(middle).add(ring).add(pinky).multiplyScalar(0.25);
  const d = V().subVectors(knuckles, wrist).normalize();
  const a = V().subVectors(index, pinky);
  a.addScaledVector(d, -a.dot(d)).normalize();
  const n = side === 'Left' ? V().crossVectors(d, a).normalize() : V().crossVectors(a, d).normalize();
  const thumbAgrees = thumbTip ? V().subVectors(thumbTip, wrist).dot(n) >= 0 : null;
  return { wrist: wrist.clone(), knuckles, d, a, n, thumbAgrees };
}

// distance of p from the line (o, u)
const radial = (p, o, u) => {
  const w = V().subVectors(p, o);
  return w.addScaledVector(u, -w.dot(u)).length();
};

// the turn about axisDir, through the pivot, that sets `next` on the circle of `radius` round
// the handle: the first crossing from 0 toward `sign` within max, else the closest
export function wrapAngle(pivot, next, axisPoint, axisDir, radius, sign = 1, max = Math.PI * 0.6) {
  const at = (ang) =>
    radial(
      V()
        .subVectors(next, pivot)
        .applyAxisAngle(axisDir, ang * sign)
        .add(pivot),
      axisPoint,
      axisDir,
    ) - radius;
  const steps = 180;
  let prev = at(0),
    best = 0,
    bestErr = Math.abs(prev);
  for (let k = 1; k <= steps; k++) {
    const ang = (max * k) / steps;
    const e = at(ang);
    if (Math.abs(e) < bestErr) {
      best = ang;
      bestErr = Math.abs(e);
    }
    if (prev > 0 && e <= 0) {
      let lo = (max * (k - 1)) / steps,
        hi = ang;
      for (let i = 0; i < 30; i++) {
        const m = (lo + hi) / 2;
        if (at(m) > 0) lo = m;
        else hi = m;
      }
      return ((lo + hi) / 2) * sign;
    }
    prev = e;
  }
  return best * sign;
}

// the skin's clearance from the handle's surface, over the part of the handle the hand spans
export function clearanceOf(points, axisPoint, axisDir, radius, span = Infinity) {
  const c = [];
  for (const p of points) {
    const w = V().subVectors(p, axisPoint);
    if (Math.abs(w.dot(axisDir)) > span) continue;
    c.push(radial(p, axisPoint, axisDir) - radius);
  }
  c.sort((x, y) => x - y);
  return {
    min: c.length ? c[0] : null,
    p50: c.length ? c[c.length >> 1] : null,
    n: c.length,
  };
}

// turn bone b about a world axis through its own head, by ang
function turnWorld(b, axis, ang) {
  const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
  const local = axis.clone().applyQuaternion(pq.clone().invert());
  b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local, ang));
  b.updateMatrixWorld(true);
}

const pos = (b) => b.getWorldPosition(V());

// every skinned vertex at the current pose, with how much each named bone carries it
function skinOf(scene, want) {
  const out = [];
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry,
      si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight;
    for (let i = 0; i < g.attributes.position.count; i++) {
      let w = 0,
        top = null,
        topW = 0;
      for (let j = 0; j < 4; j++) {
        const bn = o.skeleton.bones[si.getComponent(i, j)],
          x = sw.getComponent(i, j);
        if (bn && want(bn.name)) w += x;
        if (x > topW) {
          topW = x;
          top = bn?.name;
        }
      }
      if (w < 0.5) continue;
      out.push({
        p: o.getVertexPosition(i, V()).applyMatrix4(o.matrixWorld),
        bone: top,
      });
    }
  });
  return out;
}

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// rolls: [where down the forearm (0 the elbow, 1 the wrist), the share of the hand's turn it takes];
// the forearm's skin passes from the forearm (at `from`) to each roll in turn, a hat a bone
export const ROLLS = [
  [0.5, 0.4],
  [0.85, 0.75],
];

export function addRolls(doc, { rolls = ROLLS, from = 0.15 } = {}) {
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices();
  const mats = joints.map((_, i) => new THREE.Matrix4().fromArray(ibm.getElement(i, [])));
  const bare = (n) => n.replace(/^mixamorig:?/, '');
  const at = (name) => joints.findIndex((j) => bare(j.getName()) === name);
  const made = [];
  for (const side of ['Left', 'Right']) {
    const fi = at(`${side}ForeArm`),
      hi = at(`${side}Hand`);
    if (fi < 0 || hi < 0 || at(`${side}ForeArmRoll1`) >= 0) continue;
    const fore = joints[fi],
      hand = joints[hi];
    const t = hand.getTranslation();
    // the stops along the forearm: the forearm itself, then each roll
    const stops = [{ s: from, index: fi }];
    rolls.forEach(([where, share], k) => {
      const node = doc
        .createNode(fore.getName().replace(/ForeArm$/, `ForeArmRoll${k + 1}`))
        .setTranslation([t[0] * where, t[1] * where, t[2] * where])
        .setExtras({
          roll: { hand: hand.getName(), share, bind: hand.getRotation() },
        });
      fore.addChild(node);
      skin.addJoint(node);
      // its bind: the forearm's, that far toward the hand
      mats.push(new THREE.Matrix4().makeTranslation(-t[0] * where, -t[1] * where, -t[2] * where).multiply(mats[fi]));
      stops.push({ s: where, index: mats.length - 1 });
      made.push(node.getName());
    });
    const elbow = new THREE.Vector3().setFromMatrixPosition(mats[fi].clone().invert());
    const wrist = new THREE.Vector3().setFromMatrixPosition(mats[hi].clone().invert());
    const along = new THREE.Vector3().subVectors(wrist, elbow);
    const len2 = along.lengthSq();
    const p = new THREE.Vector3();
    // a vertex at s down the forearm: its forearm weight shared between the two stops either side
    const shares = (x) => {
      if (x <= stops[0].s) return [[stops[0].index, 1]];
      for (let k = 0; k < stops.length - 1; k++) {
        const a = stops[k],
          b = stops[k + 1];
        if (x <= b.s) {
          const u = smooth(a.s, b.s, x);
          return [
            [a.index, 1 - u],
            [b.index, u],
          ];
        }
      }
      return [[stops[stops.length - 1].index, 1]];
    };
    for (const mesh of root.listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const J = prim.getAttribute('JOINTS_0'),
          W = prim.getAttribute('WEIGHTS_0'),
          P = prim.getAttribute('POSITION');
        if (!J || !W) continue;
        const j = [],
          w = [],
          q = [];
        for (let i = 0; i < J.getCount(); i++) {
          J.getElement(i, j);
          W.getElement(i, w);
          const k = j.findIndex((x, n) => x === fi && w[n] > 0);
          if (k < 0) continue;
          p.fromArray(P.getElement(i, q));
          const parts = shares(p.sub(elbow).dot(along) / len2).filter(([, u]) => u > 1e-4);
          if (parts.length === 1 && parts[0][0] === fi) continue;
          // the influences, the forearm's split, the four heaviest kept
          const inf = new Map();
          for (let n = 0; n < 4; n++) if (w[n] > 0 && n !== k) inf.set(j[n], (inf.get(j[n]) ?? 0) + w[n]);
          for (const [bone, u] of parts) inf.set(bone, (inf.get(bone) ?? 0) + w[k] * u);
          const top = [...inf].sort((x, y) => y[1] - x[1]).slice(0, 4);
          const sum = top.reduce((acc, [, u]) => acc + u, 0);
          for (let n = 0; n < 4; n++) {
            j[n] = top[n]?.[0] ?? 0;
            w[n] = top[n] ? top[n][1] / sum : 0;
          }
          J.setElement(i, j);
          W.setElement(i, w);
        }
      }
  }
  const arr = new Float32Array(mats.length * 16);
  mats.forEach((m, i) => arr.set(m.elements, i * 16));
  ibm.setArray(arr);
  return made;
}

export async function gripFile(
  input,
  output,
  { hand = 'Right', across = 0.04, hilt = 0.28, relax = 0.35, handBelow = null, span = 0.08, roll = true, rollOpts = {} } = {},
) {
  const g = await parse(input);
  const scene = g.scene;
  scene.updateMatrixWorld(true);
  const by = new Map();
  scene.traverse((o) => o.isBone && by.set(o.name.replace(/^mixamorig:?/, ''), o));
  const R = across / 2;
  const report = { hand, across, hilt, fingers: {} };
  const turns = new Map(); // bare bone name → its new local quaternion

  // the palm's frame and how thick it stands over its bones (the skin the hand carries, toward n, near the
  // middle of the palm): each hand's own, then the thinner of the two for both, as the two hands are each
  // other's mirror. The thicker has something more over it (the duelist's left palm carries 51 mm of skin
  // where its right carries 38: a fold of its sleeve), and a handle laid on that stood so far off the palm
  // that its index and little finger closed short of it, lying by the hilt rather than round it.
  const palmOf = (side) => {
    const j = (n) => by.get(`${side}Hand${n}`);
    const f = handFrame(
      { wrist: pos(by.get(`${side}Hand`)), index: pos(j('Index1')), middle: pos(j('Middle1')), ring: pos(j('Ring1')), pinky: pos(j('Pinky1')), thumbTip: pos(j('Thumb4')) },
      side,
    );
    const palmLen = f.knuckles.distanceTo(f.wrist);
    const P = V().copy(f.knuckles).addScaledVector(f.d, -0.3 * palmLen);
    let thick = 0;
    for (const { p } of skinOf(scene, (n) => n === `mixamorig${side}Hand` || n === `mixamorig:${side}Hand`)) {
      const w = V().subVectors(p, P);
      if (Math.abs(w.dot(f.d)) < 0.25 * palmLen && Math.abs(w.dot(f.a)) < 0.03) thick = Math.max(thick, w.dot(f.n));
    }
    return { f, P, palmLen, thick };
  };
  const palms = { Right: palmOf('Right'), Left: palmOf('Left') };
  const thick = Math.min(palms.Right.thick, palms.Left.thick);
  report.palms = { Right: +palms.Right.thick.toFixed(4), Left: +palms.Left.thick.toFixed(4), used: +thick.toFixed(4) };

  const closeHand = (side, scale) => {
    const j = (n) => by.get(`${side}Hand${n}`);
    const { f, P } = palms[side];
    // the handle: diagonal across the palm, from the heel under the pinky to the index's root
    const h = V().copy(f.a).addScaledVector(f.d, 0.36).normalize();
    const C = V()
      .copy(P)
      .addScaledVector(f.n, thick + R);
    const sign = (pivot, next) => {
      // the turn about h that brings the finger toward the palm side
      const t = V().subVectors(next, pivot).applyAxisAngle(h, 0.1).add(pivot);
      return V().subVectors(t, next).dot(f.n) > 0 ? 1 : -1;
    };
    const fingerSkin = (name) => skinOf(scene, (n) => n.replace(/^mixamorig:?/, '').startsWith(`${side}Hand${name}`));
    const wrap = (name, radius) => {
      for (let k = 1; k <= 3; k++) {
        const b = j(`${name}${k}`),
          nx = j(`${name}${k + 1}`);
        if (!b || !nx) continue;
        const pv = pos(b),
          nv = pos(nx);
        const ang = wrapAngle(pv, nv, C, h, radius, sign(pv, nv), Math.PI * (k === 1 ? 0.5 : 0.6));
        turnWorld(b, h, ang * scale);
      }
    };
    const save = (name) => {
      for (let k = 1; k <= 3; k++) {
        const b = j(`${name}${k}`);
        if (b) turns.set(`${side}Hand${name}${k}`, b.quaternion.clone());
      }
    };
    const rest = (name) => {
      for (let k = 1; k <= 3; k++) {
        const b = j(`${name}${k}`);
        if (b) {
          b.quaternion.copy(b.userData.rest);
          b.updateMatrixWorld(true);
        }
      }
    };
    for (const name of [...FINGERS, 'Thumb'])
      for (let k = 1; k <= 3; k++) {
        const b = j(`${name}${k}`);
        if (b) b.userData.rest = b.quaternion.clone();
      }

    const out = {};
    for (const name of [...FINGERS, 'Thumb']) {
      // the bone line's radius, fitted so the finger's skin just meets the handle: never inside the handle,
      // nor further out than a finger is thick (a finger short of the handle is reported, not chased below 0)
      let radius = R + 0.009;
      let c = null;
      for (let it = 0; it < 6; it++) {
        rest(name);
        wrap(name, radius);
        if (scale < 1) break;
        // fitted on the skin the finger's outer joints carry: the root's skin does not move with the curl
        const skin = fingerSkin(name);
        c = clearanceOf(
          skin.filter((x) => /[23]$/.test(x.bone ?? '')).map((x) => x.p),
          C,
          h,
          R,
          span,
        );
        const whole = clearanceOf(
          skin.map((x) => x.p),
          C,
          h,
          R,
          span,
        );
        if (whole.min !== null && whole.min < c.min) c = { ...c, root: whole.min };
        if (c.min === null) break;
        const err = c.min - CONTACT;
        if (Math.abs(err) < 0.0005) break;
        radius = Math.min(R + RADIUS[1], Math.max(R + RADIUS[0], radius - err));
      }
      save(name);
      out[name] = c && {
        min: +c.min.toFixed(4),
        p50: +c.p50.toFixed(4),
        ...(c.root !== undefined && { root: +c.root.toFixed(4) }),
        radius: +radius.toFixed(4),
      };
    }
    // the gap: the most any finger stands off the handle on its palm side
    return { frame: f, h, C, out };
  };

  const held = closeHand(hand, 1);
  const other = hand === 'Right' ? 'Left' : 'Right';
  closeHand(other, relax);
  report.fingers = held.out;

  // the grip node: at the hilt's middle, the hand round its lower half (its middle finger 0.07 m
  // below the middle on a 0.28 m hilt), in the hand bone's own frame
  const handBone = by.get(`${hand}Hand`);
  const mid = V()
    .copy(held.C)
    .addScaledVector(held.h, handBelow ?? hilt / 2 - 0.07);
  const zAxis = V().copy(held.frame.n);
  zAxis.addScaledVector(held.h, -zAxis.dot(held.h)).normalize();
  const xAxis = V().crossVectors(held.h, zAxis).normalize();
  const world = new THREE.Matrix4().makeBasis(xAxis, held.h, zAxis).setPosition(mid);
  const local = handBone.matrixWorld.clone().invert().multiply(world);
  const t = V(),
    q = new THREE.Quaternion(),
    s = V();
  local.decompose(t, q, s);
  report.grip = {
    at: mid.toArray().map((x) => +x.toFixed(4)),
    parent: handBone.name,
  };

  // write: the same file, each finger's new rest rotation, and the node
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(input);
  const root = doc.getRoot();
  const bare = (n) => n.replace(/^mixamorig:?/, '');
  let parentNode = null;
  for (const node of root.listNodes()) {
    const b = bare(node.getName());
    if (turns.has(b)) {
      const r = turns.get(b);
      node.setRotation([r.x, r.y, r.z, r.w]);
    }
    if (b === `${hand}Hand`) parentNode = node;
  }
  const old = root.listNodes().find((n) => n.getName() === 'grip');
  if (old) old.dispose();
  // in the hand's own frame, scaled back to metres: a hilt hung on it is drawn at its true size
  const grip = doc
    .createNode('grip')
    .setTranslation([t.x, t.y, t.z])
    .setRotation([q.x, q.y, q.z, q.w])
    .setScale([s.x, s.y, s.z])
    .setExtras({
      hilt: {
        across,
        length: hilt,
        handBelowMiddle: +(handBelow ?? hilt / 2 - 0.07).toFixed(4),
        note: '+y along the hilt toward the blade; +z from the palm toward the handle',
      },
    });
  parentNode.addChild(grip);
  if (roll) report.rolls = addRolls(doc, rollOpts);
  await io.write(output, doc);
  return report;
}

// every clip of a Seven Forms figure, sampled as the game samples it: does the hand stay on the handle?
export async function checkClips(file, animFile, { frames = 12, across = 0.04, length = 0.28 } = {}) {
  const { readFileSync } = await import('node:fs');
  const anim = readAnim(new Uint8Array(readFileSync(animFile)));
  const g = await parse(file);
  const by = new Map();
  g.scene.traverse((o) => o.isBone && by.set(o.name.replace(/^mixamorig:?/, ''), o));
  const grip = g.scene.getObjectByName('grip');
  const bones = anim.bones.map((n) => by.get(n));
  const R = across / 2;
  const fore = by.get('RightForeArm'),
    hand = by.get('RightHand');
  g.scene.updateMatrixWorld(true);
  // the wrist's twist: the hand's turn about the forearm's long axis, against the bind's
  const twistOf = () => {
    const rel = fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hand.getWorldQuaternion(new THREE.Quaternion()));
    const ax = hand.position.clone().normalize();
    const p = new THREE.Vector3(rel.x, rel.y, rel.z);
    const tw = new THREE.Quaternion().set(...ax.multiplyScalar(p.dot(ax)).toArray(), rel.w).normalize();
    return THREE.MathUtils.radToDeg(2 * Math.atan2(new THREE.Vector3(tw.x, tw.y, tw.z).length(), Math.abs(tw.w)));
  };
  const rolls = rollsOf(g.scene);
  const bindTwist = twistOf();
  // the wrist's girth: skin within 3 cm of the wrist joint along the forearm, its mean distance from
  // the forearm's line, as a share of the bind's (a candy wrapper pinches it)
  const ring = [];
  {
    const w0 = hand.getWorldPosition(V()),
      e0 = fore.getWorldPosition(V()),
      ax = V().subVectors(w0, e0).normalize();
    g.scene.traverse((m) => {
      if (!m.isSkinnedMesh) return;
      for (let i = 0; i < m.geometry.attributes.position.count; i++) {
        const p = m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld);
        const along = V().subVectors(p, w0).dot(ax);
        if (Math.abs(along) < 0.03 && radial(p, w0, ax) < 0.07) ring.push([m, i]);
      }
    });
  }
  const girth = () => {
    const w0 = hand.getWorldPosition(V()),
      e0 = fore.getWorldPosition(V()),
      ax = V().subVectors(w0, e0).normalize();
    let sum = 0;
    for (const [m, i] of ring) sum += radial(m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld), w0, ax);
    return sum / Math.max(ring.length, 1);
  };
  const bindGirth = girth();
  const rows = [];
  for (const clip of Object.values(anim.clips)) {
    const row = {
      clip: clip.name,
      fingers: {},
      twist: 0,
      twistAt: 0,
      girth: 1,
      girthAt: 0,
    };
    for (let f = 0; f < frames; f++) {
      const s = sampleAnim(anim, clip, (clip.dur * f) / (frames - 1));
      bones.forEach((b, i) => b && b.quaternion.set(s.q[i * 4], s.q[i * 4 + 1], s.q[i * 4 + 2], s.q[i * 4 + 3]));
      by.get('Hips').position.y = s.hip[1];
      rollForearms(rolls);
      g.scene.updateMatrixWorld(true);
      const o = grip.getWorldPosition(V()),
        u = new THREE.Vector3(0, 1, 0).applyQuaternion(grip.getWorldQuaternion(new THREE.Quaternion()));
      for (const name of [...FINGERS, 'Thumb']) {
        const pts = skinOf(g.scene, (n) => n.replace(/^mixamorig:?/, '').startsWith(`RightHand${name}`));
        const all = clearanceOf(
          pts.map((x) => x.p),
          o,
          u,
          R,
          length / 2,
        );
        const tip = clearanceOf(
          pts.filter((x) => /[23]$/.test(x.bone ?? '')).map((x) => x.p),
          o,
          u,
          R,
          length / 2,
        );
        const w = (row.fingers[name] ??= { depth: 0, gap: 0 });
        if (all.min !== null) w.depth = Math.max(w.depth, -all.min);
        if (tip.min !== null) w.gap = Math.max(w.gap, tip.min);
      }
      const tw = Math.abs(twistOf() - bindTwist);
      if (tw > row.twist) {
        row.twist = tw;
        row.twistAt = +((clip.dur * f) / (frames - 1)).toFixed(2);
      }
      const gr = girth() / bindGirth;
      if (gr < row.girth) {
        row.girth = gr;
        row.girthAt = +((clip.dur * f) / (frames - 1)).toFixed(2);
      }
    }
    rows.push(row);
  }
  rows.rolls = rolls.length;
  return rows;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const args = process.argv.slice(2);
  const flag = (k, d) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const [input, output, third] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  if (input === 'check') {
    const rows = await checkClips(output, third, {
      frames: +flag('frames', 12),
    });
    let worst = { depth: 0, gap: 0, twist: 0, girth: 1 };
    for (const r of rows) {
      const f = Object.entries(r.fingers)
        .map(([k, v]) => `${k} ${(v.gap * 1000).toFixed(1)}/${(v.depth * 1000).toFixed(1)}`)
        .join('  ');
      console.log(
        `${r.clip.padEnd(28)} twist ${r.twist.toFixed(0).padStart(3)}° @${r.twistAt}s  wrist ${(r.girth * 100).toFixed(0)}% @${r.girthAt}s  gap/depth mm: ${f}`,
      );
      for (const v of Object.values(r.fingers)) {
        worst.depth = Math.max(worst.depth, v.depth);
        worst.gap = Math.max(worst.gap, v.gap);
      }
      worst.twist = Math.max(worst.twist, r.twist);
      worst.girth = Math.min(worst.girth, r.girth);
    }
    console.log(
      `worst: gap ${(worst.gap * 1000).toFixed(1)} mm (line ${GAP * 1000}), depth ${(worst.depth * 1000).toFixed(1)} mm (line ${DEPTH * 1000}), wrist twist ${worst.twist.toFixed(0)}°, wrist girth at least ${(worst.girth * 100).toFixed(0)}% of the bind's`,
    );
    process.exit(0);
  }
  const r = await gripFile(input, output, {
    hand: flag('hand', 'Right'),
    across: +flag('across', 0.04),
    hilt: +flag('hilt', 0.28),
    relax: +flag('relax', 0.35),
    handBelow: flag('hand-below') === undefined ? null : +flag('hand-below'),
    span: +flag('span', 0.08),
    roll: !args.includes('--no-roll'),
    rollOpts: {},
  });
  if (args.includes('--json')) writeFileSync(output.replace(/\.glb$/, '.grip.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1));
}
