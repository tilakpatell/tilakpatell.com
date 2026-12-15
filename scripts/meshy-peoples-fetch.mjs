// meshy-peoples.mjs's free steps: a people's body, its clips and its ship
// from what Meshy made into the site, and a look at what's there. Apart
// from the calls so a file Meshy made long ago (or any GLB at all) can be
// put through the same cut:
//
//   node scripts/meshy-peoples-fetch.mjs --try <plan> <in.glb> <out.glb> [--ship] [--piece name=<piece.glb> …]
//
// The cut, a body or a ship:
//   - a pack's skinned model: fitted by a node over its roots (fitRoot),
//     `height` tall or `length` long, its own clips kept
//   - not rigged: its vertices turned (`turn`, degrees about y), centred
//     and scaled so its longest side is `length` (the serpent laid along z)
//   - its three main colours (castMask over its colour map, where its UVs
//     fall) written in each
//     material's extras as `castMask`, which lib/three/castLookNodes reads
//     (three puts extras in material.userData) to tint each texel by the
//     one it's nearest: the tint mask, at the texture's own detail, in no
//     bytes of its own
//   - the serpent: a chain of `bones` joints along z, each vertex weighed
//     to the two either side of it (chainWeights)
//   - the biped's heavy: each armour piece fitted over the body's vertices
//     that follow its bones (fitPiece), hung on its bone as `kit:<name>`
//     with `{ kit: name, hidden: true }` in its extras (userData.kit:
//     lib/three/castLookNodes shows it when a look wears it)
//   - webReady (simplified to `tris`, WebP at `tex`, meshopt), then held
//     to MAX_BYTES

import { dequantize, mergeDocuments } from '@gltf-transform/functions';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { io as webIo, webReady } from './gen3d/web.mjs';

const sceneOf = (doc) => doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];

// every primitive's positions (and normals) through `m`, in place: a static model's transform made its geometry
function bake(doc, m) {
  const n = new THREE.Matrix3().getNormalMatrix(m);
  const v = new THREE.Vector3();
  const done = new Set();
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      for (const [name, normal] of [['POSITION', false], ['NORMAL', true]]) {
        const a = prim.getAttribute(name);
        if (!a || done.has(a)) continue;
        done.add(a);
        const arr = a.getArray();
        for (let i = 0; i < arr.length; i += 3) {
          v.set(arr[i], arr[i + 1], arr[i + 2]);
          if (normal) v.applyMatrix3(n).normalize();
          else v.applyMatrix4(m);
          arr.set([v.x, v.y, v.z], i);
        }
        a.setArray(arr);
      }
    }
}

function boundsOf(doc) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const arr = prim.getAttribute('POSITION').getArray();
      for (let i = 0; i < arr.length; i++) {
        min[i % 3] = Math.min(min[i % 3], arr[i]);
        max[i % 3] = Math.max(max[i % 3], arr[i]);
      }
    }
  return { min, max };
}

// a static model's nodes flattened into its vertices, turned, centred and scaled to `length`
// (`along: 'z'`: its longest side laid along z, the serpent's chain's axis)
async function normalise(doc, { length = 1, turn = 0, along } = {}) {
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    bake(doc, new THREE.Matrix4().fromArray(node.getWorldMatrix()));
  }
  for (const node of doc.getRoot().listNodes()) node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  let b = boundsOf(doc);
  if (along === 'z') {
    const size = b.max.map((x, i) => x - b.min[i]);
    const long = size.indexOf(Math.max(...size));
    if (long === 0) bake(doc, new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    if (long === 1) bake(doc, new THREE.Matrix4().makeRotationX(Math.PI / 2));
  }
  if (turn) bake(doc, new THREE.Matrix4().makeRotationY((turn * Math.PI) / 180));
  b = boundsOf(doc);
  const size = b.max.map((x, i) => x - b.min[i]);
  const k = length / Math.max(...size);
  bake(doc, new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(...b.max.map((x, i) => -(x + b.min[i]) / 2))));
  return size.map((x) => +(x * k).toFixed(3));
}

// each material's three main colours, from its colour map where the model's own UVs fall (a
// pack's models share one atlas of many colours: the whole map's would be the atlas's, not
// the model's), in its extras
async function maskOf(doc, castMask) {
  const { default: sharp } = await import('sharp');
  const SIDE = 96;
  const out = [];
  for (const mat of doc.getRoot().listMaterials()) {
    const tex = mat.getBaseColorTexture();
    if (!tex) continue;
    const { data } = await sharp(Buffer.from(tex.getImage())).resize(SIDE, SIDE, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (u, v) => {
      const x = Math.min(SIDE - 1, Math.max(0, Math.floor((((u % 1) + 1) % 1) * SIDE)));
      const y = Math.min(SIDE - 1, Math.max(0, Math.floor((((v % 1) + 1) % 1) * SIDE)));
      const i = (y * SIDE + x) * 3;
      return [data[i], data[i + 1], data[i + 2]];
    };
    const texels = [];
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const uv = prim.getMaterial() === mat && prim.getAttribute('TEXCOORD_0');
        if (!uv) continue;
        const e = [];
        // (a vertex a texel: enough to weigh the colours by how much of the body wears them)
        for (let i = 0; i < uv.getCount(); i++) texels.push(at(...uv.getElement(i, e)));
      }
    if (!texels.length) for (let i = 0; i < data.length; i += 3) texels.push([data[i], data[i + 1], data[i + 2]]);
    const centres = castMask(texels, { seed: 1 });
    mat.setExtras({ ...mat.getExtras(), castMask: centres });
    out.push(centres);
  }
  return out;
}

// the serpent's chain: `n` joints from the tail (−z) to the head (+z), every vertex weighed to two
function chain(doc, n, chainWeights) {
  const b = boundsOf(doc);
  const [z0, z1] = [b.min[2], b.max[2]];
  const step = (z1 - z0) / (n - 1);
  const root = doc.createNode('chain');
  const joints = [];
  for (let i = 0; i < n; i++) {
    const j = doc.createNode(`chain${String(i).padStart(2, '0')}`).setTranslation(i ? [0, 0, step] : [0, 0, z0]);
    (i ? joints[i - 1] : root).addChild(j);
    joints.push(j);
  }
  const inverse = new Float32Array(n * 16);
  for (let i = 0; i < n; i++) inverse.set(new THREE.Matrix4().makeTranslation(0, 0, -(z0 + i * step)).toArray(), i * 16);
  const buffer = doc.getRoot().listBuffers()[0];
  const skin = doc.createSkin('chain').setSkeleton(root).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(inverse).setBuffer(buffer));
  for (const j of joints) skin.addJoint(j);
  sceneOf(doc).addChild(root);
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    node.setSkin(skin);
    for (const prim of node.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION').getArray();
      const count = pos.length / 3;
      const js = new Uint16Array(count * 4);
      const ws = new Float32Array(count * 4);
      for (let v = 0; v < count; v++) {
        const [a, c, wa, wc] = chainWeights(pos[v * 3 + 2], z0, z1, n);
        js.set([a, c, 0, 0], v * 4);
        ws.set([wa, wc, 0, 0], v * 4);
      }
      prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(js).setBuffer(buffer));
      prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(ws).setBuffer(buffer));
    }
  }
}

// the box of a skinned body's vertices (at rest, in the scene's space) that follow `bones` by half or more
function partBox(doc, bones) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const v = new THREE.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const skin = node.getSkin();
    if (!skin || !node.getMesh()) continue;
    const of = new Set(skin.listJoints().map((j, i) => (bones.includes(j.getName()) ? i : -1)).filter((i) => i >= 0));
    // (a skinned mesh's own node is ignored, as glTF says: a vertex at rest is where its joint's
    // world turn times its inverse bind puts it, the joints of a vertex agreeing at rest)
    const ibm = skin.getInverseBindMatrices();
    const rest = skin.listJoints().map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
    for (const prim of node.getMesh().listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const js = prim.getAttribute('JOINTS_0');
      const ws = prim.getAttribute('WEIGHTS_0');
      const j = [];
      const w = [];
      const p = [];
      for (let i = 0; i < pos.getCount(); i++) {
        js.getElement(i, j);
        ws.getElement(i, w);
        let mine = 0;
        for (let k = 0; k < 4; k++) if (of.has(j[k])) mine += w[k];
        if (mine < 0.5) continue;
        v.fromArray(pos.getElement(i, p)).applyMatrix4(rest[j[w.indexOf(Math.max(...w))]]);
        [v.x, v.y, v.z].forEach((x, c) => {
          min[c] = Math.min(min[c], x);
          max[c] = Math.max(max[c], x);
        });
      }
    }
  }
  if (!(min[0] < max[0])) throw new Error(`no vertex follows ${bones.join(', ')}`);
  return { min, max };
}

// an armour piece (its own document, normalised) fitted over the part its bones move, hung on the
// bone as kit:<name>, hidden (extras.hidden: the variation module shows it)
async function hang(doc, pieceDoc, { name, bone, bones, pad, mirror }, fitPiece) {
  await pieceDoc.transform(dequantize());
  await normalise(pieceDoc, { length: 1 });
  const fit = fitPiece(partBox(doc, bones), boundsOf(pieceDoc), { pad });
  const joint = doc.getRoot().listNodes().find((n) => n.getName() === bone);
  if (!joint) throw new Error(`no bone ${bone}`);
  const map = mergeDocuments(doc, pieceDoc);
  const scene = map.get(sceneOf(pieceDoc));
  // (three's loader strips a node name's dots and colons: the piece's name is in its extras too, as userData.kit)
  const piece = doc.createNode(`kit:${name}`).setExtras({ kit: name, hidden: true });
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    piece.addChild(child);
  }
  scene.dispose();
  // (its place in the bone's space: the bone's rest turned back out of the world's)
  const want = new THREE.Matrix4().compose(new THREE.Vector3(...fit.offset), new THREE.Quaternion(), new THREE.Vector3(mirror ? -fit.scale : fit.scale, fit.scale, fit.scale));
  const local = new THREE.Matrix4().fromArray(joint.getWorldMatrix()).invert().multiply(want);
  const t = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  local.decompose(t, q, s);
  piece.setTranslation(t.toArray()).setRotation(q.toArray()).setScale(s.toArray());
  joint.addChild(piece);
  // (the merge's other buffers folded into the body's one)
  const [keep, ...rest] = doc.getRoot().listBuffers();
  for (const a of doc.getRoot().listAccessors()) if (rest.includes(a.getBuffer())) a.setBuffer(keep);
  for (const b of rest) b.dispose();
}

// a skinned model (a pack's, its clips its own) fitted by a node over its roots, not by its
// vertices, which its bind matrices hold: `height` tall with its feet at 0, or `length` along
// its longest side and centred; its own clips kept
function fitRoot(doc, { height, length }) {
  const scene = sceneOf(doc);
  const b = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const skin = node.getSkin();
    const ibm = skin?.getInverseBindMatrices();
    const rest = skin?.listJoints().map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
    const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const js = prim.getAttribute('JOINTS_0');
      const ws = prim.getAttribute('WEIGHTS_0');
      const p = [];
      const j = [];
      const w = [];
      for (let i = 0; i < pos.getCount(); i++) {
        v.fromArray(pos.getElement(i, p));
        if (skin && js) {
          js.getElement(i, j);
          ws.getElement(i, w);
          v.applyMatrix4(rest[j[w.indexOf(Math.max(...w))]]);
        } else v.applyMatrix4(world);
        b.expandByPoint(v);
      }
    }
  }
  const size = b.getSize(new THREE.Vector3());
  const k = height ? height / size.y : (length ?? 1) / Math.max(size.x, size.y, size.z);
  const c = b.getCenter(new THREE.Vector3());
  const fit = doc.createNode('fit').setScale([k, k, k]).setTranslation([-c.x * k, height ? -b.min.y * k : -c.y * k, -c.z * k]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    fit.addChild(child);
  }
  scene.addChild(fit);
  return size.toArray().map((x) => +(x * k).toFixed(3));
}

const trianglesOf = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);

// one model through the cut: `a` its table entry ({ rig, tris, tex, length, turn, bones, pieces }), `pieces` { name: piece GLB path }
// an armour piece's triangles: a heavy's four are about half its body's again
export const PIECE_TRIS = 2500;

// a document simplified to about `tris`, nothing else (webReady's loosening bound, without its
// compression, so the body can still have armour fitted to it)
async function simplifyTo(doc, tris) {
  const { simplify, weld } = await import('@gltf-transform/functions');
  const { MeshoptSimplifier } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;
  await doc.transform(weld());
  for (const error of [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1]) {
    const now = trianglesOf(doc);
    if (now <= tris * 1.05) break;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / now), error, lockBorder: false }));
  }
}

export async function cut(raw, out, a, { ship = false, pieces = {}, maxBytes, ctx }) {
  const io = await webIo();
  const doc = await io.read(raw);
  // (a quantised file's positions are whole numbers: baked as they are, a turn or a scale would be lost)
  await doc.transform(dequantize());
  // (a pack's model keeps its own clips; Meshy's come in files of their own)
  if (!a.pack) for (const anim of doc.getRoot().listAnimations()) anim.dispose();
  const rigged = !ship && (a.rig === 'biped' || a.rig === 'quadruped');
  const skinned = doc.getRoot().listSkins().length > 0;
  const size = a.pack && skinned ? fitRoot(doc, a) : rigged ? null : await normalise(doc, { length: a.length ?? 1, turn: a.turn ?? 0, along: !ship && a.rig === 'chain' ? 'z' : undefined });
  const mask = await maskOf(doc, ctx.castMask);
  if (!ship && a.rig === 'chain') chain(doc, a.bones, ctx.chainWeights);
  // the body cut to its plan's triangles before any armour is hung, and each piece to its own
  // (cut together, the simplifier took the body to 3,988 and left the hidden armour 20,000)
  await simplifyTo(doc, a.tris);
  if (!ship)
    for (const [name, file] of Object.entries(pieces)) {
      const p = a.pieces[name];
      const from = p.from ? pieces[p.from] ?? file : file;
      const piece = await io.read(from);
      await piece.transform(dequantize());
      await simplifyTo(piece, PIECE_TRIS);
      await hang(doc, piece, { name, ...p }, ctx.fitPiece);
    }
  // (cut already: this only compresses, the maps to `tex`)
  await webReady(doc, { tris: Infinity, tex: a.tex });
  await mkdir(dirname(out), { recursive: true });
  await io.write(out, doc);
  const bytes = (await stat(out)).size;
  if (bytes > maxBytes) throw new Error(`${out}: ${(bytes / 1048576).toFixed(2)} MB, over ${(maxBytes / 1048576).toFixed(1)} MB`);
  return { bytes, tris: trianglesOf(doc), size, mask };
}

// A far cut: the committed model cut to `tris` by meshoptimizer's sloppy simplifier, which a thin
// part (a swarm's wings) does not hold up as the careful one does; each primitive keeps its share.
// `out` null: measured, not written. → { tris, bytes }
export async function farCut(file, out, tris) {
  const io = await webIo();
  const doc = await io.read(file);
  await doc.transform(dequantize());
  // (the armour a heavy wears, hidden on the body's bones, is not the crowd's: left out)
  for (const node of doc.getRoot().listNodes()) if (node.getName().startsWith('kit:')) node.getMesh()?.dispose() ?? node.dispose();
  const { MeshoptSimplifier } = await import('meshoptimizer');
  await MeshoptSimplifier.ready;
  const total = trianglesOf(doc);
  // (each vertex keeps its colour from its own place on the colour map, as the galaxy's far copies
  // do: the sloppy cut joins triangles across the map's seams, which a map would smear)
  const { default: sharp } = await import('sharp');
  const pixels = new Map();
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      const tex = mat?.getBaseColorTexture();
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!tex || !uv) continue;
      if (!pixels.has(tex)) pixels.set(tex, await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
      const { data, info } = pixels.get(tex);
      const f = mat.getBaseColorFactor();
      const n = uv.getCount();
      const colour = new Float32Array(n * 4);
      const t = [0, 0];
      for (let i = 0; i < n; i++) {
        uv.getElement(i, t);
        const x = Math.min(info.width - 1, Math.max(0, Math.floor((t[0] - Math.floor(t[0])) * info.width)));
        const y = Math.min(info.height - 1, Math.max(0, Math.floor((t[1] - Math.floor(t[1])) * info.height)));
        const o = (y * info.width + x) * 3;
        // (sRGB bytes to linear, as glTF's vertex colours are)
        for (let k = 0; k < 3; k++) colour[4 * i + k] = ((data[o + k] / 255) ** 2.2) * f[k];
        colour[4 * i + 3] = 1;
      }
      prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(colour).setBuffer(uv.getBuffer()));
      mat.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null).setBaseColorFactor([1, 1, 1, f[3]]);
    }
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      if (!idx || !pos) continue;
      const target = Math.max(3, Math.floor((idx.getCount() * tris) / total / 3) * 3);
      const [cut] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, null, target, 1);
      idx.setArray(new Uint32Array(cut));
    }
  const { prune, weld } = await import('@gltf-transform/functions');
  await doc.transform(weld(), prune());
  if (!out) return { tris: trianglesOf(doc), bytes: 0 };
  await webReady(doc, { tris, tex: 256 });
  await io.write(out, doc);
  return { tris: trianglesOf(doc), bytes: (await stat(out)).size };
}

// Meshy's clip files carry their armature turned (+90° about x) and their root bone turned back
// (−90°), where the rigged model's armature and root are both level: a clip's root keys, played
// under the model's level armature, stood the hunter on its tail. The armature's turn and offset
// are baked into its children's keys and its own place, and the armature left level, so a key
// means what it meant. (exported for its test)
export function levelArmature(doc) {
  const skin = doc.getRoot().listSkins()[0];
  if (!skin) return 0;
  const joints = new Set(skin.listJoints());
  const arm = joints.size && [...joints][0].listParents().find((p) => p.propertyType === 'Node' && !joints.has(p));
  if (!arm) return 0;
  const [qx, qy, qz, qw] = arm.getRotation();
  const t0 = arm.getTranslation();
  if (Math.abs(qw) > 0.99999 && Math.hypot(...t0) < 1e-6) return 0;
  // q · v · q⁻¹, and q · r
  const turn = ([x, y, z]) => {
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
    return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
  };
  const mul = ([bx, by, bz, bw]) => [qw * bx + qx * bw + qy * bz - qz * by, qw * by - qx * bz + qy * bw + qz * bx, qw * bz + qx * by - qy * bx + qz * bw, qw * bw - qx * bx - qy * by - qz * bz];
  const move = (v) => turn(v).map((x, i) => x + t0[i]);
  const children = arm.listChildren();
  let n = 0;
  for (const c of children) {
    c.setTranslation(move(c.getTranslation()));
    c.setRotation(mul(c.getRotation()));
  }
  for (const anim of doc.getRoot().listAnimations())
    for (const ch of anim.listChannels()) {
      if (!children.includes(ch.getTargetNode())) continue;
      const out = ch.getSampler().getOutput();
      const a = out.getArray().slice();
      const path = ch.getTargetPath();
      if (path === 'rotation') for (let i = 0; i < a.length; i += 4) a.set(mul([a[i], a[i + 1], a[i + 2], a[i + 3]]), i);
      else if (path === 'translation') for (let i = 0; i < a.length; i += 3) a.set(move([a[i], a[i + 1], a[i + 2]]), i);
      else continue;
      // (an output shared with another channel is copied, so it is turned once)
      ch.getSampler().setOutput(out.clone().setArray(a));
      n++;
    }
  arm.setRotation([0, 0, 0, 1]).setTranslation([0, 0, 0]);
  return n;
}

// a clip file: the skeleton and its one clip, compressed; `pick` { index, name }: the one clip
// kept of a file that holds several (Meshy's animations task gives every action in one GLB, in
// the order they were asked), under the plan's name for it
async function clipFile(raw, out, pick = null) {
  const io = await webIo();
  const doc = await io.read(raw);
  const { meshopt, prune } = await import('@gltf-transform/functions');
  const { MeshoptEncoder } = await import('meshoptimizer');
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  levelArmature(doc);
  if (pick) {
    const all = doc.getRoot().listAnimations();
    if (!all[pick.index]) throw new Error(`${raw}: no clip ${pick.index} (${all.length} in it)`);
    all.forEach((c, i) => (i === pick.index ? c.setName(pick.name) : c.dispose()));
  }
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(out, doc);
}

const urlsIn = (x, out = []) => {
  if (typeof x === 'string' && /^https?:.*\.glb(\?|$)/.test(x)) out.push(x);
  else if (x && typeof x === 'object') for (const v of Object.values(x)) urlsIn(v, out);
  return out;
};

export async function fetchPeople(n, s, ctx) {
  const { wait, download, RAW, OUT, MAX_BYTES, PLANS, SHIPS, credit } = ctx;
  const a = PLANS[n];
  const e = s[n] ?? {};
  const credits = JSON.parse(await readFile(join(OUT, '..', '..', '..', 'games', 'credits.json'), 'utf8'));
  if (e.body) {
    const rigged = a.rig === 'biped' || a.rig === 'quadruped';
    if (rigged && !e.rig) throw new Error(`${n}: rig it first`);
    const t = await wait(rigged ? e.rig : e.body, n);
    const url = rigged ? t.result?.rigged_character_glb_url ?? t.output?.rigged_character_glb_url ?? t.rigged_character_glb_url : t.model_urls?.glb ?? t.output?.model_urls?.glb;
    const raw = join(RAW, `${n}.glb`);
    if (!existsSync(raw)) await download(url, raw);
    const pieces = {};
    for (const [name, id] of Object.entries(e.pieces ?? {})) {
      const file = join(RAW, `${n}-${name}.glb`);
      if (!existsSync(file)) {
        const t = await wait(id, name);
        // (v2's tasks route puts a model's urls in `output`)
        await download(t.model_urls?.glb ?? t.output?.model_urls?.glb, file);
      }
      pieces[name] = file;
    }
    for (const [name, p] of Object.entries(a.pieces ?? {})) if (p.from && pieces[p.from]) pieces[name] = pieces[p.from];
    const r = await cut(raw, join(OUT, `${n}.glb`), a, { pieces, maxBytes: MAX_BYTES, ctx });
    console.log(`fetch    ${n.padEnd(10)} ${r.tris} tris, ${(r.bytes / 1024).toFixed(0)} KB${r.size ? `, ${r.size.join(' × ')}` : ''}`);
    credits[`meshy/peoples/${n}`] = { ...credit(n), id: e.body };
    // (a plan with `far`: its cut for a crowd past arm's length, beside it; the body's credit covers it)
    if (a.far) {
      const f = await farCut(join(OUT, `${n}.glb`), join(OUT, `${n}.far.glb`), a.far);
      console.log(`fetch    ${`${n}.far`.padEnd(10)} ${f.tris} tris, ${(f.bytes / 1024).toFixed(0)} KB`);
    }
    // the clips: Meshy's own walk and run with a rig, and the library's by name
    if (rigged) {
      const anim = t.result?.basic_animations ?? t.output?.basic_animations ?? t.basic_animations ?? {};
      const own = { walk: { url: anim.walking_armature_glb_url ?? anim.walking_glb_url }, run: { url: anim.running_armature_glb_url ?? anim.running_glb_url } };
      // (the library's clips, asked by name, come first: a quadruped's basic walk and run are empty)
      if (e.clips) {
        const urls = urlsIn(await wait(e.clips, `${n} clips`));
        Object.keys(a.clips).forEach((name, i) => (own[name] = urls.length === 1 ? { url: urls[0], pick: { index: i, name } } : { url: urls[i] }));
      }
      for (const [name, { url: u, pick }] of Object.entries(own)) {
        if (!u) continue;
        const rawClip = join(RAW, pick ? `${n}-clips.glb` : `${n}-${name}.glb`);
        if (!existsSync(rawClip)) await download(u, rawClip);
        await clipFile(rawClip, join(OUT, `${n}-${name}.glb`), pick);
        credits[`meshy/peoples/${n}-${name}`] = { ...credit(`${n}'s ${name} clip`), id: pick ? e.clips : e.rig };
        console.log(`clip     ${n}-${name}`);
      }
    }
  }
  if (e.ship) {
    const t = await wait(e.ship, `${n} ship`);
    const raw = join(RAW, `${n}-ship.glb`);
    if (!existsSync(raw)) await download(t.model_urls?.glb ?? t.output?.model_urls?.glb, raw);
    const r = await cut(raw, join(OUT, `${n}-ship.glb`), SHIPS[n], { ship: true, maxBytes: MAX_BYTES, ctx });
    console.log(`fetch    ${`${n}-ship`.padEnd(10)} ${r.tris} tris, ${(r.bytes / 1024).toFixed(0)} KB, ${r.size.join(' × ')}`);
    credits[`meshy/peoples/${n}-ship`] = { ...credit(`${n}'s ship`), id: e.ship };
  }
  await writeFile(join(OUT, '..', '..', '..', 'games', 'credits.json'), `${JSON.stringify(credits, null, 2)}\n`);
}

export async function lookPeople(n, OUT) {
  const io = await webIo();
  for (const f of [`${n}.glb`, `${n}-ship.glb`]) {
    const file = join(OUT, f);
    if (!existsSync(file)) continue;
    const doc = await io.read(file);
    const b = boundsOf(doc);
    console.log(`${f.padEnd(18)} ${trianglesOf(doc)} tris, ${((await stat(file)).size / 1024).toFixed(0)} KB, ${b.min.map((v, i) => (b.max[i] - v).toFixed(2)).join(' × ')}, joints ${doc.getRoot().listSkins()[0]?.listJoints().length ?? 0}, kit ${doc.getRoot().listNodes().filter((x) => x.getName().startsWith('kit:')).length}`);
  }
}

// --try: the cut on a file already on disk, nothing asked of Meshy
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain && process.argv[2] === '--try') {
  const m = await import('./meshy-peoples.mjs');
  const [plan, from, to] = process.argv.slice(3);
  const ship = process.argv.includes('--ship');
  const pieces = Object.fromEntries(process.argv.filter((x, i) => process.argv[i - 1] === '--piece').map((x) => x.split('=')));
  const a = ship ? m.SHIPS[plan] : m.PLANS[plan];
  const r = await cut(from, to, a, { ship, pieces, maxBytes: m.MAX_BYTES, ctx: m });
  console.log(`${to}: ${r.tris} tris, ${(r.bytes / 1024).toFixed(0)} KB${r.size ? `, ${r.size.join(' × ')}` : ''}, mask ${JSON.stringify(r.mask)}`);
}
