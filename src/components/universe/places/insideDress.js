// A station's inside dressed in its kit: insideKit.js's items drawn in a few
// dozen draws whatever the station's size. The architecture and the plain
// props are the family's kit from Quaternius's MegaKit
// (scripts/inside-megakit.mjs: walls, the rows over them, the floor's and
// ceiling's tiles, pillars, doorways and their leaves, windows, rails,
// terminals and crates, one file a family, the trim sheets they share held
// once): a piece is several of the kit's materials, and every piece's part
// in one material is one BatchedMesh, a draw a material (about ten), each
// instance culled on its own. The pad, the stalls and the bar are the
// family's Meshy models (scripts/meshy-interiors.mjs), a file each, one
// instanced mesh a part. Each instance is its model stretched to its item
// ('fill': to w × h × d; 'contain': one scale, its back to the back of its
// box), its foot on the item's. Only the rooms the stream shows are drawn:
// the rooms library's plan (src/lib/rooms/stream.js), asked by
// insideScene.js as you walk, so a room behind a shut door costs nothing;
// the models are a family's, shared by every room, so building a room is
// only showing its instances (no geometry is made as you walk, and no frame
// stalls on one).
//
// The models: the full cut on the high and ultra levels, the light one
// (`lo`) below: the kit's sheets KTX2 at 2,048 and 1,024 (about 50 MB and
// 13 MB on the chip), the Meshy models' maps WebP at 1,024 and 512; each at
// the tier's anisotropy (the model cache's sharpenTree). Fetched through the
// page's model cache once a dock starts and let go of when it ends
// (forgetGLTF, so their pictures leave the chip). A piece whose model fails
// stands as nothing: the room's plain walls and floors are behind it all the
// same.
//
// The door leaves are a piece too, two a door, placed by insideScene.js's
// doors(state) as they slide (leaves(list)).
//
// KIT_PIECES: the pieces a family's kit has, in the order they load
// MEGA: the pieces from the MegaKit's file (the rest are Meshy's, a file each)
// kitUrl(family, piece, tier) → the model's URL (a MegaKit piece's is its family's kit file, a node in it)
// createDress(items, { family, tier, batch?, load?, forget? }) → {   (batch: the renderer has WEBGL_multi_draw; without it
//                               the kit's pieces are drawn as the Meshy models are, one instanced mesh a part)
//   root,                       the batches and the instanced meshes (add it to the rooms' group)
//   ready,                      a promise: every model in hand, or given up
//   show(rooms),                draws the items of these rooms (a Set of ids; null: every room)
//   leaves(list) → bool         the door leaves as boxes [{ x, y, z, w, h, d, yaw }] (y the foot), drawn by the leaf's
//                               model; false while it isn't in (the caller draws its own)
//   has(piece) → bool,          whether a piece's model is in
//   part(piece) → partsOf's { parts, size } of a MegaKit piece, its own copy (the goods' crate and the loader's
//                               deck and rail are cut from them: kitCrate.js, haulDraw.js), or null till the kit's in
//   counts() → { [piece]: n },  instances drawn now
//   dispose()
// }

import * as THREE from 'three';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';

export const KIT_PIECES = Object.freeze(['wall', 'panel', 'floor', 'ceiling', 'doorway', 'pillar', 'leaf', 'rail', 'window', 'pad', 'stall', 'bar', 'terminal', 'crates']);
export const MEGA = new Set(['wall', 'panel', 'floor', 'ceiling', 'doorway', 'pillar', 'leaf', 'rail', 'window', 'terminal', 'crates']);
const FULL = new Set(['high', 'ultra']);
export const kitUrl = (family, piece, tier = 'high') => `/models/universe/inside/${MEGA.has(piece) ? `kit-${family}` : `${family}-${piece}`}${FULL.has(tier) ? '' : 'lo'}.glb`;

// (a meshopt file's positions and normals come quantized: baked into floats before a transform)
const floats = (attr) => {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, attr.itemSize);
};

// a model's meshes in metres, its foot's middle at the origin, and its size
export function partsOf(scene) {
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

// (a part as its batch holds it: floats, a uv, and a colour where any of the batch's parts has one, white where it hasn't)
function plain(g, colour) {
  const n = g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  const take = (name, size, fill) => {
    const src = g.attributes[name];
    const arr = new Float32Array(n * size).fill(fill);
    if (src) for (let i = 0; i < n; i++) for (let k = 0; k < Math.min(size, src.itemSize); k++) arr[i * size + k] = src.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  };
  take('position', 3, 0);
  take('normal', 3, 0);
  take('uv', 2, 0);
  if (colour) take('color', 3, 1);
  const index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  out.setIndex(new THREE.BufferAttribute(index, 1));
  if (!g.attributes.normal) out.computeVertexNormals();
  return out;
}

// (a material's batch: the kit's sheets are shared by its pieces, so its materials are by name)
const keyOf = (material) => material.name || material.uuid;

export function createDress(items, { family = 'own', tier = 'high', batch = true, load = loadGLTF, forget = forgetGLTF } = {}) {
  const root = new THREE.Group();
  root.name = 'inside-kit';
  const byPiece = new Map(); // piece → [item]
  for (const it of items) {
    if (!byPiece.has(it.piece)) byPiece.set(it.piece, []);
    byPiece.get(it.piece).push(it);
  }
  // piece → { size, n (instances drawn now), and either meshes: [InstancedMesh] (a Meshy model) or places: [{ mesh, ids }] (a MegaKit piece's parts in their batches) }
  const models = new Map();
  const batches = new Map(); // BatchedMesh → Set of its pieces
  const urls = new Set();
  let shown = null; // (the rooms drawn: null for every one)
  let doorLeaves = null;
  let kitScene = null; // (the MegaKit's file once it's in: its pieces lent, part())
  let gone = false;

  // a batch is drawn while any of its pieces has an instance shown
  const refresh = () => {
    for (const [mesh, pieces] of batches) mesh.visible = [...pieces].some((piece) => models.get(piece).n > 0);
  };
  // a piece's instances: its items in the rooms shown
  const fill = (piece) => {
    const model = models.get(piece);
    if (!model || piece === 'leaf') return;
    let n = 0;
    if (model.places) {
      byPiece.get(piece).forEach((it, k) => {
        const on = !shown || shown.has(it.room);
        if (on) n++;
        for (const { mesh, ids } of model.places) mesh.setVisibleAt(ids[k], on);
      });
      model.n = n;
      return;
    }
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
    model.n = n;
  };
  const placeLeaves = () => {
    const model = models.get('leaf');
    if (!model || !doorLeaves) return;
    if (model.places) {
      const most = model.places[0]?.ids.length ?? 0;
      for (let i = 0; i < most; i++) {
        const b = doorLeaves[i];
        if (b) placeItem({ yaw: 0, ...b, fit: 'fill' }, model.size, m4);
        for (const { mesh, ids } of model.places) {
          if (b) mesh.setMatrixAt(ids[i], m4);
          mesh.setVisibleAt(ids[i], Boolean(b));
        }
      }
      model.n = Math.min(doorLeaves.length, most);
      refresh();
      return;
    }
    doorLeaves.forEach((b, i) => {
      placeItem({ yaw: 0, ...b, fit: 'fill' }, model.size, m4);
      for (const mesh of model.meshes) if (i < mesh.instanceMatrix.count) mesh.setMatrixAt(i, m4);
    });
    for (const mesh of model.meshes) {
      mesh.count = Math.min(doorLeaves.length, mesh.instanceMatrix.count);
      mesh.instanceMatrix.needsUpdate = true;
    }
    model.n = model.meshes[0]?.count ?? 0;
  };

  // the pieces this inside has (and the leaves, if it has doors)
  const wanted = KIT_PIECES.filter((piece) => byPiece.has(piece) || (piece === 'leaf' && items.some((it) => it.piece === 'doorway')));
  // (the leaves: two a door; the rest: every item of the piece, the most it can show)
  const mostOf = (piece) => (piece === 'leaf' ? Math.max(2, items.filter((it) => it.piece === 'doorway').length) : byPiece.get(piece).length);
  const fetch = async (url) => {
    urls.add(url);
    const gltf = await (async () => load(url))().catch(() => null);
    return gone || !gltf?.scene ? null : gltf;
  };

  // the MegaKit's pieces: one file, its parts gathered by material, a BatchedMesh each, every
  // instance a piece's item placed once and only shown or hidden as you walk (the leaves move)
  const dressKit = async (pieces) => {
    const gltf = await fetch(kitUrl(family, pieces[0], tier));
    if (!gltf) return;
    kitScene = gltf.scene;
    const groups = new Map(); // material's key → { material, parts: [{ piece, geometry }] }
    for (const piece of pieces) {
      const node = gltf.scene.children.find((o) => o.name === piece);
      const got = node ? partsOf(node) : null;
      if (!got) continue;
      models.set(piece, { size: got.size, places: [], n: 0 });
      for (const part of got.parts) {
        const key = keyOf(part.material);
        if (!groups.has(key)) groups.set(key, { material: part.material, parts: [] });
        else part.material.dispose();
        groups.get(key).parts.push({ piece, geometry: part.geometry });
      }
    }
    for (const [key, { material, parts }] of groups) {
      const colour = parts.some((p) => p.geometry.attributes.color);
      const geometries = parts.map((p) => plain(p.geometry, colour));
      for (const p of parts) p.geometry.dispose();
      const verts = geometries.reduce((t, g) => t + g.attributes.position.count, 0);
      const indices = geometries.reduce((t, g) => t + g.index.count, 0);
      const instances = parts.reduce((t, p) => t + mostOf(p.piece), 0);
      material.vertexColors = colour;
      const mesh = new THREE.BatchedMesh(instances, verts, indices, material);
      mesh.name = `inside-kit-${key}`;
      mesh.frustumCulled = false; // (spread over the station: each instance is culled on its own)
      mesh.visible = false;
      batches.set(mesh, new Set());
      root.add(mesh);
      parts.forEach((p, j) => {
        const id = mesh.addGeometry(geometries[j]);
        geometries[j].dispose();
        const model = models.get(p.piece);
        const ids = [];
        const list = byPiece.get(p.piece) ?? [];
        for (let k = 0; k < mostOf(p.piece); k++) {
          const at = mesh.addInstance(id);
          if (list[k]) mesh.setMatrixAt(at, placeItem(list[k], model.size, m4));
          mesh.setVisibleAt(at, false);
          ids.push(at);
        }
        model.places.push({ mesh, ids });
        batches.get(mesh).add(p.piece);
      });
    }
    for (const piece of pieces) if (models.has(piece)) piece === 'leaf' ? placeLeaves() : fill(piece);
    refresh();
  };

  // a model one instanced mesh a part: a Meshy model, its own file; a MegaKit piece where the browser can't batch
  const instanced = (piece, model) => {
    const got = model ? partsOf(model) : null;
    if (!got) return;
    const meshes = got.parts.map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, mostOf(piece));
      mesh.name = `inside-kit-${piece}`;
      mesh.count = 0;
      mesh.frustumCulled = false; // (spread over the rooms: their sphere is the station's)
      root.add(mesh);
      return mesh;
    });
    models.set(piece, { meshes, size: got.size, parts: got.parts, n: 0 });
    if (piece === 'leaf') placeLeaves();
    else fill(piece);
  };
  const dressModel = async (piece) => {
    const gltf = await fetch(kitUrl(family, piece, tier));
    if (gltf) instanced(piece, gltf.scene);
  };
  // (without WEBGL_multi_draw a batch is a draw an instance: the kit's pieces instanced, as the Meshy models are)
  const dressKitApart = async (pieces) => {
    const gltf = await fetch(kitUrl(family, pieces[0], tier));
    if (gltf) kitScene = gltf.scene;
    if (gltf) for (const piece of pieces) instanced(piece, gltf.scene.children.find((o) => o.name === piece));
  };

  const kitPieces = wanted.filter((piece) => MEGA.has(piece));
  const kit = kitPieces.length ? [(batch ? dressKit : dressKitApart)(kitPieces)] : [];
  const ready = Promise.all([...kit, ...wanted.filter((piece) => !MEGA.has(piece)).map(dressModel)]).then(() => undefined);

  return {
    root,
    ready,
    show(rooms) {
      shown = rooms ? new Set(rooms) : null;
      for (const piece of models.keys()) fill(piece);
      refresh();
    },
    leaves(list) {
      doorLeaves = list;
      if (!models.has('leaf')) return false;
      placeLeaves();
      return true;
    },
    has: (piece) => models.has(piece),
    part(piece) {
      const node = !gone && MEGA.has(piece) ? kitScene?.children.find((o) => o.name === piece) : null;
      return node ? partsOf(node) : null;
    },
    counts() {
      const out = {};
      for (const [piece, model] of models) out[piece] = model.n;
      return out;
    },
    dispose() {
      gone = true;
      root.removeFromParent();
      for (const mesh of batches.keys()) {
        mesh.dispose();
        mesh.material.dispose();
      }
      batches.clear();
      for (const model of models.values()) {
        for (const mesh of model.meshes ?? []) mesh.dispose();
        for (const part of model.parts ?? []) {
          part.geometry.dispose();
          part.material.dispose();
        }
      }
      models.clear();
      kitScene = null;
      for (const url of urls) forget(url);
    },
  };
}
