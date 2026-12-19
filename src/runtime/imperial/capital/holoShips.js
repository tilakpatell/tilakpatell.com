// Async real-ship GLB hologram loader, geometry normaliser and shared cache for ./holoTable.js.
// Loads the repository’s own single-mesh untextured cuts (imperialHull far cuts for the Star
// Destroyer and TIE line; public/models/galaxy/lod/*.glb for Rebel, Republic and Separatist hulls)
// via the shared gltfCache loader (Meshopt decoder already configured). Every mesh is normalised to
// unit length along −Z (bow forward matching ./holoRules.js), centred at the origin, stripped of
// vertex hull colours so holographic materials stay vivid, fitted with scanline UVs and paired with
// a crisp EdgesGeometry contour wireframe. Safely resolves null in headless Node environments unless
// a test injects `load`.

import * as T from 'three';
import { loadGLTF } from '../../../lib/three/gltfCache';
import { imperialHull } from '../../../lib/three/imperial';

const basePath = () => (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
const lodModel = (name, noseToNegZ, edgeDeg = 30) => Object.freeze({
  url: `/models/galaxy/lod/${name}.glb`,
  noseToNegZ,
  edgeDeg,
});
const impModel = (kind, noseToNegZ, edgeDeg = 30) => {
  const cut = imperialHull(kind, 'far');
  return Object.freeze({ url: cut.url, noseToNegZ, edgeDeg });
};

// Orientations follow capitalFoes.js ((MODELS[kind].nose ?? 0) + Math.PI) so every model’s bow
// points along −Z, matching holoRules.js’s ship-frame projection and the bridge viewport windows.
export const HOLO_SHIP_MODELS = Object.freeze({
  // Imperial fleet (via src/lib/three/imperial.js, zero hardcoded /models/imperial paths).
  destroyer: impModel('destroyer', 0, 34),
  tie: impModel('tie', Math.PI, 30),
  interceptor: impModel('interceptor', Math.PI, 30),
  tieadvanced: impModel('tieadvanced', Math.PI, 30),
  tiebomber: impModel('tiebomber', Math.PI, 30),
  tiedefender: impModel('tiedefender', Math.PI, 30),
  tiestriker: impModel('tiestriker', Math.PI, 30),

  // Rebel, Republic, Separatist and Imperial capital hulls (11–38 KB single-mesh LODs).
  moncal: lodModel('moncal', Math.PI, 36),
  nebulon: lodModel('nebulon', Math.PI, 30),
  corvette: lodModel('corvette', Math.PI, 30),
  hammerhead: lodModel('hammerhead', -Math.PI / 2, 30),
  venator: lodModel('venator', Math.PI, 32),
  lucrehulk: lodModel('lucrehulk', Math.PI, 34),
  providence: lodModel('providence', Math.PI, 32),
  munificent: lodModel('munificent', Math.PI, 32),
  acclamator: lodModel('acclamator', Math.PI, 32),
  interdictor: lodModel('interdictor', Math.PI, 32),
  lightcruiser: lodModel('lightcruiser', Math.PI / 2, 30),
  gozanti: lodModel('gozanti', Math.PI, 30),
  executor: lodModel('executor', Math.PI, 34),

  // Rebel fighters, freighters and Imperial shuttle.
  xwing: lodModel('xwing', 0, 30),
  xwing65: lodModel('xwing65', 0, 30),
  ywing: lodModel('ywing', Math.PI, 30),
  awing: lodModel('awing', -Math.PI / 2, 30),
  bwing: lodModel('bwing', Math.PI, 30),
  uwing: lodModel('uwing', 0, 30),
  falcon: lodModel('falcon', Math.PI, 30),
  freighter: lodModel('falcon', Math.PI, 30),
  shuttle: lodModel('shuttle', Math.PI, 30),
});

export function holoModelSpec(kind) {
  return kind && Object.hasOwn(HOLO_SHIP_MODELS, kind) ? HOLO_SHIP_MODELS[kind] : null;
}

// Normalise an Object3D ship tree into a single unit-length (−Z forward) BufferGeometry plus its
// matching EdgesGeometry wireframe, stripping vertex colours and baking clean scanline UVs.
export function normalizeHoloModel(root, { noseToNegZ = 0, edgeDeg = 30 } = {}) {
  if (!root) return null;
  const turn = new T.Group();
  turn.rotation.y = noseToNegZ;
  turn.add(root);
  turn.updateMatrixWorld(true);

  const instMat = new T.Matrix4();
  const fullMat = new T.Matrix4();
  const normalMat = new T.Matrix3();
  const p = new T.Vector3();
  const n = new T.Vector3();
  const box = new T.Box3();
  const meshes = [];

  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position?.count) return;
    const pos = o.geometry.attributes.position;
    if (o.isInstancedMesh) {
      for (let idx = 0; idx < o.count; idx++) {
        o.getMatrixAt(idx, instMat);
        fullMat.multiplyMatrices(o.matrixWorld, instMat);
        for (let i = 0; i < pos.count; i++) {
          box.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(fullMat));
        }
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        box.expandByPoint(p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      }
    }
    meshes.push(o);
  });

  if (!meshes.length || box.isEmpty()) {
    turn.remove(root);
    return null;
  }

  const size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3());
  if (size.z < 1e-6) {
    turn.remove(root);
    return null;
  }
  const scale = 1 / size.z;

  const positions = [];
  const normals = [];
  let hasAllNormals = true;

  const pushTriVertex = (srcPos, srcNorm, idx, hasNorm, mat, nMat) => {
    p.fromBufferAttribute(srcPos, idx).applyMatrix4(mat);
    positions.push((p.x - center.x) * scale, (p.y - center.y) * scale, (p.z - center.z) * scale);
    if (hasNorm) {
      n.fromBufferAttribute(srcNorm, idx).applyMatrix3(nMat).normalize();
      normals.push(n.x, n.y, n.z);
    }
  };

  for (const o of meshes) {
    const g = o.geometry;
    const pos = g.attributes.position;
    const norm = g.attributes.normal ?? null;
    if (!norm) hasAllNormals = false;
    const index = g.index;
    const count = index ? index.count : pos.count;

    const emitOne = (mat) => {
      normalMat.getNormalMatrix(mat);
      if (index) {
        for (let i = 0; i < count; i++) pushTriVertex(pos, norm, index.getX(i), Boolean(norm), mat, normalMat);
      } else {
        for (let i = 0; i < count; i++) pushTriVertex(pos, norm, i, Boolean(norm), mat, normalMat);
      }
    };

    if (o.isInstancedMesh) {
      for (let idx = 0; idx < o.count; idx++) {
        o.getMatrixAt(idx, instMat);
        fullMat.multiplyMatrices(o.matrixWorld, instMat);
        emitOne(fullMat);
      }
    } else {
      emitOne(o.matrixWorld);
    }
  }

  turn.remove(root);

  const vertCount = positions.length / 3;
  if (!vertCount) return null;

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  if (hasAllNormals && normals.length === positions.length) {
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  } else {
    geometry.computeVertexNormals();
  }
  const uvs = new Float32Array(vertCount * 2);
  for (let i = 0; i < vertCount; i++) {
    const px = positions[i * 3];
    const py = positions[i * 3 + 1];
    const pz = positions[i * 3 + 2];
    uvs[i * 2] = px * 1.4 + 0.5;
    uvs[i * 2 + 1] = py * 4.5 + pz * 0.35 + 0.5;
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const edges = new T.EdgesGeometry(geometry, edgeDeg);
  return {
    geometry,
    edges,
    size: [size.x * scale, size.y * scale, 1],
    centerOffset: [center.x * scale, center.y * scale, center.z * scale],
  };
}

const cache = new Map();

export function loadHoloShip(kind, { load = null } = {}) {
  const spec = holoModelSpec(kind);
  if (!spec) return Promise.resolve(null);
  // Skip network fetches in headless Node tests unless a loader is explicitly injected.
  if (!load && typeof window === 'undefined') return Promise.resolve(null);

  const key = load ? null : kind;
  if (key && cache.has(key)) return cache.get(key);

  const fullUrl = basePath() + spec.url;
  const fetcher = load ?? ((url) => loadGLTF(url));
  const job = Promise.resolve()
    .then(() => fetcher(fullUrl, kind))
    .then((gltf) => {
      const src = gltf?.scene ?? (gltf?.isObject3D ? gltf : null);
      if (!src) return null;
      // Clone only structural nodes so the shared gltfCache scene stays untouched.
      const copy = src.clone(true);
      return normalizeHoloModel(copy, { noseToNegZ: spec.noseToNegZ, edgeDeg: spec.edgeDeg });
    })
    .catch(() => null)
    .then((entry) => {
      if (!entry && key && cache.get(key) === job) cache.delete(key);
      return entry;
    });

  if (key) cache.set(key, job);
  return job;
}

export function disposeHoloShipCache() {
  for (const job of cache.values()) {
    job.then((entry) => {
      entry?.geometry?.dispose?.();
      entry?.edges?.dispose?.();
    });
  }
  cache.clear();
}
