// Pure GLSL-free and TSL-free core shared by ./rocksPlaced.js (WebGL/GLSL)
// and ./nodes/rocksPlaced.js (WebGPU/TSL).

import * as THREE from 'three';
import { evalTrack } from '../../lib/three/animTracks';

export const SIZES = ['large', 'medium', 'small'];
const DEG = Math.PI / 180;
const MAX_SOLIDS = 60;

export function trackTurn(list = [], t, out = new THREE.Quaternion()) {
  const e = [0, 0, 0];
  for (const c of list) {
    const [part, axis] = String(c.channel).split('.');
    if (part !== 'rotation') continue;
    e['xyz'.indexOf(axis)] = evalTrack(c.keys, t, { loop: c.loop }) * DEG;
  }
  return out.setFromEuler(new THREE.Euler(e[0], e[1], e[2], 'XYZ'));
}

export function createPlacedRocksCore({ pieces = [], models = {}, tracks = {}, keep = 1 } = {}, { makeTurns, turning }) {
  const group = new THREE.Group();
  const made = [];
  const meshes = [];
  const { list: turnList, handle } = makeTurns(SIZES);
  const span = (p) => (models[p.model]?.size ?? 0) * Math.max(...p.scale.map(Math.abs));
  const kept = [...pieces].filter((p) => models[p.model]?.scene).sort((a, b) => span(b) - span(a));
  kept.length = Math.ceil(kept.length * Math.min(1, Math.max(0, keep)));
  const byModel = new Map();
  for (const p of kept) (byModel.get(p.model) ?? byModel.set(p.model, []).get(p.model)).push(p);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (const [slug, list] of byModel) {
    const scene = models[slug].scene;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      // (the part's place in its model baked in, so the turn is about the model's own origin)
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      geo.setAttribute('aTrack', new THREE.InstancedBufferAttribute(Float32Array.from(list, (p) => Math.max(0, SIZES.indexOf(p.track))), 1));
      geo.computeBoundingSphere();
      const mat = turning(o.material, handle);
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, j) => mesh.setMatrixAt(j, m.compose(v.fromArray(p.at), q.fromArray(p.quaternion), s.fromArray(p.scale))));
      mesh.computeBoundingSphere();
      made.push(geo, mat);
      meshes.push(mesh);
      group.add(mesh);
    });
  }
  // the biggest, solid to the ship
  const solids = kept
    .filter((p) => span(p) >= 1.2)
    .slice(0, MAX_SOLIDS)
    .map((p, k) => ({ id: `rock-${k}`, at: [...p.at], r: span(p) * 0.4, reach: span(p) * 0.4 }));
  const tq = new THREE.Quaternion();
  return {
    group,
    solids,
    count: kept.length,
    update(t) {
      for (let k = 0; k < SIZES.length; k++) {
        trackTurn(tracks[SIZES[k]], t, tq);
        turnList[k].set(tq.x, tq.y, tq.z, tq.w);
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      for (const x of made) x.dispose();
      made.length = 0;
      group.removeFromParent();
    },
  };
}
