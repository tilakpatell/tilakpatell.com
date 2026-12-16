// The home stations' finish (stations.js builds them in code from parts): what
// makes a part read as a film model's rather than a primitive's, by the audit
// of 2026-12-13 (docs/research/2026-12-13-high-definition-audit.md).
//
//   boxUV(geometry, tile)   each triangle's uv laid on the station's own axes, a
//                           plate tile every `tile` units: the plating one size
//                           on every part (a spoke's and the hub's alike),
//                           where each primitive's own uv stretched it to its
//                           length. Each triangle takes the axis it faces most.
//   withAO(geometry)        an `_ao` the baked occlusion is written into (zeros,
//                           open, till it is) and the mean the finish lifts the
//                           ambient by, guessed, set before the house look
//                           teaches its material (spaceLight.js reads both then)
//   bakeStationAO(root, { reach }) → Promise<{ points, ms } | null>
//                           the occlusion of every part under `root` with an
//                           `_ao`, from them all, baked off the page's thread
//                           (stationAO.worker.js, lib/three/light/aoBake.js)
//                           and written in; the lift set from what it found.
//                           None where no worker starts.
//                           (the bake itself is stationAOBake.js's, pure)

import * as THREE from 'three';
import { aoLevel, liftFor } from '../../lib/three/light/aoBake';

export function boxUV(geometry, tile) {
  const pos = geometry.attributes.position;
  const n = pos.count;
  const uv = new Float32Array(n * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const face = new THREE.Vector3();
  const index = geometry.index;
  const tris = index ? index.count / 3 : n / 3;
  for (let t = 0; t < tris; t++) {
    const ids = index ? [index.getX(t * 3), index.getX(t * 3 + 1), index.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2];
    a.fromBufferAttribute(pos, ids[0]);
    b.fromBufferAttribute(pos, ids[1]);
    c.fromBufferAttribute(pos, ids[2]);
    face.subVectors(c, b).cross(a.clone().sub(b));
    const ax = Math.abs(face.x);
    const ay = Math.abs(face.y);
    const az = Math.abs(face.z);
    for (const i of ids) {
      const x = pos.getX(i) / tile;
      const y = pos.getY(i) / tile;
      const z = pos.getZ(i) / tile;
      // (facing x: laid on z and y; facing y: on x and z; facing z: on x and y)
      const [u, v] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

const GUESS = 0.82; // (the mean openness a station's parts come to, about: the lift it starts at)

export function withAO(geometry) {
  geometry.setAttribute('_ao', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1));
  geometry.userData.aoMean = GUESS;
  return geometry;
}

let worker = null;
let queue = Promise.resolve();
let waiting = 0; // (jobs asked for and not done: the worker ends when none are, its memory with it)
const start = () => {
  if (worker !== null) return worker;
  try {
    worker = typeof Worker === 'undefined' ? false : new Worker(new URL('./stationAO.worker.js', import.meta.url), { type: 'module' });
  } catch {
    worker = false;
  }
  return worker;
};

export function bakeStationAO(root, { reach = null } = {}) {
  // (on every tier: the bake is the worker's, once, and the shading a vertex's, free to draw; the low tier
  // went without its contact shading until 2026-12-15: the owner's rule, nothing left out at any level)
  if (!start()) return Promise.resolve(null);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes._ao) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    parts.push({ mesh: o, positions: g.attributes.position.array, normals: g.attributes.normal.array, index: g.index?.array ?? null });
  });
  if (!parts.length) return Promise.resolve(null);
  // (by the station's size where given, not its box: one reach for all six, whatever juts out of them)
  if (!reach) {
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    reach = Math.max(size.x, size.y, size.z) * 0.05;
  }
  const job = () =>
    new Promise((resolve) => {
      const t0 = performance.now();
      worker.onmessage = (e) => {
        const { occlusion, error } = e.data ?? {};
        if (error || !occlusion) return resolve(null);
        let points = 0;
        occlusion.forEach((ao, i) => {
          const { mesh } = parts[i];
          const attr = mesh.geometry.attributes._ao;
          attr.array.set(ao);
          attr.needsUpdate = true;
          points += ao.length;
          const { mean } = aoLevel({ positions: parts[i].positions, index: parts[i].index, occlusion: ao });
          mesh.geometry.userData.aoMean = mean;
          for (const m of [mesh.material].flat()) if (m?.userData?.spaceLight) m.userData.spaceLight.uSlLift.value = liftFor(mean);
        });
        const done = { points, ms: Math.round(performance.now() - t0) };
        if (import.meta.env.DEV) (globalThis.__stationAO ??= []).push(done); // (what scripts/universe-check.mjs's shots can be asked about)
        resolve(done);
      };
      worker.onerror = () => resolve(null);
      worker.postMessage({ meshes: parts.map(({ positions, normals, index }) => ({ positions, normals, index })), reach });
    });
  waiting++;
  const done = () => {
    if (--waiting === 0 && worker) {
      worker.terminate();
      worker = null;
    }
  };
  queue = queue.then(job, job).finally(done);
  return queue;
}
