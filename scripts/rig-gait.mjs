// Clips made ahead of time for a creature nobody wrote any for: a skeleton
// an auto-rigger made (SkinTokens' bone_0…, rig-weights.mjs put), read for
// its anatomy, then walked, grazed and turned with its feet on the ground.
//
// The anatomy is read off the bones as they stand (the model faces +z, up
// +y, as Tatooine's life/draw.js turns it): a foot is a chain's end near
// the floor, its leg the chain up to where it branches from the body; a
// wing is a chain reaching out sideways past the body (a flier); the neck
// and head the chain that reaches furthest forward, the tail the one
// furthest back. Each leg is posed by two-bone IK (hip to knee, knee to
// foot, the bend kept on the side the model bends it), its foot set down
// where its step puts it, so a planted foot stays put on the ground while
// the body passes over it: the clip is a treadmill, in place, whose ground
// speed is written on it (extras.speed, metres a second at the creature's
// real length) for the code that moves the animal to match.
//
//   walk       a lateral-sequence walk (hind, fore, other hind, other fore,
//              a quarter cycle apart; six legs, alternate tripods), the
//              body bobbing twice a stride, the head nodding, the tail swaying
//   graze      the feet planted, the neck lowered to the ground, nibbling
//              and sweeping a little, then raised to look about: one loop
//   turn.left, turn.right  the walk on a curve: the inner legs' steps
//              shorter, the neck and spine bent into it (extras.turnRate,
//              radians a second, the turn its footfalls make)
//   flap, glide, bank.left, bank.right  a flier's: its wings beat (the tips
//              lagging), held out with a slow give, or tilted into a bank
//
//   node scripts/rig-gait.mjs <rigged.glb> <out.glb> --length <m> [--forward z|-z] [--only walk,graze]
//     length: the creature's real length nose to tail (a bird's wingspan), as life/draw.js stands it
//
//   anatomy(joints, box) → { legs, wings, neck, tail, root, floor, height, length } (pure)
//   footPath(u, { duty, stride, lift }) → { z, y }: a foot's place at phase u of its cycle (pure)
//   phasesOf(legs) → each leg's phase in the walk (pure)
//   (a leg's hip is the first joint of its chain that stands out from the body: legRig)
//   walkTiming(hipHeight) → { period, stride, speed } for a slow walk, in metres (pure)

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { parse } from './skin-clip-check.mjs';

export const FPS = 30;

// ── the anatomy ──

export function anatomy(joints, box, { forward = 1 } = {}) {
  const kids = joints.map(() => []);
  joints.forEach((j, i) => j.parent >= 0 && kids[j.parent].push(i));
  const floor = box.min[1], height = box.max[1] - box.min[1];
  const width = box.max[0] - box.min[0], depth = box.max[2] - box.min[2];
  const root = joints.findIndex((j) => j.parent < 0);
  const leaves = joints.map((_, i) => i).filter((i) => !kids[i].length);
  // a chain from its end up to the joint below a branch (or the root)
  const chainOf = (end) => {
    const c = [end];
    let i = end;
    while (joints[i].parent >= 0 && kids[joints[i].parent].length < 2 && joints[i].parent !== root) {
      i = joints[i].parent;
      c.unshift(i);
    }
    return c;
  };
  const used = new Set();
  const legs = [];
  for (const f of leaves) {
    if (joints[f].p[1] > floor + 0.15 * height) continue;
    const chain = chainOf(f);
    if (chain.length < 2) continue;
    // (a foot's toe: a short chain off a longer leg goes with it)
    legs.push({ chain, foot: f });
  }
  // the legs: keep the longest chain per hip, each tagged front or back and left or right
  const cx = (box.min[0] + box.max[0]) / 2;
  const hipsZ = legs.map((l) => joints[l.chain[0]].p[2]);
  const midZ = hipsZ.length ? (Math.min(...hipsZ) + Math.max(...hipsZ)) / 2 : 0;
  for (const l of legs) {
    const hip = joints[l.chain[0]].p;
    l.side = hip[0] >= cx ? 'L' : 'R'; // (+x is the creature's left as it faces +z)
    l.front = (hip[2] - midZ) * forward > 0;
    l.chain.forEach((i) => used.add(i));
  }
  // the wings: chains that reach out sideways well past the body, not down to the floor
  const wings = [];
  for (const e of leaves) {
    if (used.has(e)) continue;
    const reach = Math.abs(joints[e].p[0] - cx);
    if (reach < 0.3 * width || reach < 0.6 * Math.max(depth, height)) continue;
    const chain = chainOf(e);
    if (chain.length < 2) continue;
    wings.push({ chain, side: joints[e].p[0] >= cx ? 'L' : 'R' });
    chain.forEach((i) => used.add(i));
  }
  // the neck and the tail: of what is left, the chains reaching furthest forward and back
  // (a chain from the root's child to its end, through any branch, its joints not a leg's or a wing's)
  const full = (end) => {
    const c = [end];
    let i = end;
    while (joints[i].parent >= 0 && joints[i].parent !== root) {
      i = joints[i].parent;
      if (used.has(i)) return null;
      c.unshift(i);
    }
    return c;
  };
  let neck = null, tail = null;
  for (const e of leaves) {
    if (used.has(e)) continue;
    const c = full(e);
    if (!c || c.length < 2) continue;
    const z = joints[e].p[2] * forward;
    if (!neck || z > joints[neck[neck.length - 1]].p[2] * forward) neck = c;
    if (!tail || z < joints[tail[tail.length - 1]].p[2] * forward) tail = c;
  }
  if (tail && neck && tail[tail.length - 1] === neck[neck.length - 1]) tail = null;
  // (a "tail" that reaches no further back than the hind legs is no tail)
  if (tail) {
    const backZ = Math.min(...legs.filter((l) => !l.front).map((l) => joints[l.chain[0]].p[2] * forward), Infinity);
    if (joints[tail[tail.length - 1]].p[2] * forward > backZ) tail = null;
  }
  return { root, legs, wings, neck, tail, floor, height, length: Math.max(width, depth) };
}

export function footPath(u, { duty = 0.65, stride = 1, lift = 0.1 } = {}) {
  u = ((u % 1) + 1) % 1;
  if (u < duty) return { z: stride / 2 - (stride * u) / duty, y: 0 };
  const w = (u - duty) / (1 - duty);
  const s = w * w * (3 - 2 * w);
  return { z: -stride / 2 + stride * s, y: lift * Math.sin(Math.PI * w) };
}

// the walk's sequence: hind, fore of the same side, the other hind, its fore (a quarter
// apart); six or more legs, two alternate sets
export function phasesOf(legs) {
  if (legs.length >= 6) {
    // (each leg's place along its own side, front to back, alternating; the other side the other way)
    const rank = (l) => legs.filter((o) => o.side === l.side && o.z < l.z).length;
    return legs.map((l) => ((rank(l) + (l.side === 'L' ? 0 : 1)) % 2) * 0.5);
  }
  return legs.map((l) => ({ 'L:false': 0, 'L:true': 0.25, 'R:false': 0.5, 'R:true': 0.75 })[`${l.side}:${l.front}`] ?? 0);
}

// a slow walk for a hip so high (metres): Froude number 0.1 (v² / g h), the stride 0.8 of the hip's height
export function walkTiming(hip) {
  const speed = Math.sqrt(0.1 * 9.81 * hip);
  const stride = 0.8 * hip;
  return { speed, stride, period: stride / speed };
}

// ── posing ──

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion();
const world = (o) => o.getWorldPosition(new THREE.Vector3());

// turn a bone in the world by q about its own place
function turnWorld(bone, q) {
  bone.parent.getWorldQuaternion(_p);
  const w = bone.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(_p.invert().multiply(q.clone().multiply(w)));
  bone.updateMatrixWorld(true);
}

// two-bone IK: the hip turned and the knee bent so the foot reaches `target`, bent to `side` (a unit vector)
function reach(hip, knee, foot, target, bendDir) {
  const H = world(hip), K = world(knee), F = world(foot);
  const a = H.distanceTo(K), b = K.distanceTo(F);
  const toT = target.clone().sub(H);
  const c = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) * 1.001 + 1e-6, (a + b) * 0.999);
  const d = toT.clone().normalize();
  // the knee: at a from the hip, along d turned toward bendDir by the triangle's angle
  const cosA = THREE.MathUtils.clamp((a * a + c * c - b * b) / (2 * a * c), -1, 1);
  const perp = bendDir.clone().sub(d.clone().multiplyScalar(bendDir.dot(d))).normalize();
  const K2 = H.clone().add(d.clone().multiplyScalar(a * cosA)).add(perp.multiplyScalar(a * Math.sqrt(1 - cosA * cosA)));
  turnWorld(hip, _q.setFromUnitVectors(_a.copy(K).sub(H).normalize(), _b.copy(K2).sub(H).normalize()));
  const K3 = world(knee), F3 = world(foot);
  const T = H.clone().add(d.multiplyScalar(c));
  turnWorld(knee, _q.setFromUnitVectors(_a.copy(F3).sub(K3).normalize(), _b.copy(T).sub(K3).normalize()));
  // (how far the foot is from where it was asked to be: a slide, where a step is out of reach)
  miss = Math.max(miss, world(foot).distanceTo(target));
}
let miss = 0;

function rigOf(gltf, opts) {
  let skinned;
  gltf.scene.traverse((o) => o.isSkinnedMesh && !skinned && (skinned = o));
  if (!skinned) throw new Error('no skin');
  gltf.scene.updateMatrixWorld(true);
  const bones = skinned.skeleton.bones;
  const joints = bones.map((b) => ({ name: b.name, parent: bones.indexOf(b.parent), p: world(b).toArray() }));
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const a = anatomy(joints, { min: box.min.toArray(), max: box.max.toArray() }, opts);
  const rest = bones.map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() }));
  return { top: gltf.scene, bones, joints, a, rest, scale: opts.length / a.length };
}

// each leg's hip, knee and foot (the knee: the joint furthest off the hip-to-foot line), its bend and its rest foot
function legRig(rig) {
  const { bones, a } = rig;
  const reachOut = 0.1 * Math.min(a.length, a.height);
  return a.legs.map((l) => {
    // the hip: the first joint that stands out from where the chain leaves the body (a link
    // that starts in the body's middle, a pelvis's, is not turned as the leg's)
    const base = world(bones[l.chain[0]].parent);
    let h0 = 0;
    while (h0 < l.chain.length - 3 && Math.hypot(world(bones[l.chain[h0]]).x - base.x, world(bones[l.chain[h0]]).z - base.z) < reachOut) h0++;
    l = { ...l, chain: l.chain.slice(h0) };
    const pts = l.chain.map((i) => world(bones[i]));
    const H = pts[0], F = pts[pts.length - 1], line = F.clone().sub(H).normalize();
    let k = 1, best = -1;
    for (let i = 1; i < pts.length - 1; i++) {
      const off = pts[i].clone().sub(H);
      const dist = off.sub(line.clone().multiplyScalar(off.dot(line))).length();
      if (dist > best) { best = dist; k = i; }
    }
    const K = pts[k];
    let bend = K.clone().sub(H).sub(line.clone().multiplyScalar(K.clone().sub(H).dot(line)));
    // (a straight leg bends as a beast's: the fore knee back, the hind forward)
    if (bend.length() < 1e-4) bend = new THREE.Vector3(0, 0, l.front ? -1 : 1);
    return { ...l, hip: bones[l.chain[0]], knee: bones[l.chain[k]], foot: bones[l.chain[pts.length - 1]], bend: bend.normalize(), rest: F.clone(), z: H.z };
  });
}

function reset(rig) {
  rig.bones.forEach((b, i) => { b.quaternion.copy(rig.rest[i].q); b.position.copy(rig.rest[i].p); });
  rig.top.updateMatrixWorld(true);
}

// bend a chain about a world axis, `angle` in all, more at its base
function bendChain(rig, chain, axis, angle) {
  if (!chain) return;
  const n = chain.length;
  chain.forEach((i, k) => turnWorld(rig.bones[i], new THREE.Quaternion().setFromAxisAngle(axis, (angle * 2 * (n - k)) / (n * (n + 1)))));
}

function sample(rig, seconds, pose) {
  miss = 0;
  const n = Math.max(2, Math.round(seconds * FPS));
  const times = [], rot = rig.bones.map(() => []), pos = [];
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * seconds;
    reset(rig);
    pose(t / seconds, t);
    times.push(t);
    rig.bones.forEach((b, i) => rot[i].push(...b.quaternion.toArray()));
    pos.push(...rig.bones[rig.a.root].position.toArray());
  }
  // (the loop closes on its first frame exactly)
  rig.bones.forEach((_, i) => rot[i].splice(rot[i].length - 4, 4, ...rot[i].slice(0, 4)));
  pos.splice(pos.length - 3, 3, ...pos.slice(0, 3));
  // the worst miss, in metres at the creature's real size
  return { times, rot, pos, miss: miss * rig.scale };
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export function walkerClips(rig, only = null) {
  const legs = legRig(rig);
  if (!legs.length) throw new Error('no legs found');
  const phase = phasesOf(legs);
  const hipY = legs.reduce((s, l) => s + world(l.hip).y, 0) / legs.length - rig.a.floor;
  const tm = walkTiming(hipY * rig.scale);
  const stride = tm.stride / rig.scale, lift = 0.12 * hipY, period = tm.period;
  const rootRest = rig.rest[rig.a.root].p.clone();
  const root = rig.bones[rig.a.root];
  const clips = {};
  const gait = (u, { inner = null, curve = 0 } = {}) => {
    // the body: down as each pair of feet takes the weight, a little roll toward the planted side
    root.position.copy(rootRest).add(new THREE.Vector3(0, -0.025 * hipY * Math.cos(4 * Math.PI * u), 0));
    turnWorld(root, new THREE.Quaternion().setFromAxisAngle(Z, 0.025 * Math.sin(2 * Math.PI * u)));
    bendChain(rig, rig.a.neck, X, 0.06 * Math.sin(4 * Math.PI * u + 0.6));
    bendChain(rig, rig.a.tail, Y, 0.18 * Math.sin(2 * Math.PI * u));
    if (curve) { bendChain(rig, rig.a.neck, Y, curve * 0.3); bendChain(rig, rig.a.tail, Y, -curve * 0.2); }
    legs.forEach((l, i) => {
      const s = stride * (inner && l.side === inner ? 0.5 : inner ? 1.15 : 1);
      const f = footPath(u + phase[i], { duty: 0.65, stride: s, lift });
      reach(l.hip, l.knee, l.foot, l.rest.clone().add(new THREE.Vector3(0, f.y, f.z)), l.bend);
    });
  };
  const want = (n) => !only || only.includes(n);
  if (want('walk')) clips.walk = { ...sample(rig, period, (u) => gait(u)), extras: { loop: true, speed: tm.speed } };
  // the turn: the inner side steps half as far; its rate from the two sides' speeds over the track
  const track = Math.max(...legs.map((l) => l.rest.x)) - Math.min(...legs.map((l) => l.rest.x));
  const rate = track > 0 ? (tm.speed * 0.65) / (track * rig.scale) : 0;
  for (const [name, inner, sign] of [['turn.left', 'L', 1], ['turn.right', 'R', -1]])
    if (want(name)) clips[name] = { ...sample(rig, period, (u) => gait(u, { inner, curve: sign })), extras: { loop: true, speed: tm.speed * 0.83, turnRate: sign * rate } };
  if (want('graze') && rig.a.neck) {
    // how far the neck must bend for the head to come down near the ground
    const head = rig.bones[rig.a.neck[rig.a.neck.length - 1]];
    let lo = 0, hi = 1.4;
    for (let k = 0; k < 18; k++) {
      const m = (lo + hi) / 2;
      reset(rig);
      bendChain(rig, rig.a.neck, X, m);
      if (world(head).y - rig.a.floor > 0.12 * rig.a.height) lo = m; else hi = m;
    }
    const down = (lo + hi) / 2, seconds = 8;
    clips.graze = {
      ...sample(rig, seconds, (u, t) => {
        // down over the first 1.2 s, up over the last 1.2 s, nibbling between
        const e = (x) => x * x * (3 - 2 * x);
        const k = t < 1.2 ? e(t / 1.2) : t > seconds - 1.2 ? e((seconds - t) / 1.2) : 1;
        bendChain(rig, rig.a.neck, X, down * k + k * 0.05 * Math.sin(2 * Math.PI * 1.6 * t));
        bendChain(rig, rig.a.neck, Y, k * 0.12 * Math.sin(2 * Math.PI * u));
        bendChain(rig, rig.a.tail, Y, 0.12 * Math.sin(2 * Math.PI * 2 * u));
        // the feet stay where they stand
        legs.forEach((l) => reach(l.hip, l.knee, l.foot, l.rest, l.bend));
      }),
      extras: { loop: true, speed: 0 },
    };
  }
  return { clips, timing: { ...tm, hip: hipY * rig.scale, legs: legs.length, neck: Boolean(rig.a.neck), tail: Boolean(rig.a.tail) } };
}

export function flierClips(rig, only = null) {
  const wings = rig.a.wings;
  if (wings.length < 2) throw new Error(`a flier needs two wings (found ${wings.length})`);
  const clips = {};
  const want = (n) => !only || only.includes(n);
  // a wing turns about the body's long axis: up is +z for the left wing (+x), −z for the right
  const beat = (w, angle, lag = 0.5) => w.chain.forEach((i, k) => turnWorld(rig.bones[i], new THREE.Quaternion().setFromAxisAngle(Z, (w.side === 'L' ? 1 : -1) * angle * (k ? lag : 1))));
  const root = rig.bones[rig.a.root], rootRest = rig.rest[rig.a.root].p.clone();
  const span = rig.a.length;
  if (want('flap')) {
    const period = 0.9;
    clips.flap = {
      ...sample(rig, period, (u) => {
        for (const w of wings) w.chain.forEach((i, k) => turnWorld(rig.bones[i], new THREE.Quaternion().setFromAxisAngle(Z, (w.side === 'L' ? 1 : -1) * (k ? 0.35 : 0.6) * Math.sin(2 * Math.PI * u - k * 0.7))));
        root.position.copy(rootRest).add(new THREE.Vector3(0, -0.02 * span * Math.sin(2 * Math.PI * u), 0));
        bendChain(rig, rig.a.tail, X, 0.08 * Math.sin(2 * Math.PI * u + 1));
      }),
      extras: { loop: true },
    };
  }
  if (want('glide'))
    clips.glide = {
      ...sample(rig, 4, (u) => {
        for (const w of wings) beat(w, 0.1 + 0.04 * Math.sin(2 * Math.PI * u + (w.side === 'L' ? 0 : 0.4)), 0.4);
        bendChain(rig, rig.a.tail, Y, 0.06 * Math.sin(2 * Math.PI * u));
        bendChain(rig, rig.a.neck, Y, 0.1 * Math.sin(2 * Math.PI * u + 1.3));
      }),
      extras: { loop: true },
    };
  for (const [name, sign] of [['bank.left', 1], ['bank.right', -1]])
    if (want(name))
      clips[name] = {
        ...sample(rig, 4, (u) => {
          // the inner wing a little lower and swept, the outer high; the tail twisted, the head turned in
          for (const w of wings) beat(w, 0.1 + 0.03 * Math.sin(2 * Math.PI * u) + ((w.side === 'L') === sign > 0 ? -0.12 : 0.12), 0.4);
          bendChain(rig, rig.a.tail, Z, sign * 0.15);
          bendChain(rig, rig.a.neck, Y, sign * 0.25);
        }),
        extras: { loop: true, bank: sign * 0.35 },
      };
  return { clips, timing: { wings: wings.length } };
}

// ── writing ──

function io() {
  return new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

export async function writeClips(input, output, made, rig) {
  const doc = await io().read(input);
  const root = doc.getRoot(), buffer = root.listBuffers()[0];
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  for (const [name, c] of Object.entries(made)) {
    root.listAnimations().filter((a) => a.getName() === name).forEach((a) => a.dispose());
    const anim = doc.createAnimation(name).setExtras(c.extras ?? {});
    const input_ = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(c.times)).setBuffer(buffer);
    rig.bones.forEach((b, i) => {
      const node = nodes.get(b.name);
      if (!node) return;
      const q = c.rot[i];
      // (a bone that never leaves its rest needs no track)
      const r = rig.rest[i].q;
      let moves = false;
      for (let k = 0; k < q.length && !moves; k += 4) moves = Math.abs(q[k] * r.x + q[k + 1] * r.y + q[k + 2] * r.z + q[k + 3] * r.w) < 0.99999;
      if (!moves) return;
      const s = doc.createAnimationSampler().setInput(input_).setOutput(doc.createAccessor().setType('VEC4').setArray(new Float32Array(q)).setBuffer(buffer)).setInterpolation('LINEAR');
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(s));
    });
    const rootNode = nodes.get(rig.bones[rig.a.root].name);
    const s = doc.createAnimationSampler().setInput(input_).setOutput(doc.createAccessor().setType('VEC3').setArray(new Float32Array(c.pos)).setBuffer(buffer)).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(rootNode).setTargetPath('translation').setSampler(s));
  }
  await io().write(output, doc);
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const length = Number(opt('--length')), forward = opt('--forward') === '-z' ? -1 : 1, only = opt('--only')?.split(','), json = opt('--json');
  const [input, output] = args;
  if (!input || !output || !length) { console.log('node scripts/rig-gait.mjs <rigged.glb> <out.glb> --length <m> [--forward z|-z] [--only walk,graze] [--json a.json]'); return; }
  const rig = rigOf(await parse(input), { length, forward });
  const kind = rig.a.wings.length >= 2 && rig.a.legs.length < 4 ? 'flier' : 'walker';
  const { clips, timing } = kind === 'flier' ? flierClips(rig, only) : walkerClips(rig, only);
  console.log(`${input}: a ${kind}; ${rig.a.legs.length} legs, ${rig.a.wings.length} wings, neck ${rig.a.neck?.length ?? 0} joints, tail ${rig.a.tail?.length ?? 0}; ${JSON.stringify(timing)}`);
  for (const [n, c] of Object.entries(clips)) console.log(`  ${n.padEnd(11)} ${c.times[c.times.length - 1].toFixed(2)} s, a foot off its mark by up to ${(c.miss * 100).toFixed(1)} cm ${JSON.stringify(c.extras)}`);
  await writeClips(input, output, clips, rig);
  if (json) writeFileSync(json, JSON.stringify({ kind, timing, anatomy: { legs: rig.a.legs.map((l) => ({ chain: l.chain.map((i) => rig.joints[i].name), side: l.side, front: l.front })), wings: rig.a.wings.map((w) => w.chain.map((i) => rig.joints[i].name)), neck: rig.a.neck?.map((i) => rig.joints[i].name), tail: rig.a.tail?.map((i) => rig.joints[i].name) } }, null, 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
