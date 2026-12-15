// Rigs for the figures that came as one still mesh (a scan or a generated
// model with no skeleton): each gets bones laid in its own proportions (a
// figure's joints are written as fractions of its box: x across, y up, z to
// its front), smooth weights (each vertex to its four nearest bones, by a
// Gaussian of its distance to each bone's segment, so a bend is a curve,
// not a crease), and two clips of its own, `idle` and `move`, sampled from
// the motions below and looped. Parts a figure stands behind or holds (Dex's
// counter) stay on the root, rigid. The mesh's own transforms are baked into
// its vertices first, so the skin binds at identity and a viewer and three
// agree; its size, place, maps and materials are kept.
//
//   node scripts/auto-rig.mjs            every figure in RIGS
//   node scripts/auto-rig.mjs norris     just those
//
//   segDist(p, a, b) → the distance from p to the segment a–b          (pure)
//   weightsOf(p, bones, sigma, rigid) → [[joint, weight] × 4]           (pure)
//   sampleClip(motion, bones, seconds, fps) → { times, rot: { bone: [quat…] } } (pure)

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, getBounds, meshopt, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// A bone: [name, parent, head, tail, sigma?] with head/tail in box fractions.
// A motion: (t in 0..1 of the loop, w = 2πt) → { bone: [x, y, z] Euler radians }.
const S = Math.sin, C = Math.cos;
export const RIGS = {
  'models/galaxy/crew/dex.glb': {
    // behind his counter (the box at his front, z > 0.62, below 0.52 of his height), leaning on it
    rigid: [[0, 0, 0.6, 1, 0.53, 1]],
    bones: [
      ['root', null, [0.5, 0, 0.3], [0.5, 0.25, 0.3]],
      ['hips', 'root', [0.5, 0.45, 0.3], [0.5, 0.58, 0.3]],
      ['spine', 'hips', [0.5, 0.58, 0.32], [0.5, 0.72, 0.34]],
      ['chest', 'spine', [0.5, 0.72, 0.34], [0.5, 0.84, 0.36]],
      ['neck', 'chest', [0.5, 0.84, 0.38], [0.5, 0.9, 0.42]],
      ['head', 'neck', [0.5, 0.9, 0.42], [0.5, 1, 0.45]],
      ['shoulderL', 'chest', [0.75, 0.8, 0.36], [0.9, 0.62, 0.45]],
      ['shoulderR', 'chest', [0.25, 0.8, 0.36], [0.1, 0.62, 0.45]],
    ],
    idle: (t, w) => ({ chest: [0.025 * S(w), 0, 0], spine: [0.012 * S(w), 0, 0], head: [0.03 * S(w + 1), 0.18 * S(w / 2 + 0.3) * (1 - C(w)) / 2, 0], neck: [0.02 * S(w), 0.05 * S(w / 2), 0] }),
    idleSeconds: 6,
    // a lean over the counter and a nod, as he talks to a customer
    move: (t, w) => ({ spine: [0.08 * (1 - C(w)) / 2, 0.06 * S(w), 0], chest: [0.06 * (1 - C(w)) / 2, 0.05 * S(w), 0], head: [0.12 * S(2 * w), 0.1 * S(w), 0], shoulderL: [0, 0, -0.05 * S(w)], shoulderR: [0, 0, 0.05 * S(w)] }),
    moveSeconds: 2.4,
  },
  'models/galaxy/crew/jabba.glb': {
    bones: [
      ['root', null, [0.62, 0, 0.5], [0.62, 0.15, 0.5]],
      ['belly', 'root', [0.62, 0.15, 0.5], [0.62, 0.45, 0.52]],
      ['chest', 'belly', [0.62, 0.45, 0.52], [0.62, 0.7, 0.55]],
      ['head', 'chest', [0.62, 0.7, 0.55], [0.62, 1, 0.6]],
      ['armL', 'chest', [0.8, 0.62, 0.6], [0.85, 0.45, 0.72]],
      ['armR', 'chest', [0.44, 0.62, 0.6], [0.39, 0.45, 0.72]],
      ['tail1', 'root', [0.42, 0.12, 0.5], [0.24, 0.1, 0.55], 0.1],
      ['tail2', 'tail1', [0.24, 0.1, 0.55], [0.08, 0.1, 0.62], 0.08],
      ['tail3', 'tail2', [0.08, 0.1, 0.62], [0, 0.12, 0.75], 0.07],
    ],
    // breathing in the great belly, the head turning slow, the tail tip curling
    idle: (t, w) => ({ belly: [0.02 * S(w), 0, 0], chest: [0.03 * S(w), 0.04 * S(w / 2), 0], head: [0.04 * S(w + 1), 0.15 * S(w / 2), 0.03 * S(w)], tail2: [0, 0.06 * S(w), 0], tail3: [0, 0.14 * S(w + 0.8), 0], armL: [0.08 * S(w), 0, 0], armR: [0.08 * S(w + 2), 0, 0] }),
    idleSeconds: 6,
    // a heave of the whole body, a laugh: the belly rolls and the tail lashes
    move: (t, w) => ({ belly: [0.06 * S(w), 0, 0.03 * S(w)], chest: [0.08 * S(w + 0.6), 0, 0], head: [-0.1 * (1 - C(2 * w)) / 2, 0.08 * S(w), 0], tail1: [0, 0.12 * S(w), 0], tail2: [0, 0.2 * S(w - 0.7), 0], tail3: [0, 0.32 * S(w - 1.4), 0], armL: [0.25 * S(w), 0, 0.1], armR: [0.25 * S(w + 0.5), 0, -0.1] }),
    moveSeconds: 2,
  },
  'models/hogwarts/creatures/dementor.glb': {
    bones: [
      ['root', null, [0.5, 0, 0.5], [0.5, 0.3, 0.5]],
      ['hips', 'root', [0.5, 0.45, 0.5], [0.5, 0.6, 0.5]],
      ['chest', 'hips', [0.5, 0.6, 0.5], [0.5, 0.78, 0.5]],
      ['head', 'chest', [0.5, 0.8, 0.5], [0.5, 1, 0.52]],
      ['armL', 'chest', [0.8, 0.74, 0.5], [0.95, 0.5, 0.55]],
      ['armR', 'chest', [0.2, 0.74, 0.5], [0.05, 0.5, 0.55]],
      ['hemF', 'hips', [0.5, 0.42, 0.65], [0.5, 0, 0.75], 0.12],
      ['hemB', 'hips', [0.5, 0.42, 0.35], [0.5, 0, 0.25], 0.12],
      ['hemL', 'hips', [0.65, 0.42, 0.5], [0.75, 0, 0.5], 0.12],
      ['hemR', 'hips', [0.35, 0.42, 0.5], [0.25, 0, 0.5], 0.12],
    ],
    // hanging in the air: the rags drift each their own way, the hood sways
    idle: (t, w) => ({ hips: [0.02 * S(w), 0, 0.015 * S(w + 1)], head: [0.05 * S(w + 0.5), 0.1 * S(w / 2), 0], hemF: [0.12 * S(w), 0, 0.05 * S(2 * w)], hemB: [-0.12 * S(w + 1.3), 0, 0.05 * S(2 * w + 1)], hemL: [0.05 * S(w + 2), 0, 0.12 * S(w + 0.4)], hemR: [0.05 * S(w + 3), 0, -0.12 * S(w + 2.1)], armL: [0.06 * S(w), 0, 0], armR: [0.06 * S(w + 1), 0, 0] }),
    idleSeconds: 5,
    // gliding at you: leaning in, the hands reaching, the rags streaming behind
    move: (t, w) => ({ hips: [0.12, 0, 0.03 * S(w)], chest: [0.15 + 0.03 * S(w), 0, 0], head: [0.1, 0.05 * S(w), 0], armL: [-0.7 - 0.1 * S(w), 0, 0.2], armR: [-0.7 - 0.1 * S(w + 1), 0, -0.2], hemF: [-0.25 + 0.1 * S(2 * w), 0, 0], hemB: [-0.4 + 0.12 * S(2 * w + 1), 0, 0], hemL: [-0.3, 0, 0.12 * S(2 * w + 2)], hemR: [-0.3, 0, -0.12 * S(2 * w + 3)] }),
    moveSeconds: 1.6,
  },
  'models/hogwarts/creatures/norris.glb': {
    // sitting, facing +z: haunches at the back, chest and forelegs at the front, the tail curled at her side
    bones: [
      ['root', null, [0.5, 0, 0.35], [0.5, 0.15, 0.35]],
      ['hips', 'root', [0.5, 0.15, 0.35], [0.5, 0.35, 0.42]],
      ['spine', 'hips', [0.5, 0.35, 0.42], [0.5, 0.55, 0.55]],
      ['neck', 'spine', [0.5, 0.55, 0.55], [0.5, 0.7, 0.62]],
      ['head', 'neck', [0.5, 0.7, 0.62], [0.5, 1, 0.68]],
      ['legFL', 'spine', [0.62, 0.45, 0.62], [0.62, 0, 0.72], 0.06],
      ['legFR', 'spine', [0.38, 0.45, 0.62], [0.38, 0, 0.72], 0.06],
      ['tail1', 'root', [0.5, 0.08, 0.15], [0.8, 0.08, 0.1], 0.06],
      ['tail2', 'tail1', [0.8, 0.08, 0.1], [0.95, 0.25, 0.3], 0.06],
    ],
    // breathing, a look about, the tail tip flicking
    idle: (t, w) => ({ spine: [0.02 * S(w), 0, 0], neck: [0.03 * S(w), 0.12 * S(w / 2), 0], head: [0.05 * S(w + 1), 0.2 * S(w / 2 + 0.5) * (1 - C(w)) / 2, 0.06 * S(w)], tail1: [0, 0.08 * S(w), 0], tail2: [0, 0.3 * S(2 * w), 0.1 * S(w)] }),
    idleSeconds: 4,
    // on her way: the body rocking with each step, head low and level, the tail up and swinging
    move: (t, w) => ({ hips: [0.06 * S(2 * w), 0, 0.05 * S(w)], spine: [-0.05 + 0.05 * S(2 * w + 1), 0.05 * S(w), 0], neck: [0.12, -0.05 * S(w), 0], head: [-0.1 + 0.05 * S(2 * w), 0, 0], legFL: [0.35 * S(w), 0, 0], legFR: [0.35 * S(w + Math.PI), 0, 0], tail1: [0, 0.25 * S(w), -0.4], tail2: [0, 0.4 * S(w - 0.8), -0.3] }),
    moveSeconds: 0.9,
  },
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function segDist(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a);
  const t = Math.max(0, Math.min(1, dot(ap, ab) / (dot(ab, ab) || 1)));
  const d = sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  return Math.sqrt(dot(d, d));
}

// bones: [{ head, tail, sigma }] in metres; rigid: boxes [min, max] in metres held by bone 0.
export function weightsOf(p, bones, rigid = []) {
  for (const [lo, hi] of rigid) if (p.every((x, i) => x >= lo[i] && x <= hi[i])) return [[0, 1], [0, 0], [0, 0], [0, 0]];
  const w = bones.map((b, i) => [i, Math.exp(-((segDist(p, b.head, b.tail) / b.sigma) ** 2))]);
  w.sort((a, b) => b[1] - a[1]);
  const top = w.slice(0, 4);
  let sum = top.reduce((s, x) => s + x[1], 0);
  if (sum < 1e-8) { // far from every bone: the nearest takes it
    const near = bones.map((b, i) => [i, segDist(p, b.head, b.tail)]).sort((a, b) => a[1] - b[1])[0][0];
    return [[near, 1], [0, 0], [0, 0], [0, 0]];
  }
  return top.map(([i, x]) => [i, x / sum]);
}

const quat = ([x, y, z]) => { // Euler XYZ → quaternion
  const c1 = C(x / 2), c2 = C(y / 2), c3 = C(z / 2), s1 = S(x / 2), s2 = S(y / 2), s3 = S(z / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
};

export function sampleClip(motion, names, seconds, fps = 15) {
  const n = Math.round(seconds * fps);
  const times = [], rot = Object.fromEntries(names.map((b) => [b, []]));
  for (let k = 0; k <= n; k++) {
    const t = k / n, pose = motion(t, 2 * Math.PI * t);
    times.push(t * seconds);
    for (const b of names) rot[b].push(...quat(pose[b] ?? [0, 0, 0]));
  }
  return { times, rot: Object.fromEntries(Object.entries(rot).filter(([, q]) => q.some((x, i) => (i % 4 === 3 ? Math.abs(x - 1) > 1e-6 : Math.abs(x) > 1e-6)))) };
}

export async function rig(path, cfg, io) {
  const doc = await io.read(path);
  await doc.transform(dequantize());
  const root = doc.getRoot(), scene = root.getDefaultScene();
  if (root.listSkins().length) throw new Error(`${path} has a skin already`);
  // Bake every mesh node's world transform into its vertices; the mesh hangs at the scene's root.
  const meshNodes = root.listNodes().filter((n) => n.getMesh());
  if (meshNodes.length !== 1) throw new Error(`${path}: ${meshNodes.length} meshes, one expected`);
  const node = meshNodes[0], M = node.getWorldMatrix(), mesh = node.getMesh();
  const nm = [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]];
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, []);
      pos.setElement(i, [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
      if (nor) {
        const [a, b, c] = nor.getElement(i, []);
        const v = [nm[0] * a + nm[3] * b + nm[6] * c, nm[1] * a + nm[4] * b + nm[7] * c, nm[2] * a + nm[5] * b + nm[8] * c];
        const l = Math.hypot(...v) || 1; nor.setElement(i, v.map((q) => q / l));
      }
    }
  }
  for (const n of scene.listChildren()) scene.removeChild(n);
  const holder = doc.createNode(node.getName() || 'figure').setMesh(mesh);
  scene.addChild(holder);
  const { min, max } = getBounds(scene);
  const at = (f) => f.map((q, i) => min[i] + q * (max[i] - min[i]));
  const H = max[1] - min[1];
  const bones = cfg.bones.map(([name, parent, head, tail, sigma = 0.09]) => ({ name, parent, head: at(head), tail: at(tail), sigma: sigma * H }));
  const rigid = (cfg.rigid ?? []).map((b) => [at(b.slice(0, 3)), at(b.slice(3))]);
  // Joints: each at its head, a child of its parent, under one armature node.
  const armature = doc.createNode('armature');
  scene.addChild(armature);
  const joints = new Map();
  for (const b of bones) {
    const parent = b.parent ? bones.find((p) => p.name === b.parent) : null;
    const j = doc.createNode(b.name).setTranslation(parent ? sub(b.head, parent.head) : b.head);
    (parent ? joints.get(parent.name) : armature).addChild(j);
    joints.set(b.name, j);
  }
  const buffer = root.listBuffers()[0];
  const ibm = new Float32Array(bones.length * 16);
  bones.forEach((b, i) => ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -b.head[0], -b.head[1], -b.head[2], 1], i * 16));
  const skin = doc.createSkin('rig').setSkeleton(joints.get(bones[0].name))
    .setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer));
  for (const b of bones) skin.addJoint(joints.get(b.name));
  holder.setSkin(skin);
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), n = pos.getCount();
    const J = new Uint8Array(n * 4), W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      weightsOf(pos.getElement(i, []), bones, rigid).forEach(([j, w], k) => { J[i * 4 + k] = j; W[i * 4 + k] = w; });
    }
    prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buffer));
    prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W).setBuffer(buffer));
  }
  for (const clip of ['idle', 'move']) {
    const { times, rot } = sampleClip(cfg[clip], bones.map((b) => b.name), cfg[`${clip}Seconds`]);
    const anim = doc.createAnimation(clip);
    const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buffer);
    for (const [name, q] of Object.entries(rot)) {
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType('VEC4').setArray(new Float32Array(q)).setBuffer(buffer)).setInterpolation('LINEAR');
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(joints.get(name)).setTargetPath('rotation').setSampler(sampler));
    }
  }
  await doc.transform(weld(), prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(path, doc);
  return { bones: bones.length, size: [max[0] - min[0], H, max[2] - min[2]].map((x) => +x.toFixed(2)) };
}

async function main() {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const words = process.argv.slice(2);
  for (const [rel, cfg] of Object.entries(RIGS)) {
    if (words.length && !words.some((w) => rel.includes(w))) continue;
    const r = await rig(join(ROOT, 'public', rel), cfg, io);
    console.log(`${rel}: ${r.bones} bones, idle and move, ${r.size.join(' × ')} m`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
