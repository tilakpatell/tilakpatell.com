// An auto-rigger's skin put on the site's own file, and nothing else of it
// changed. The rigger (SkinTokens, installed outside the repo:
// docs/stack/skintokens.md) reads a mesh through Blender and writes a new
// GLB, which loses what Blender does not keep (meshopt, a material's
// extensions, the file's own node names and clips). So its output is only
// read: each of the site file's vertices takes the weights of the rigger's
// nearest vertex, and the file keeps its mesh, maps, materials, size, place
// and clips.
//
//   weights  the site file has a skin (Meshy's 24 bones, or its own): the
//            rigger was run with that skeleton (--use_skeleton), and only
//            JOINTS_0 and WEIGHTS_0 change, bone by bone name
//   bones    the site file has no skin (a creature): the rigger's skeleton
//            is added too, the mesh's own transforms baked into its
//            vertices first so the skin binds at identity (as auto-rig.mjs
//            does), and an idle clip is made for it (idleOf)
//
//   node scripts/rig-weights.mjs prep <site.glb> <plain.glb>    a copy Blender can read
//   node scripts/rig-weights.mjs put <site.glb> <rigger.glb> <out.glb> [--idle]
//   node scripts/rig-weights.mjs weld <site.glb> <out.glb>      its own weights,
//            one weighting where vertices stand together (a seam that
//            opened as a crack when the figure bent), nothing else changed
//   node scripts/rig-weights.mjs merge <site.glb> <put.glb> <out.glb> --keep RightHand,…
//            the rigger's weights (put's output) but in the regions of the
//            bones named, where the file's own stay, eased across a band
//
//   nearest(points, queries) → index of each query's nearest point     (pure)
//   topFour(joints, weights) → [[joint, weight] × 4], summing to 1     (pure)
//   idleOf(joints, seconds) → { times, rot: { name: [quat…] } }        (pure)
//   weldGroups(points, tol) → [[index…]] of vertices standing together  (pure)
//   averageInfluences([[joints], [weights]]…) → their one four            (pure)
//   keepShare(dKeep, dOther, band) → 0…1, the file's own weights' share   (pure)
//   matchInOrder(site, rigger, tol) → the file’s joint for each of the rigger’s (pure)

import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cloneDocument, dequantize, quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';


// The rigger's joints against the file's, both in the file's order: each of
// the rigger's takes the next of the file's that stands within `tol` of it,
// so a joint the rigger dropped is stepped over (never more than two). Null
// when they do not line up.
export function matchInOrder(site, rigger, tol) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  if (rigger.length > site.length || site.length - rigger.length > 2) return null;
  const out = [];
  let i = 0;
  for (const p of rigger) {
    while (i < site.length && d(site[i], p) > tol && site.length - i > rigger.length - out.length) i++;
    if (i >= site.length || d(site[i], p) > tol) return null;
    out.push(i++);
  }
  return out;
}

// A uniform grid over the points, searched outward ring by ring.
export function nearest(points, queries) {
  const n = points.length / 3;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], points[i * 3 + k]); hi[k] = Math.max(hi[k], points[i * 3 + k]); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const cell = span / Math.max(1, Math.cbrt(n / 4));
  const key = (x, y, z) => `${x},${y},${z}`;
  const grid = new Map();
  const at = (v, k) => Math.floor((v - lo[k]) / cell);
  for (let i = 0; i < n; i++) {
    const g = key(at(points[i * 3], 0), at(points[i * 3 + 1], 1), at(points[i * 3 + 2], 2));
    (grid.get(g) ?? grid.set(g, []).get(g)).push(i);
  }
  const out = new Int32Array(queries.length / 3);
  for (let q = 0; q < out.length; q++) {
    const x = queries[q * 3], y = queries[q * 3 + 1], z = queries[q * 3 + 2];
    const cx = at(x, 0), cy = at(y, 1), cz = at(z, 2);
    let best = -1, bestD = Infinity;
    for (let r = 0; r < 1e4; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        for (const p of grid.get(key(cx + i, cy + j, cz + k)) ?? []) {
          const d = (points[p * 3] - x) ** 2 + (points[p * 3 + 1] - y) ** 2 + (points[p * 3 + 2] - z) ** 2;
          if (d < bestD) { bestD = d; best = p; }
        }
      }
      // every point not yet seen lies at least r cells away
      if (best >= 0 && Math.sqrt(bestD) <= r * cell) break;
    }
    out[q] = best;
  }
  return out;
}

export function topFour(joints, weights) {
  const w = joints.map((j, i) => [j, weights[i]]).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = w.reduce((s, [, x]) => s + x, 0);
  if (!(sum > 0)) return [[0, 1], [0, 0], [0, 0], [0, 0]];
  while (w.length < 4) w.push([0, 0]);
  return w.map(([j, x]) => [j, x / sum]);
}

// The vertices that stand in one place: a seam in the unwrap splits a point
// of the surface into two or more vertices, and so does the edge where two
// pieces of a figure (a shirt and the skin under it) were cut apart. Each
// group of two or more within `tol` of its first, found through a grid.
export function weldGroups(points, tol) {
  const n = points.length / 3, cell = tol * 2 || 1e-9;
  const grid = new Map(), groups = [];
  const key = (x, y, z) => `${x},${y},${z}`;
  for (let i = 0; i < n; i++) {
    const x = points[i * 3], y = points[i * 3 + 1], z = points[i * 3 + 2];
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let found = -1;
    for (let a = -1; a <= 1 && found < 0; a++) for (let b = -1; b <= 1 && found < 0; b++) for (let c = -1; c <= 1 && found < 0; c++) {
      for (const g of grid.get(key(cx + a, cy + b, cz + c)) ?? []) {
        const f = groups[g][0];
        if (Math.hypot(points[f * 3] - x, points[f * 3 + 1] - y, points[f * 3 + 2] - z) <= tol) { found = g; break; }
      }
    }
    if (found < 0) { found = groups.push([]) - 1; (grid.get(key(cx, cy, cz)) ?? grid.set(key(cx, cy, cz), []).get(key(cx, cy, cz))).push(found); }
    groups[found].push(i);
  }
  return groups.filter((g) => g.length > 1);
}

// Influences of several vertices as one: each joint's weight summed over
// them, the four strongest kept, summing to one. influences: [[joints], [weights]] each.
export function averageInfluences(influences) {
  const sum = new Map();
  for (const [js, ws] of influences) js.forEach((j, k) => { if (ws[k] > 0) sum.set(j, (sum.get(j) ?? 0) + ws[k]); });
  const joints = [...sum.keys()];
  return topFour(joints, joints.map((j) => sum.get(j)));
}

// Four weights as bytes of 255 (a normalized accessor, as the site's files
// carry them), the rounding's remainder given to the strongest so they sum to 255.
export function bytesOf(four) {
  const b = four.map(([j, w]) => [j, Math.round(w * 255)]);
  b[0][1] += 255 - b.reduce((s, [, w]) => s + w, 0);
  return b;
}

// A breathing idle for a skeleton nobody wrote clips for: every joint turns a
// little about its own x and z, less toward the ends of a chain, each on a
// phase of its own, so the body sways and settles rather than freezes.
//   joints: [{ name, depth }] (depth: links from the root)
export function idleOf(joints, seconds = 3.2, fps = 15) {
  const n = Math.round(seconds * fps), times = [], rot = {};
  for (const j of joints) rot[j.name] = [];
  for (let k = 0; k <= n; k++) {
    const w = (2 * Math.PI * k) / n;
    times.push((k / n) * seconds);
    joints.forEach((j, i) => {
      const a = (0.045 / (1 + 0.35 * j.depth)) * Math.sin(w + i * 0.9), b = (0.03 / (1 + 0.35 * j.depth)) * Math.sin(w + i * 1.7 + 1);
      // Euler (a, 0, b) as a quaternion
      const s1 = Math.sin(a / 2), c1 = Math.cos(a / 2), s3 = Math.sin(b / 2), c3 = Math.cos(b / 2);
      rot[j.name].push(s1 * c3, -s1 * s3, c1 * s3, c1 * c3);
    });
  }
  return { times, rot };
}

const mul = (a, b) => new Matrix4().fromArray(a).multiply(new Matrix4().fromArray(b)).toArray();
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const invert = (m) => new Matrix4().fromArray(m).invert().toArray();
const apply = (M, [x, y, z]) => [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]];

// Every primitive's vertices where three draws them in the file's rest pose
// (three's own GLTFLoader and SkinnedMesh.getVertexPosition, as
// skin-pose-check.mjs reads them: a quantized file's node scales and a
// skin's inverse binds are three's to apply, not this file's), each matched
// back to its primitive through the loader's associations. A file baked
// to identity with no skin yet (bones, before its weights) is read as it is.
async function standing(doc, { raw = false } = {}) {
  const prims = doc.getRoot().listMeshes().map((m) => m.listPrimitives());
  if (raw) return prims.flat().map((prim) => ({ prim, pos: Float32Array.from(prim.getAttribute('POSITION').getArray()) }));
  const copy = cloneDocument(doc);
  for (const t of copy.getRoot().listTextures()) t.dispose();
  const glb = await io().writeBinary(copy);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise((ok, no) => loader.parse(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '', ok, no));
  gltf.scene.updateMatrixWorld(true);
  const out = [], v = new Vector3();
  gltf.scene.traverse((m) => {
    if (!m.isMesh) return;
    const at = gltf.parser.associations.get(m);
    if (at?.meshes == null) return;
    if (m.isSkinnedMesh) m.skeleton.update();
    const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      if (m.isSkinnedMesh) m.getVertexPosition(i, v); else v.fromBufferAttribute(p, i);
      v.applyMatrix4(m.matrixWorld);
      a.set([v.x, v.y, v.z], i * 3);
    }
    out.push({ prim: prims[at.meshes][at.primitives ?? 0], pos: a });
  });
  return out;
}

function io() {
  return new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

export async function prep(site, plain) {
  const doc = await io().read(site);
  await doc.transform(dequantize());
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/i.test(e.extensionName)) e.dispose();
  await io().write(plain, doc);
}

export async function put(site, rigged, out, { idle = false } = {}) {
  const doc = await io().read(site), from = await io().read(rigged);
  await from.transform(dequantize());
  const fromSkin = from.getRoot().listSkins()[0];
  if (!fromSkin) throw new Error(`${rigged} has no skin`);
  const fromJoints = fromSkin.listJoints();
  // the rigger's vertices and their influences, by joint name
  const src = (await standing(from)).filter((s) => s.prim.getAttribute('JOINTS_0'));
  const pts = new Float32Array(src.reduce((n, s) => n + s.pos.length, 0));
  const infl = [];
  let o = 0;
  for (const s of src) {
    pts.set(s.pos, o); o += s.pos.length;
    const J = s.prim.getAttribute('JOINTS_0'), W = s.prim.getAttribute('WEIGHTS_0');
    for (let i = 0; i < J.getCount(); i++) infl.push([J.getElement(i, []).map((j) => fromJoints[j].getName()), W.getElement(i, [])]);
  }
  const root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0], buffer = root.listBuffers()[0];
  let skin = root.listSkins()[0], names;
  const mode = skin ? 'weights' : 'bones';
  if (mode === 'bones') {
    // (only what the bake moves is dequantized: the UVs keep their bytes)
    await doc.transform(dequantize({ pattern: /^(POSITION|NORMAL|TANGENT)$/ }));
    // bake each mesh node's world transform into its vertices, the meshes hung at the scene's root
    for (const node of root.listNodes().filter((n) => n.getMesh())) {
      const M = node.getWorldMatrix(), nm = [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]];
      for (const prim of node.getMesh().listPrimitives()) {
        const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), tan = prim.getAttribute('TANGENT');
        for (let i = 0; i < pos.getCount(); i++) {
          pos.setElement(i, apply(M, pos.getElement(i, [])));
          for (const [acc, w] of [[nor, 3], [tan, 4]]) {
            if (!acc) continue;
            const v = acc.getElement(i, []), r = [nm[0] * v[0] + nm[3] * v[1] + nm[6] * v[2], nm[1] * v[0] + nm[4] * v[1] + nm[7] * v[2], nm[2] * v[0] + nm[5] * v[1] + nm[8] * v[2]];
            const l = Math.hypot(...r) || 1;
            acc.setElement(i, w === 4 ? [...r.map((q) => q / l), v[3]] : r.map((q) => q / l));
          }
        }
      }
      node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
      node.getParentNode()?.removeChild(node);
      for (const s of root.listScenes()) s.removeChild(node);
      scene.addChild(node);
    }
    // the rigger's joints, world-placed under one armature node at identity
    const armature = doc.createNode('rig');
    scene.addChild(armature);
    const made = new Map();
    const depthOf = (j) => { let d = 0; for (let p = j.getParentNode(); p && fromJoints.includes(p); p = p.getParentNode()) d++; return d; };
    for (const j of [...fromJoints].sort((a, b) => depthOf(a) - depthOf(b))) {
      const p = j.getParentNode(), inRig = p && fromJoints.includes(p);
      const W = j.getWorldMatrix(), L = inRig ? mul(invert(p.getWorldMatrix()), W) : W;
      const n = doc.createNode(j.getName());
      n.setMatrix(L);
      (inRig ? made.get(p) : armature).addChild(n);
      made.set(j, n);
    }
    const ibm = new Float32Array(fromJoints.length * 16);
    fromJoints.forEach((j, i) => ibm.set(invert(j.getWorldMatrix()), i * 16));
    skin = doc.createSkin('rig').setSkeleton(made.get(fromJoints.find((j) => depthOf(j) === 0)))
      .setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer));
    for (const j of fromJoints) skin.addJoint(made.get(j));
    for (const node of root.listNodes().filter((n) => n.getMesh())) node.setSkin(skin);
    if (idle) {
      const joints = fromJoints.map((j) => ({ name: j.getName(), depth: depthOf(j), node: made.get(j) }));
      const { times, rot } = idleOf(joints);
      const anim = doc.createAnimation('idle');
      const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buffer);
      for (const j of joints) {
        const rest = j.node.getRotation(), q = rot[j.name], outQ = new Float32Array(q.length);
        for (let k = 0; k < q.length; k += 4) outQ.set(qmul(rest, q.slice(k, k + 4)), k);
        const sampler = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType('VEC4').setArray(outQ).setBuffer(buffer)).setInterpolation('LINEAR');
        anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(j.node).setTargetPath('rotation').setSampler(sampler));
      }
    }
  }
  names = new Map(skin.listJoints().map((j, i) => [j.getName(), i]));
  if (mode === 'weights' && fromJoints.some((j) => !names.has(j.getName()))) {
    // The rigger names a skeleton it was handed bone_0, bone_1…, in the order it
    // read them: matched to the file's by that order, each checked to stand
    // where the file's does. It may drop a leaf it found nothing to weight
    // (Rick's head_end, the tip of his hair): that joint is skipped, and
    // keeps no vertex.
    const siteJoints = skin.listJoints();
    const ys = siteJoints.map((j) => j.getWorldMatrix()[13]), tall = Math.max(...ys) - Math.min(...ys);
    const at = (j) => j.getWorldMatrix().slice(12, 15);
    const pairs = matchInOrder(siteJoints.map(at), fromJoints.map(at), tall * 0.02);
    if (!pairs) throw new Error(`the rigger's ${fromJoints.length} joints do not match ${site}'s ${siteJoints.length} in order and place`);
    names = new Map();
    pairs.forEach((i, k) => names.set(fromJoints[k].getName(), i));
    const dropped = siteJoints.filter((_, i) => !pairs.includes(i)).map((j) => j.getName());
    if (dropped.length) console.log(`the rigger dropped ${dropped.join(', ')}: no vertex hangs from ${dropped.length > 1 ? 'them' : 'it'}`);
  }
  const missing = fromJoints.map((j) => j.getName()).filter((n) => !names.has(n));
  if (missing.length) throw new Error(`the rigger's joints ${missing.slice(0, 5).join(', ')} are not in ${site}`);
  // each site vertex takes its nearest rigger vertex's influences
  let worst = 0, sum = 0, count = 0;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts[i + k]); hi[k] = Math.max(hi[k], pts[i + k]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  for (const s of await standing(doc, { raw: mode === 'bones' })) {
    const near = nearest(pts, s.pos), n = near.length;
    const big = names.size > 255;
    const J = big ? new Uint16Array(n * 4) : new Uint8Array(n * 4), Wt = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const p = near[i], d = Math.hypot(pts[p * 3] - s.pos[i * 3], pts[p * 3 + 1] - s.pos[i * 3 + 1], pts[p * 3 + 2] - s.pos[i * 3 + 2]);
      worst = Math.max(worst, d); sum += d; count++;
      const [jn, w] = infl[p];
      bytesOf(topFour(jn.map((x) => names.get(x)), w)).forEach(([j, x], k) => { J[i * 4 + k] = j; Wt[i * 4 + k] = x; });
    }
    for (const k of ['JOINTS_0', 'WEIGHTS_0']) { const old = s.prim.getAttribute(k); s.prim.setAttribute(k, null); if (old && !old.listParents().some((x) => x !== root)) old.dispose(); }
    s.prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buffer));
    s.prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(Wt).setNormalized(true).setBuffer(buffer));
  }
  const fit = { mean: sum / count / diag, worst: worst / diag };
  // a rigger output that does not sit on the site file is refused, not stretched over it
  if (fit.mean > 0.005) throw new Error(`the rigger's mesh is off the site file's by ${(fit.mean * 100).toFixed(2)}% of its size, on average`);
  // Written as it was read: no reorder, and the UVs' bytes untouched; a file
  // read with EXT_meshopt_compression is written with it. A creature's baked
  // positions and normals are quantized again, as they came.
  if (mode === 'bones') await doc.transform(quantize({ pattern: /^(POSITION|NORMAL|TANGENT)$/ }));
  await io().write(out, doc);
  return { mode, joints: names.size, vertices: count, fit, same: await sameButSkin(site, out) };
}

// The file's own weights, made one where its vertices stand together, so a
// seam cannot open as the figure bends; nothing else of the file changes.
export async function weld(site, out) {
  const doc = await io().read(site);
  const skin = doc.getRoot().listSkins()[0];
  if (!skin) throw new Error(`${site} has no skin`);
  const parts = (await standing(doc)).filter((s) => s.prim.getAttribute('JOINTS_0'));
  const total = parts.reduce((n, s) => n + s.pos.length, 0);
  const pts = new Float32Array(total);
  const at = []; // flat index → [part, vertex]
  let o = 0;
  parts.forEach((s, p) => { pts.set(s.pos, o); o += s.pos.length; for (let i = 0; i < s.pos.length / 3; i++) at.push([p, i]); });
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts[i + k]); hi[k] = Math.max(hi[k], pts[i + k]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const groups = weldGroups(pts, diag * 1e-5);
  // each part's influences, read once and written back once
  const J = parts.map((s) => s.prim.getAttribute('JOINTS_0')), W = parts.map((s) => s.prim.getAttribute('WEIGHTS_0'));
  const inf = (p, i) => [J[p].getElement(i, []), W[p].getElement(i, [])];
  let changed = 0;
  const newJ = J.map((a) => Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])));
  const newW = W.map((a) => Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])));
  for (const g of groups) {
    const members = g.map((f) => at[f]);
    const infls = members.map(([p, i]) => inf(p, i));
    const same = infls.every(([js, ws]) => js.every((j, k) => j === infls[0][0][k]) && ws.every((w, k) => Math.abs(w - infls[0][1][k]) < 1 / 255));
    if (same) continue;
    const four = bytesOf(averageInfluences(infls));
    for (const [p, i] of members) { newJ[p][i] = four.map(([j]) => j); newW[p][i] = four.map(([, w]) => w / 255); changed++; }
  }
  const buffer = doc.getRoot().listBuffers()[0], root = doc.getRoot();
  const big = skin.listJoints().length > 255;
  parts.forEach((s, p) => {
    const Ja = big ? new Uint16Array(newJ[p].length * 4) : new Uint8Array(newJ[p].length * 4), Wa = new Uint8Array(newW[p].length * 4);
    newJ[p].forEach((js, i) => js.forEach((j, k) => { Ja[i * 4 + k] = j; Wa[i * 4 + k] = Math.round(newW[p][i][k] * 255); }));
    for (const k of ['JOINTS_0', 'WEIGHTS_0']) { const old = s.prim.getAttribute(k); s.prim.setAttribute(k, null); if (old && !old.listParents().some((x) => x !== root)) old.dispose(); }
    s.prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(Ja).setBuffer(buffer));
    s.prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(Wa).setNormalized(true).setBuffer(buffer));
  });
  await io().write(out, doc);
  return { groups: groups.length, changed, vertices: total / 3, same: await sameButSkin(site, out) };
}

// How much of the kept weighting a vertex takes: all of it inside the kept
// regions, none outside, eased across `band` either side of where the
// nearest kept line and the nearest other line are as near as each other.
//   dKeep, dOther: the point's distance from each; band: the half-width
export function keepShare(dKeep, dOther, band) {
  if (!Number.isFinite(dKeep)) return 0;
  if (!Number.isFinite(dOther)) return 1;
  const x = Math.min(1, Math.max(0, (dOther - dKeep) / (2 * band) + 0.5));
  return x * x * (3 - 2 * x);
}

// Two weightings of one file made one: the rigger's (`next`) everywhere but
// the regions named in `keep` (bones, each region the vertices nearest its
// line, as skin-clip-check.mjs reads them), where the file's own (`site`)
// stay, eased across a band of 1.5% of the figure's height. Both must be the
// same file with only their weights apart (put's output and its source).
export async function merge(site, next, out, keep, { band = 0.015 } = {}) {
  const { segmentsOf, segmentDistance, isHelper } = await import('./skin-clip-check.mjs');
  const [a, b] = [await io().read(site), await io().read(next)];
  const joints = a.getRoot().listSkins()[0]?.listJoints();
  if (!joints) throw new Error(`${site} has no skin`);
  const namesB = b.getRoot().listSkins()[0].listJoints().map((j) => j.getName());
  if (joints.map((j) => j.getName()).join() !== namesB.join()) throw new Error('the two files’ skeletons differ');
  const missing = keep.filter((n) => !joints.some((j) => j.getName() === n));
  if (missing.length) throw new Error(`no bone ${missing.join(', ')}`);
  const at = (j) => j.getWorldMatrix().slice(12, 15);
  const segs = segmentsOf(joints.map((j) => {
    const kids = j.listChildren().filter((c) => joints.includes(c));
    return { at: at(j), end: kids.length ? at(kids[0]) : at(j), real: !isHelper(j.getName(), kids.length > 0), child: kids.length ? joints.indexOf(kids[0]) : -1, parent: joints.indexOf(j.getParentNode()) };
  }));
  const kept = new Set(keep.map((n) => joints.findIndex((j) => j.getName() === n)));
  const pa = (await standing(a)).filter((s) => s.prim.getAttribute('JOINTS_0'));
  const pb = (await standing(b)).filter((s) => s.prim.getAttribute('JOINTS_0'));
  const ys = pa.flatMap((s) => Array.from({ length: s.pos.length / 3 }, (_, i) => s.pos[i * 3 + 1]));
  const tall = Math.max(...ys) - Math.min(...ys);
  const root = a.getRoot(), buffer = root.listBuffers()[0];
  let mixed = 0, taken = 0, count = 0;
  pa.forEach((s, p) => {
    const Ja = s.prim.getAttribute('JOINTS_0'), Wa = s.prim.getAttribute('WEIGHTS_0');
    const Jb = pb[p].prim.getAttribute('JOINTS_0'), Wb = pb[p].prim.getAttribute('WEIGHTS_0');
    const n = Ja.getCount(), big = joints.length > 255;
    const J = big ? new Uint16Array(n * 4) : new Uint8Array(n * 4), W = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const q = [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]];
      let dKeep = Infinity, dOther = Infinity;
      segs.forEach((g, k) => { if (!g) return; const d = segmentDistance(q, g[0], g[1]); if (kept.has(k)) dKeep = Math.min(dKeep, d); else dOther = Math.min(dOther, d); });
      const t = keepShare(dKeep, dOther, band * tall);
      const ja = Ja.getElement(i, []), wa = Wa.getElement(i, []), jb = Jb.getElement(i, []), wb = Wb.getElement(i, []);
      const four = bytesOf(averageInfluences([[ja, wa.map((w) => w * t)], [jb, wb.map((w) => w * (1 - t))]]));
      four.forEach(([j, w], k) => { J[i * 4 + k] = j; W[i * 4 + k] = w; });
      count++; if (t >= 1) taken++; else if (t > 0) mixed++;
    }
    for (const k of ['JOINTS_0', 'WEIGHTS_0']) { const old = s.prim.getAttribute(k); s.prim.setAttribute(k, null); if (old && !old.listParents().some((x) => x !== root)) old.dispose(); }
    s.prim.setAttribute('JOINTS_0', a.createAccessor().setType('VEC4').setArray(J).setBuffer(buffer));
    s.prim.setAttribute('WEIGHTS_0', a.createAccessor().setType('VEC4').setArray(W).setNormalized(true).setBuffer(buffer));
  });
  await io().write(out, a);
  return { vertices: count, kept: taken, mixed, same: await sameButSkin(site, out) };
}

// What put promises to keep, read back from both files: every image's bytes,
// every material, each primitive's UVs and (for weights) its positions and
// the clips, the largest difference of each.
export async function sameButSkin(site, out) {
  const [a, b] = [await io().read(site), await io().read(out)];
  const hash = (d) => d.getRoot().listTextures().map((t) => Buffer.from(t.getImage() ?? []).toString('base64')).sort().join();
  const mats = (d) => JSON.stringify(d.getRoot().listMaterials().map((m) => [m.getName(), m.getBaseColorFactor(), m.getMetallicFactor(), m.getRoughnessFactor(), m.getEmissiveFactor(), m.getAlphaMode(), m.getDoubleSided(), m.getBaseColorTexture()?.getName(), m.getNormalTexture()?.getName()]));
  const prims = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
  const diff = (x, y) => { if (!x || !y || x.length !== y.length) return Infinity; let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i])); return m; };
  const [pa, pb] = [prims(a), prims(b)];
  let uv = 0, pos = 0;
  if (pa.length !== pb.length) uv = pos = Infinity;
  else pa.forEach((p, i) => {
    uv = Math.max(uv, diff(p.getAttribute('TEXCOORD_0')?.getArray(), pb[i].getAttribute('TEXCOORD_0')?.getArray()) || 0);
    if (a.getRoot().listSkins().length) pos = Math.max(pos, diff(p.getAttribute('POSITION').getArray(), pb[i].getAttribute('POSITION').getArray()));
  });
  const clips = (d) => d.getRoot().listAnimations().map((x) => x.getName()).join();
  // where and how big three draws each, at rest: the box's corners, as a share of its size
  const box = async (d) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const { pos } of await standing(d)) for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
    return [...lo, ...hi];
  };
  const [ba, bb] = [await box(a), await box(b)];
  const size = Math.hypot(ba[3] - ba[0], ba[4] - ba[1], ba[5] - ba[2]);
  const place = Math.max(...ba.map((x, i) => Math.abs(x - bb[i]))) / size;
  return { images: hash(a) === hash(b), materials: mats(a) === mats(b), uv, pos, place, clips: clips(a) === clips(b) || !a.getRoot().listSkins().length };
}

async function main() {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'prep') await prep(rest[0], rest[1]);
  else if (cmd === 'put') {
    const r = await put(rest[0], rest[1], rest[2], { idle: rest.includes('--idle') });
    console.log(`${r.mode}: ${r.joints} joints over ${r.vertices} vertices; the rigger's mesh off by ${(r.fit.mean * 100).toFixed(3)}% on average, ${(r.fit.worst * 100).toFixed(2)}% at worst`);
    console.log(`kept: images ${r.same.images ? 'same bytes' : 'CHANGED'}, materials ${r.same.materials ? 'same' : 'CHANGED'}, clips ${r.same.clips ? 'same' : 'CHANGED'}, UVs within ${r.same.uv.toExponential(1)}, ${r.mode === 'weights' ? `positions within ${r.same.pos.toExponential(1)}, ` : ''}its box where it was within ${(r.same.place * 100).toFixed(2)}% of its size`);
  } else if (cmd === 'weld') {
    const r = await weld(rest[0], rest[1]);
    console.log(`weld: ${r.groups} places where vertices stand together over ${r.vertices} vertices; ${r.changed} vertices given their place's one weighting`);
    console.log(`kept: images ${r.same.images ? 'same bytes' : 'CHANGED'}, materials ${r.same.materials ? 'same' : 'CHANGED'}, clips ${r.same.clips ? 'same' : 'CHANGED'}, UVs within ${r.same.uv.toExponential(1)}, positions within ${r.same.pos.toExponential(1)}, its box where it was within ${(r.same.place * 100).toFixed(2)}% of its size`);
  } else if (cmd === 'merge') {
    const i = rest.indexOf('--keep');
    const keep = i >= 0 ? rest[i + 1].split(',') : [];
    const r = await merge(rest[0], rest[1], rest[2], keep);
    console.log(`merge: of ${r.vertices} vertices ${r.kept} keep the file's own weights, ${r.mixed} ease between, the rest take the rigger's`);
    console.log(`kept: images ${r.same.images ? 'same bytes' : 'CHANGED'}, materials ${r.same.materials ? 'same' : 'CHANGED'}, clips ${r.same.clips ? 'same' : 'CHANGED'}, UVs within ${r.same.uv.toExponential(1)}, positions within ${r.same.pos.toExponential(1)}, its box where it was within ${(r.same.place * 100).toFixed(2)}% of its size`);
  } else console.log('node scripts/rig-weights.mjs prep <site.glb> <plain.glb> | put <site.glb> <rigger.glb> <out.glb> [--idle] | weld <site.glb> <out.glb> | merge <site.glb> <put.glb> <out.glb> --keep Bone,Bone');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
