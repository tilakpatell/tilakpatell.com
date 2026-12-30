// Pure GLSL-free and TSL-free core shared by ./spacePieces.js (WebGL) and
// ./nodes/spacePieces.js (WebGPU nodes): tier config, model loading, LOD
// assembly and placed rock delegation.

import * as THREE from 'three';
import { device } from '../../lib/device';
import { cloneScene, loadGLTF } from '../../lib/three/gltfCache';
import { piecesFor, spaceGoals } from './places';
import TRACKS from '../../data/galaxy/space/tracks.json';

export const NEAR = 8; // a capital's plain cut inside this many times its size
export const TIERS = {
  low: null,
  mid: { kinds: ['capital', 'dock'], farOnly: true, rocks: 0 },
  high: { kinds: ['capital', 'dock', 'station', 'backdrop'], farOnly: false, rocks: 0.5 },
  ultra: { kinds: ['capital', 'dock', 'station', 'backdrop'], farOnly: false, rocks: 1 },
};

export function createSpacePiecesCore(sysId, { detail = device().detail, load = (url) => loadGLTF(url) } = {}, { StandardMat, createRocks }) {
  const group = new THREE.Group();
  group.name = `space-level-${sysId}`;
  const tier = TIERS[detail] ?? TIERS.high;
  const goals = tier ? spaceGoals(sysId) : [];
  let rocks = null;
  let dead = false;
  const made = [];
  const far = new StandardMat({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
  made.push(far);
  const scale = (p) => Math.max(...p.scale.map(Math.abs));
  const loadFar = (url) =>
    load(url).then((gltf) => {
      if (!gltf) return null;
      const root = gltf.scene.clone(true);
      root.traverse((o) => {
        if (!o.isMesh) return;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        o.material = far;
      });
      return root;
    });
  const ready = !tier
    ? Promise.resolve()
    : piecesFor(sysId).then(async (pieces) => {
        if (dead) return;
        const shown = pieces.filter((p) => tier.kinds.includes(p.kind));
        const urls = new Map();
        const want = (url, how) => url && !urls.has(url) && urls.set(url, how(url).catch(() => null));
        for (const p of shown) {
          if (!tier.farOnly || !p.far) want(p.url, load);
          if (p.far) want(p.far, loadFar);
        }
        const rockPieces = tier.rocks > 0 ? pieces.filter((p) => p.kind === 'rock') : [];
        for (const p of rockPieces) want(p.url, load);
        const got = new Map(await Promise.all([...urls].map(async ([url, p]) => [url, await p])));
        if (dead) return;
        for (const p of shown) {
          const full = !tier.farOnly || !p.far ? got.get(p.url) : null;
          const farOne = p.far ? got.get(p.far) : null;
          if (!full && !farOne) continue;
          const holder = new THREE.Group();
          holder.position.fromArray(p.at);
          holder.quaternion.fromArray(p.quaternion);
          holder.scale.fromArray(p.scale);
          if (full && farOne && (p.kind === 'capital' || p.kind === 'dock')) {
            const lod = new THREE.LOD();
            lod.addLevel(cloneScene(full), 0);
            lod.addLevel(farOne.clone(true), p.size * scale(p) * NEAR); // (in the world's units: its size is metres, its scale a hundredth)
            holder.add(lod);
          } else holder.add(full ? cloneScene(full) : farOne.clone(true));
          holder.userData.piece = p.model;
          group.add(holder);
        }
        if (rockPieces.length) {
          const models = {};
          for (const p of rockPieces) if (!models[p.model] && got.get(p.url)) models[p.model] = { scene: got.get(p.url).scene, size: p.size };
          rocks = createRocks({ kind: 'placed', pieces: rockPieces, models, tracks: TRACKS, keep: tier.rocks });
          group.add(rocks.group);
        }
      });
  return {
    group,
    goals,
    ready,
    update(t) {
      rocks?.update(t);
    },
    dispose() {
      dead = true;
      rocks?.dispose();
      for (const x of made) x.dispose();
      group.removeFromParent();
    },
  };
}
