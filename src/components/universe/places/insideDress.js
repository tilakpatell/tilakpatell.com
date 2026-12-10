// A station's inside dressed in its kit: insideKit.js's items drawn with
// the family's Meshy models (scripts/meshy-interiors.mjs), one instanced
// mesh a piece whatever the station's size, so the kit costs a dozen draws.
// Each instance is its model stretched to its item ('fill': to w × h × d;
// 'contain': one scale, its back to the back of its box), its foot on the
// item's. Only the rooms the stream shows are drawn: the rooms library's
// plan (src/lib/rooms/stream.js), asked by insideScene.js as you walk, so a
// room behind a shut door costs nothing; the models are a family's, shared
// by every room, so building a room is only its instances (no geometry is
// made as you walk, and no frame stalls on one).
//
// The models: the full cut on the high and ultra levels, the light one
// (`lo`, 512 maps) below; fetched through the page's model cache once a
// dock starts and let go of when it ends (forgetGLTF, so their pictures
// leave the chip: a family's full kit is about 100 MB there, its light one
// a quarter of it). A piece whose model fails stands as nothing: the room's
// plain walls are behind it all the same.
//
// The door leaves are a piece too, two a door, placed by insideScene.js's
// doors(state) as they slide (leaves(list)).
//
// KIT_PIECES: the pieces a family's kit has, in the order they load
// kitUrl(family, piece, tier) → the model's URL
// createDress(items, { family, tier, load?, forget? }) → {
//   root,                       the instanced meshes (add it to the rooms' group)
//   ready,                      a promise: every model in hand, or given up
//   show(rooms),                draws the items of these rooms (a Set of ids; null: every room)
//   leaves(list) → bool         the door leaves as boxes [{ x, y, z, w, h, d, yaw }] (y the foot), drawn by the leaf's
//                               model; false while it isn't in (the caller draws its own)
//   has(piece) → bool,          whether a piece's model is in
//   counts() → { [piece]: n },  instances drawn now
//   dispose()
// }

import * as THREE from 'three';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';

export const KIT_PIECES = Object.freeze(['wall', 'panel', 'doorway', 'pillar', 'leaf', 'rail', 'window', 'pad', 'stall', 'bar', 'terminal', 'crates']);
const FULL = new Set(['high', 'ultra']);
export const kitUrl = (family, piece, tier = 'high') => `/models/universe/inside/${family}-${piece}${FULL.has(tier) ? '' : 'lo'}.glb`;

// (a meshopt file's positions and normals come quantized: baked into floats before a transform)
const floats = (attr) => {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, attr.itemSize);
};

// a model's meshes in metres, its foot's middle at the origin, and its size
function partsOf(scene) {
  scene.updateMatrixWorld(true);
  const parts = [];
  const box = new THREE.Box3();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(o.geometry.attributes)) g.setAttribute(name, name === 'position' || name === 'normal' ? floats(attr) : attr);
    if (o.geometry.index) g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox();
    box.union(g.boundingBox);
    // (its own copy of the material: the cache's original stays as it was)
    parts.push({ geometry: g, material: [o.material].flat()[0].clone() });
  });
  if (!parts.length) return null;
  const mid = box.getCenter(new THREE.Vector3());
  for (const p of parts) {
    p.geometry.translate(-mid.x, -box.min.y, -mid.z);
    p.geometry.computeBoundingSphere();
  }
  const size = box.getSize(new THREE.Vector3());
  return { parts, size: [Math.max(size.x, 1e-3), Math.max(size.y, 1e-3), Math.max(size.z, 1e-3)] };
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// an item's instance matrix, given its model's size
export function placeItem(it, size, out = new THREE.Matrix4()) {
  const [bw, bh, bd] = size;
  q.setFromAxisAngle(UP, it.yaw);
  if (it.fit === 'contain') {
    const k = Math.min(it.w / bw, it.d / bd, it.h ? it.h / bh : Infinity);
    const back = (it.d - bd * k) / 2; // (its back to the box's back)
    p.set(it.x - Math.sin(it.yaw) * back, it.y, it.z - Math.cos(it.yaw) * back);
    s.set(k, k, k);
  } else {
    p.set(it.x, it.y, it.z);
    s.set(it.w / bw, it.h / bh, it.d / bd);
  }
  return out.compose(p, q, s);
}

export function createDress(items, { family = 'own', tier = 'high', load = loadGLTF, forget = forgetGLTF } = {}) {
  const root = new THREE.Group();
  root.name = 'inside-kit';
  const byPiece = new Map(); // piece → [item]
  for (const it of items) {
    if (!byPiece.has(it.piece)) byPiece.set(it.piece, []);
    byPiece.get(it.piece).push(it);
  }
  const models = new Map(); // piece → { meshes: [InstancedMesh], size, parts }
  const urls = [];
  let shown = null; // (the rooms drawn: null for every one)
  let doorLeaves = null;
  let gone = false;

  // a piece's instances: its items in the rooms shown
  const fill = (piece) => {
    const model = models.get(piece);
    if (!model || piece === 'leaf') return;
    let n = 0;
    for (const it of byPiece.get(piece) ?? []) {
      if (shown && !shown.has(it.room)) continue;
      placeItem(it, model.size, m4);
      for (const mesh of model.meshes) mesh.setMatrixAt(n, m4);
      n++;
    }
    for (const mesh of model.meshes) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  const placeLeaves = () => {
    const model = models.get('leaf');
    if (!model || !doorLeaves) return;
    doorLeaves.forEach((b, i) => {
      placeItem({ yaw: 0, ...b, fit: 'fill' }, model.size, m4);
      for (const mesh of model.meshes) if (i < mesh.instanceMatrix.count) mesh.setMatrixAt(i, m4);
    });
    for (const mesh of model.meshes) {
      mesh.count = Math.min(doorLeaves.length, mesh.instanceMatrix.count);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  // the pieces this inside has (and the leaves, if it has doors), each loaded on its own
  const wanted = KIT_PIECES.filter((piece) => byPiece.has(piece) || (piece === 'leaf' && items.some((it) => it.piece === 'doorway')));
  const ready = Promise.all(
    wanted.map(async (piece) => {
      const url = kitUrl(family, piece, tier);
      urls.push(url);
      const gltf = await (async () => load(url))().catch(() => null);
      if (gone || !gltf?.scene) return;
      const got = partsOf(gltf.scene);
      if (!got) return;
      // (the leaves: two a door; the rest: every item of the piece, the most it can show)
      const most = piece === 'leaf' ? Math.max(2, items.filter((it) => it.piece === 'doorway').length) : byPiece.get(piece).length;
      const meshes = got.parts.map(({ geometry, material }) => {
        const mesh = new THREE.InstancedMesh(geometry, material, most);
        mesh.name = `inside-kit-${piece}`;
        mesh.count = 0;
        mesh.frustumCulled = false; // (spread over the rooms: their sphere is the station's)
        root.add(mesh);
        return mesh;
      });
      models.set(piece, { meshes, size: got.size, parts: got.parts });
      if (piece === 'leaf') placeLeaves();
      else fill(piece);
    }),
  ).then(() => undefined);

  return {
    root,
    ready,
    show(rooms) {
      shown = rooms ? new Set(rooms) : null;
      for (const piece of models.keys()) fill(piece);
    },
    leaves(list) {
      doorLeaves = list;
      if (!models.has('leaf')) return false;
      placeLeaves();
      return true;
    },
    has: (piece) => models.has(piece),
    counts() {
      const out = {};
      for (const [piece, model] of models) out[piece] = model.meshes[0]?.count ?? 0;
      return out;
    },
    dispose() {
      gone = true;
      root.removeFromParent();
      for (const model of models.values()) {
        for (const mesh of model.meshes) mesh.dispose();
        for (const part of model.parts) {
          part.geometry.dispose();
          part.material.dispose();
        }
      }
      models.clear();
      for (const url of urls) forget(url);
    },
  };
}
