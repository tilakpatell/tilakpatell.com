// The two saber fighters' hands on the hilt: Vader and the duelist
// (public/models/seven-forms/), whose 36 clips key 22 bones and no finger.
//
// The right hand holds the hilt in every clip: rig-hilt-grip.mjs closes its
// fingers in the file round a 0.04 m handle, on the clamp of a 0.29 m hilt (its
// middle finger 140 mm from the pommel, so a second hand fits below on the grips:
// scripts/blender/saber-hilts.py),
// adds the node `grip` at the hilt's middle (+y toward the blade, +z from the
// palm toward the handle) and two roll bones down each forearm.
//
// The left hand is put on the hilt below it wherever the clip already brings
// the two hands together: no clip as recorded puts the left palm within 8 cm
// of the hilt, so each frame a two-bone reach (upper arm, forearm, keeping the
// recorded elbow's side) moves the left wrist to where it holds the hilt, its
// fingers closed as the right's are. How much of that reach a frame takes
// goes by how far the recorded wrist stands from the hold: all of it within
// REACH[0], none past REACH[1], and never on or off faster than RAMP. A frame
// whose hold is out of the arm's reach, or would bend the wrist past BEND,
// keeps the recorded arm and a relaxed hand.
//
// All of it is keys in the `.anim` (lib/three/sevenFormsAnim.js reads bones by
// name): the three left arm bones are rewritten where the hand goes on, and
// the left fingers (15) and the four roll bones are added as bones of their
// own, so every clip plays it with no code. The right hand needs no keys: its
// fingers are closed in the file.
//
//   node scripts/saber-hands.mjs make <vader|duelist> [--from dir] [--to dir]
//     from dir (default public/models/seven-forms): <name>.glb and <name>.anim as published;
//     writes <name>.glb and <name>.anim to the to dir (default: the same) and prints each clip's
//     second-hand spans
//   node scripts/saber-hands.mjs check <name> [--dir d] [--json out.json]
//     every key of every clip: each finger of each hand on the hilt, its gap (the most a finger's
//     outer joints stand off the hilt's surface) and its depth (the most its skin goes in), against
//     the order's GAP (8 mm) and DEPTH (6 mm); and how each hand lies round the hilt (rig-hilt-grip's wrapOf:
//     each finger across the hilt's line, not along it, the four sweeping round it, the palm toward it); the
//     left hand only on the keys where it holds
//
//   HILT, ACROSS, UPPER, LOWER, REACH, RAMP, BEND
//   LONG, HOLD, TURNS, TURN_MOST
//   smoothstep(a, b, x), weights(raw, fps, ramp, hold) → per-key share of the reach: runs that never hold
//     for `hold` dropped, then slope-limited (pure)
//   twoBone(A, B, C, T) → the elbow's new place: A shoulder, B elbow, C wrist, T the wrist's target (pure)
//   writeAnim({ fps, bones, clips }) → Uint8Array, the format readAnim reads (pure)
//   align(prev, q) → q on prev's side of the sphere, so a key-to-key lerp takes the short way (pure)

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { parseGlb as parse } from './lib/glb-three.mjs';
import { readAnim } from '../src/lib/three/sevenFormsAnim.js';
import { rollForearms, rollsOf } from '../src/lib/three/forearmRoll.js';
import { handFrame, wrapOf, wrapProblems } from './rig-hilt-grip.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const HILT = 0.29; // m, the hilt's length (the order: 0.28 to 0.30)
export const ACROSS = 0.04; // m, the handle's width
export const UPPER = 0.005; // m: the hilt's middle this far past the right hand's middle finger (on the clamp, 140 mm from the pommel)
export const LOWER = 0.09; // m: the hilt's middle this far past the left hand's middle finger (on the grips, 55 mm from the pommel)
export const SPAN = 0.15; // m either way of a hand that its fingers are fitted to the handle over (a wrapped index reaches 10 cm along)
export const REACH = Object.freeze([0.2, 0.35]); // m from the recorded wrist to the hold
// the clips recorded with a long two-handed weapon, the left hand far down its handle: a hilt is held
// in both hands through them, so the reach goes further
export const LONG = Object.freeze({ Heavy_Hammer_Swing: [0.6, 0.8], Charged_Ground_Slam: [0.9, 1.1] });
export const HOLD = 0.25; // s: a hold shorter than this is not taken (a hand touching the hilt for a moment)
export const RAMP = 0.12; // s
export const BEND = 60; // degrees, the most the wrist may bend off the forearm's line
export const TURNS = 25; // the left hand's turns about the hilt tried each key, from -TURN_MOST to +TURN_MOST
// degrees: the most the left hand turns about the hilt from the right's (0: both palms on the one side of the handle,
// as two hands hold a two-handed hilt, knuckles over knuckles). A turn round the far side of the handle bends the
// wrist least on some keys and lays the left palm opposite the right's, a grip no one holds a sword in.
export const TURN_MOST = 60;
export const GAP = 0.008;
export const ON = 0.03; // m: a palm this near the hilt's surface is on it
export const DEPTH = 0.006;
export const DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
export const LEFT_FINGERS = DIGITS.flatMap((d) => [1, 2, 3].map((k) => `LeftHand${d}${k}`));
export const ROLLS = ['LeftForeArmRoll1', 'LeftForeArmRoll2', 'RightForeArmRoll1', 'RightForeArmRoll2'];

export const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// each key's share of the reach, never rising or falling faster than a whole one in `ramp` seconds:
// a share is only ever lowered, so a hold stays where the raw one is whole and long enough
export function weights(raw, fps, ramp = RAMP, hold = HOLD) {
  const r = 1 / Math.max(1, ramp * fps);
  const w = Array.from(raw);
  // each run of keys that reach at all, dropped whole unless it holds fully for `hold` seconds
  for (let i = 0; i < w.length;) {
    if (!(w[i] > 0)) {
      i++;
      continue;
    }
    let j = i,
      full = 0,
      most = 0;
    for (; j < w.length && w[j] > 0; j++) {
      full = w[j] >= 0.999 ? full + 1 : 0;
      most = Math.max(most, full);
    }
    if (most < hold * fps) for (let k = i; k < j; k++) w[k] = 0;
    i = j;
  }
  for (let i = 1; i < w.length; i++) w[i] = Math.min(w[i], w[i - 1] + r);
  for (let i = w.length - 2; i >= 0; i--) w[i] = Math.min(w[i], w[i + 1] + r);
  return w;
}

// the elbow's new place for a wrist at T, its upper arm and forearm the lengths they are, on the side
// of the shoulder-to-target line the elbow is on now; [x, y, z] arrays, the target pulled in to reach
export function twoBone(A, B, C, T) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const len = (p) => Math.sqrt(dot(p, p));
  const l1 = len(sub(B, A)),
    l2 = len(sub(C, B));
  const at = sub(T, A);
  const d = Math.min(Math.max(len(at), Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const u = at.map((x) => x / (len(at) || 1));
  const e = sub(B, A);
  let v = e.map((x, i) => x - u[i] * dot(e, u));
  if (len(v) < 1e-6) v = [0, -1, 0].map((x, i) => x - u[i] * -u[1]);
  v = v.map((x) => x / (len(v) || 1));
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  return A.map((a, i) => a + l1 * (cos * u[i] + sin * v[i]));
}

export const align = (prev, q) => (prev && prev[0] * q[0] + prev[1] * q[1] + prev[2] * q[2] + prev[3] * q[3] < 0 ? q.map((x) => -x) : q);

// the `.anim` format (lib/three/sevenFormsAnim.js): "ANIM", u32 header length, the JSON header padded
// with spaces to a 4-byte boundary, then each clip's hp (n×3 f32), root (n×2 f32) and q (n×bones×4 i16);
// a clip's `left`, when it has one, is the keys [first, last] over which the left hand holds the hilt
export function writeAnim({ fps, bones, clips }) {
  const pad = (x) => (x + 3) & ~3;
  let off = 0;
  const metas = [];
  for (const c of clips) {
    const m = { name: c.name, dur: c.dur, n: c.n, hp: 0, root: 0, q: 0, end: c.end };
    if (c.left) m.left = c.left;
    m.hp = off;
    off = pad(off + c.n * 3 * 4);
    m.root = off;
    off = pad(off + c.n * 2 * 4);
    m.q = off;
    off = pad(off + c.n * bones.length * 4 * 2);
    metas.push(m);
  }
  let json = JSON.stringify({ fps, bones, clips: metas });
  while ((8 + Buffer.byteLength(json)) % 4) json += ' ';
  const head = new TextEncoder().encode(json);
  const out = new Uint8Array(8 + head.length + off);
  const view = new DataView(out.buffer);
  out.set(new TextEncoder().encode('ANIM'), 0);
  view.setUint32(4, head.length, true);
  out.set(head, 8);
  const base = 8 + head.length;
  clips.forEach((c, k) => {
    const m = metas[k];
    out.set(new Uint8Array(Float32Array.from(c.hp).buffer), base + m.hp);
    out.set(new Uint8Array(Float32Array.from(c.root).buffer), base + m.root);
    out.set(new Uint8Array(Int16Array.from(c.q).buffer), base + m.q);
  });
  return out;
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const bare = (n) => n.replace(/^mixamorig:?/, '');

async function boneMap(file) {
  const g = await parse(file);
  const by = new Map();
  g.scene.traverse((o) => o.isBone && by.set(bare(o.name), o));
  g.scene.updateMatrixWorld(true);
  return { g, by };
}

// the left hand closed on the hilt: its fingers' rotations and its `grip` (the hilt's middle) in its own frame
async function leftHold(glbIn, dir) {
  const { gripFile } = await import('./rig-hilt-grip.mjs');
  const out = join(dir, 'left.glb');
  const report = await gripFile(glbIn, out, { hand: 'Left', hilt: HILT, across: ACROSS, handBelow: LOWER, span: SPAN, roll: false });
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(out);
  const fingers = new Map();
  let grip = null;
  for (const node of doc.getRoot().listNodes()) {
    if (LEFT_FINGERS.includes(bare(node.getName()))) fingers.set(bare(node.getName()), Q().fromArray(node.getRotation()));
    if (node.getName() === 'grip') {
      grip = new THREE.Matrix4().compose(V().fromArray(node.getTranslation()), Q().fromArray(node.getRotation()), V().fromArray(node.getScale()));
    }
  }
  return { fingers, grip, report };
}

export async function make(name, { from = join(ROOT, 'public/models/seven-forms'), to = from, log = console.log } = {}) {
  const { gripFile } = await import('./rig-hilt-grip.mjs');
  const tmp = mkdtempSync(join(tmpdir(), 'saber-hands-'));
  const glbIn = join(from, `${name}.glb`),
    animIn = join(from, `${name}.anim`);
  const anim = readAnim(new Uint8Array(readFileSync(animIn)));
  const glbOut = join(tmp, `${name}.glb`);
  const right = await gripFile(glbIn, glbOut, { hand: 'Right', hilt: HILT, across: ACROSS, handBelow: UPPER, span: SPAN });
  const left = await leftHold(glbIn, tmp);

  const { g, by } = await boneMap(glbOut);
  const grip = g.scene.getObjectByName('grip');
  const rolls = rollsOf(g.scene);
  const relaxed = new Map(LEFT_FINGERS.map((n) => [n, by.get(n).quaternion.clone()]));
  const gripInv = left.grip.clone().invert();
  const arm = ['LeftArm', 'LeftForeArm', 'LeftHand'].map((n) => by.get(n));
  const bones = [...anim.bones, ...LEFT_FINGERS, ...ROLLS];
  const nb0 = anim.bones.length,
    nb = bones.length;
  const index = Object.fromEntries(anim.bones.map((n, i) => [n, i]));
  const report = { name, right: right.fingers, left: left.report.fingers, grip: right.grip, clips: {} };
  const clips = [];

  const pose = (clip, i) => {
    anim.bones.forEach((n, b) => {
      const at = (i * nb0 + b) * 4;
      by.get(n)
        .quaternion.set(clip.q[at], clip.q[at + 1], clip.q[at + 2], clip.q[at + 3])
        .normalize();
    });
    by.get('Hips').position.y = clip.hp[i * 3 + 1];
    for (const [n, q] of relaxed) by.get(n).quaternion.copy(q);
    g.scene.updateMatrixWorld(true);
  };
  const setWorld = (bone, q) => {
    bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert().multiply(q));
    bone.updateMatrixWorld(true);
  };

  for (const clip of Object.values(anim.clips)) {
    const raw = new Float32Array(clip.n),
      ik = [];
    let lastTurn = null;
    for (let i = 0; i < clip.n; i++) {
      pose(clip, i);
      const [A, B, C] = arm.map((b) => b.getWorldPosition(V()));
      const recorded = arm.map((b) => b.quaternion.clone());
      const reach = A.distanceTo(B) + B.distanceTo(C);
      // the left hand's turn about the hilt against the right's is the arm's to choose, within TURN_MOST: each of TURNS
      // tried, the one that bends the wrist least kept (a turn far from the last key's costs a little)
      let best = null;
      for (let k = 0; k < TURNS; k++) {
        const turn = THREE.MathUtils.degToRad(TURN_MOST) * ((2 * k) / (TURNS - 1) - 1);
        arm.forEach((b, n) => b.quaternion.copy(recorded[n]));
        arm[0].updateMatrixWorld(true);
        const target = grip.matrixWorld.clone().multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(gripInv);
        const T = V(),
          Qt = Q();
        target.decompose(T, Qt, V());
        const elbow = V().fromArray(twoBone(A.toArray(), B.toArray(), C.toArray(), T.toArray()));
        setWorld(
          arm[0],
          Q().setFromUnitVectors(V().subVectors(B, A).normalize(), V().subVectors(elbow, A).normalize()).multiply(arm[0].getWorldQuaternion(Q())),
        );
        const C2 = arm[2].getWorldPosition(V());
        setWorld(
          arm[1],
          Q().setFromUnitVectors(V().subVectors(C2, elbow).normalize(), V().subVectors(T, elbow).normalize()).multiply(arm[1].getWorldQuaternion(Q())),
        );
        setWorld(arm[2], Qt);
        // the wrist's bend: the forearm's line against the hand's (wrist to the middle finger's root)
        const fore = V().subVectors(arm[2].getWorldPosition(V()), arm[1].getWorldPosition(V())).normalize();
        const hand = V().subVectors(by.get('LeftHandMiddle1').getWorldPosition(V()), arm[2].getWorldPosition(V())).normalize();
        const bend = THREE.MathUtils.radToDeg(fore.angleTo(hand));
        const jump = lastTurn === null ? 0 : THREE.MathUtils.radToDeg(Math.abs(Math.atan2(Math.sin(turn - lastTurn), Math.cos(turn - lastTurn))));
        const cost = bend + 0.2 * jump;
        if (!best || cost < best.cost)
          best = {
            cost,
            turn,
            bend,
            d: C.distanceTo(T),
            far: A.distanceTo(T) >= reach - 0.003,
            short: A.distanceTo(T) - reach,
            q: arm.map((b) => b.quaternion.clone()),
          };
      }
      arm.forEach((b, n) => b.quaternion.copy(recorded[n]));
      lastTurn = best.turn;
      const ok = !best.far && best.bend <= BEND;
      raw[i] = ok ? 1 - smoothstep(...(LONG[clip.name] ?? REACH), best.d) : 0;
      ik.push({ ...best, ok });
    }
    const w = weights(raw, anim.fps);
    if (process.env.SABER_HANDS_DEBUG) {
      const ds = ik.map((x) => x.d).sort((a, b) => a - b),
        bs = ik.map((x) => x.bend).sort((a, b) => a - b);
      log(
        `  ${clip.name}: d min ${ds[0].toFixed(2)} p50 ${ds[ds.length >> 1].toFixed(2)}  bend min ${bs[0].toFixed(0)} p50 ${bs[bs.length >> 1].toFixed(0)}  reachable ${ik.filter((x) => x.ok).length}/${clip.n}  short of reach by at least ${(Math.min(...ik.map((x) => x.short)) * 100).toFixed(0)} cm`,
      );
    }
    const q = new Int16Array(clip.n * nb * 4);
    const prev = new Array(nb).fill(null);
    const spans = [],
      held = [];
    let on = 0,
      worstBend = 0;
    for (let i = 0; i < clip.n; i++) {
      pose(clip, i);
      if (w[i] > 0) {
        arm.forEach((b, k) => b.quaternion.slerp(ik[i].q[k], w[i]));
        for (const n of LEFT_FINGERS) by.get(n).quaternion.slerp(left.fingers.get(n), w[i]);
        g.scene.updateMatrixWorld(true);
        if (w[i] === 1) {
          if (!held.length || held[held.length - 1][1] !== i - 1) held.push([i, i]);
          else held[held.length - 1][1] = i;
          on++;
          worstBend = Math.max(worstBend, ik[i].bend);
        }
        if (!spans.length || spans[spans.length - 1][1] !== i - 1) spans.push([i, i]);
        else spans[spans.length - 1][1] = i;
      }
      rollForearms(rolls);
      bones.forEach((n, b) => {
        const at = (i * nb + b) * 4;
        const changed = b >= nb0 || (w[i] > 0 && ['LeftArm', 'LeftForeArm', 'LeftHand'].includes(n));
        let v;
        if (!changed) {
          const src = (i * nb0 + index[n]) * 4;
          v = [clip.q[src], clip.q[src + 1], clip.q[src + 2], clip.q[src + 3]];
        } else {
          const o = by.get(n).quaternion;
          v = align(
            prev[b],
            [o.x, o.y, o.z, o.w].map((x) => Math.round(x * 32767)),
          );
        }
        prev[b] = v;
        q.set(v, at);
      });
    }
    clips.push({ name: clip.name, dur: clip.dur, n: clip.n, end: clip.end, hp: clip.hp, root: clip.root, q, ...(held.length && { left: held }) });
    report.clips[clip.name] = {
      on: +(on / clip.n).toFixed(3),
      spans: spans.map(([a, b]) => [+(a / anim.fps).toFixed(2), +(b / anim.fps).toFixed(2)]),
      worstBend: +worstBend.toFixed(0),
    };
    log(`${clip.name.padEnd(28)} left hand on ${String(on).padStart(3)}/${clip.n}  ${report.clips[clip.name].spans.map(([a, b]) => `${a}–${b}s`).join(' ')}`);
  }
  writeFileSync(join(to, `${name}.anim`), writeAnim({ fps: anim.fps, bones, clips }));
  writeFileSync(join(to, `${name}.glb`), readFileSync(glbOut));
  rmSync(tmp, { recursive: true, force: true });
  return report;
}

// a hand's lie round the hilt's line (o, u) as it is posed: its palm and the joints of its four fingers
export function handWrap(by, side, o, u) {
  const pos = (n) => by.get(n).getWorldPosition(V());
  const j = (n) => pos(`${side}Hand${n}`);
  const f = handFrame({ wrist: pos(`${side}Hand`), index: j('Index1'), middle: j('Middle1'), ring: j('Ring1'), pinky: j('Pinky1'), thumbTip: j('Thumb4') }, side);
  const palmAt = f.knuckles.clone().addScaledVector(f.d, -0.3 * f.knuckles.distanceTo(f.wrist));
  const fingers = Object.fromEntries(['Index', 'Middle', 'Ring', 'Pinky'].map((k) => [k, [1, 2, 3, 4].map((n) => j(`${k}${n}`))]));
  return wrapOf({ fingers, palmAt, n: f.n, axisPoint: o, axisDir: u });
}

// every key of every clip: each finger's gap and depth against the hilt hung on `grip`
export async function check(name, { dir = join(ROOT, 'public/models/seven-forms') } = {}) {
  const bytes = new Uint8Array(readFileSync(join(dir, `${name}.anim`)));
  const anim = readAnim(bytes);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true))));
  const holds = Object.fromEntries(head.clips.map((c) => [c.name, c.left ?? []]));
  const { g, by } = await boneMap(join(dir, `${name}.glb`));
  const grip = g.scene.getObjectByName('grip');
  const R = ACROSS / 2;
  // each finger's skin, once: the vertices its bones carry half or more of, and whether an outer joint leads;
  // and the left palm's: the skin the left hand bone itself carries
  const skin = [],
    palm = [],
    hands = { Left: [], Right: [] };
  g.scene.traverse((m) => {
    if (!m.isSkinnedMesh) return;
    const si = m.geometry.attributes.skinIndex,
      sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < m.geometry.attributes.position.count; i++) {
      const per = new Map();
      let top = null,
        topW = 0;
      for (let j = 0; j < 4; j++) {
        const b = m.skeleton.bones[si.getComponent(i, j)];
        const x = sw.getComponent(i, j);
        if (!b) continue;
        const mm = /(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d$/.exec(bare(b.name));
        if (mm) per.set(`${mm[1]} ${mm[2]}`, (per.get(`${mm[1]} ${mm[2]}`) ?? 0) + x);
        if (x > topW) {
          topW = x;
          top = bare(b.name);
        }
      }
      for (const [k, x] of per) if (x >= 0.5) skin.push({ m, i, k, outer: /[23]$/.test(top ?? '') });
      if (top === 'LeftHand' && topW >= 0.5) palm.push({ m, i });
      const side = /^(Left|Right)Hand/.exec(top ?? '')?.[1];
      if (side && topW >= 0.5 && i % 2 === 0) hands[side].push({ m, i });
    }
  });
  const rows = [];
  const bones = anim.bones.map((n) => by.get(n));
  for (const clip of Object.values(anim.clips)) {
    const row = { clip: clip.name, keys: clip.n, leftOn: 0, leftHeld: 0, palmOff: 0, fingers: {}, apart: Infinity, apartAt: 0, wrap: {} };
    for (let i = 0; i < clip.n; i++) {
      const nb = anim.bones.length;
      bones.forEach((b, k) => {
        if (!b) return;
        const at = (i * nb + k) * 4;
        b.quaternion.set(clip.q[at], clip.q[at + 1], clip.q[at + 2], clip.q[at + 3]).normalize();
      });
      by.get('Hips').position.y = clip.hp[i * 3 + 1];
      g.scene.updateMatrixWorld(true);
      const o = grip.getWorldPosition(V()),
        u = V().set(0, 1, 0).applyQuaternion(grip.getWorldQuaternion(Q()));
      // the left hand holds this key when its clip says so (its `left` keys); its palm's skin is then
      // within ON of the hilt's surface, or the key is counted off
      const leftOn = holds[clip.name].some(([a, b]) => i >= a && i <= b);
      let palmOn = false;
      for (const { m, i: v } of palm) {
        const p = m.getVertexPosition(v, V()).applyMatrix4(m.matrixWorld).sub(o);
        const a = p.dot(u);
        if (Math.abs(a) <= HILT / 2 && p.addScaledVector(u, -a).length() - R < ON) {
          palmOn = true;
          break;
        }
      }
      if (leftOn) {
        row.leftHeld++;
        // how near the two hands come: the least distance between their skins
        const pts = (side) => hands[side].map(({ m, i: v }) => m.getVertexPosition(v, V()).applyMatrix4(m.matrixWorld));
        const L = pts('Left'),
          Rr = pts('Right');
        let least = Infinity;
        for (const a of L) for (const b of Rr) least = Math.min(least, a.distanceToSquared(b));
        least = Math.sqrt(least);
        if (least < row.apart) {
          row.apart = least;
          row.apartAt = +(i / anim.fps).toFixed(2);
        }
      }
      if (palmOn) row.leftOn++;
      if (leftOn && !palmOn) row.palmOff++;
      // how each holding hand lies round the hilt: its worst key kept, with its faults
      for (const side of leftOn ? ['Right', 'Left'] : ['Right']) {
        const w = handWrap(by, side, o, u);
        const bad = wrapProblems(w);
        const was = row.wrap[side];
        const score = Math.min(...Object.values(w.across)) + Object.values(w.round).reduce((x, y) => x + y, 0) - w.palm;
        if (!was || bad.length > was.bad.length || (bad.length === was.bad.length && score < was.score)) row.wrap[side] = { ...w, bad, score, at: +(i / anim.fps).toFixed(2) };
      }
      const least = new Map();
      for (const s of skin) {
        if (s.k.startsWith('Left') && !leftOn) continue;
        const p = s.m.getVertexPosition(s.i, V()).applyMatrix4(s.m.matrixWorld).sub(o);
        const a = p.dot(u);
        if (Math.abs(a) > HILT / 2) continue;
        const c = p.addScaledVector(u, -a).length() - R;
        const l = least.get(s.k) ?? { all: Infinity, outer: Infinity };
        l.all = Math.min(l.all, c);
        if (s.outer) l.outer = Math.min(l.outer, c);
        least.set(s.k, l);
      }
      for (const [k, l] of least) {
        const f = (row.fingers[k] ??= { gap: 0, gapAt: 0, depth: 0, depthAt: 0, keys: 0 });
        f.keys++;
        if (l.outer !== Infinity && l.outer > f.gap) {
          f.gap = l.outer;
          f.gapAt = +(i / anim.fps).toFixed(2);
        }
        if (-l.all > f.depth) {
          f.depth = -l.all;
          f.depthAt = +(i / anim.fps).toFixed(2);
        }
      }
    }
    rows.push(row);
  }
  return rows;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const flag = (k, d) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const [cmd, name] = args;
  if (cmd === 'make') {
    const from = flag('from', join(ROOT, 'public/models/seven-forms'));
    const r = await make(name, { from, to: flag('to', from) });
    console.log(JSON.stringify({ right: r.right, left: r.left, grip: r.grip }, null, 1));
  } else if (cmd === 'check') {
    const rows = await check(name, { dir: flag('dir', join(ROOT, 'public/models/seven-forms')) });
    const worst = {};
    const leastApart = { v: Infinity, in: '' };
    let pass = true;
    for (const r of rows) {
      const cells = Object.entries(r.fingers)
        .map(([k, f]) => `${k} ${(f.gap * 1000).toFixed(1)}/${(f.depth * 1000).toFixed(1)}`)
        .join('  ');
      const apart = r.apart === Infinity ? '' : `  hands ${(r.apart * 1000).toFixed(1)} mm apart at least`;
      console.log(
        `${r.clip.padEnd(28)} left holds ${String(r.leftHeld).padStart(3)}/${r.keys}${r.palmOff ? ` (palm off in ${r.palmOff})` : ''}${apart}  gap/depth mm: ${cells}`,
      );
      if (r.apart < leastApart.v) Object.assign(leastApart, { v: r.apart, in: `${r.clip} @${r.apartAt}s` });
      pass &&= r.palmOff === 0;
      for (const [side, w] of Object.entries(r.wrap)) {
        if (!w.bad.length) continue;
        pass = false;
        console.log(`  ${side} hand round the hilt @${w.at}s: ${w.bad.join('; ')}`);
      }
      for (const [k, f] of Object.entries(r.fingers)) {
        const w = (worst[k] ??= { gap: 0, depth: 0, gapIn: '', depthIn: '' });
        if (f.gap > w.gap) Object.assign(w, { gap: f.gap, gapIn: `${r.clip} @${f.gapAt}s` });
        if (f.depth > w.depth) Object.assign(w, { depth: f.depth, depthIn: `${r.clip} @${f.depthAt}s` });
      }
    }
    for (const [k, w] of Object.entries(worst)) {
      const ok = w.gap <= GAP && w.depth <= DEPTH;
      pass &&= ok;
      console.log(
        `worst ${k.padEnd(13)} gap ${(w.gap * 1000).toFixed(1)} mm (${w.gapIn})  depth ${(w.depth * 1000).toFixed(1)} mm (${w.depthIn})  ${ok ? 'pass' : 'FAIL'}`,
      );
    }
    if (leastApart.v < Infinity) console.log(`the hands at their nearest: ${(leastApart.v * 1000).toFixed(1)} mm apart (${leastApart.in})`);
    if (flag('json')) writeFileSync(flag('json'), JSON.stringify(rows, null, 1));
    const lie = (side) => {
      const ws = rows.map((r) => r.wrap[side]).filter(Boolean);
      if (!ws.length) return null;
      const across = Math.min(...ws.flatMap((w) => Object.values(w.across)));
      const round = Math.min(...ws.flatMap((w) => Object.values(w.round)));
      const all = Math.min(...ws.map((w) => Object.values(w.round).reduce((x, y) => x + y, 0)));
      const palmMost = Math.max(...ws.map((w) => w.palm));
      return `${side} hand round the hilt, at its worst: a finger ${across.toFixed(0)}° across its line, one sweeping ${round.toFixed(0)}°, the four ${all.toFixed(0)}°, the palm ${palmMost.toFixed(0)}° off it`;
    };
    for (const side of ['Right', 'Left']) {
      const l = lie(side);
      if (l) console.log(l);
    }
    console.log(pass ? `pass: every finger within ${GAP * 1000} mm and ${DEPTH * 1000} mm in every key, each hand round the hilt` : 'FAIL');
    process.exit(pass ? 0 : 1);
  } else {
    console.error('usage: node scripts/saber-hands.mjs make|check <vader|duelist> …');
    process.exit(2);
  }
}
