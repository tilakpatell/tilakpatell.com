// Shared shader-free dust-burst instanced pool for ./dust.js (classic GLSL)
// and ./dustNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { blob } from './puffsCore';

export const RISE = 0.6; // metres a card climbs over its life
const JITTER = 0.3; // metres a card may start from the place
const NEVER = -1e9; // a start time for a card that hasn’t been used

export function createDustBase(makeMaterial, { count = 256, colour = 0xd9c8a8, size = 0.5, life = 0.8, up = [0, 1, 0] } = {}) {
  const texture = blob();
  const geometry = new THREE.PlaneGeometry(size, size);
  const starts = new Float32Array(count).fill(NEVER);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) seeds[i] = Math.random();
  const aStart = new THREE.InstancedBufferAttribute(starts, 1);
  aStart.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aStart', aStart);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  const { material, uniforms } = makeMaterial({ colour, texture, life, rise: RISE });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = 'dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, m.identity());
  let time = 0;
  let next = 0;
  let until = -Infinity;
  const free = (i) => time - starts[i] >= life;
  return {
    mesh,
    uniforms,
    burst(at, n = 1, rise = up) {
      if (!at?.every?.(Number.isFinite) || !(n > 0)) return;
      q.setFromUnitVectors(Y, u.set(...rise).normalize());
      let placed = 0;
      const from = next;
      for (let k = 0; k < count && placed < n; k++) {
        const i = (from + k) % count;
        if (!free(i)) continue;
        const r = () => (Math.random() * 2 - 1) * JITTER;
        p.set(at[0] + r(), at[1] + r(), at[2] + r());
        mesh.setMatrixAt(i, m.compose(p, q, one));
        starts[i] = time;
        placed++;
        next = (i + 1) % count;
      }
      if (!placed) return;
      until = time + life;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
      aStart.needsUpdate = true;
    },
    update(dt) {
      time += Math.max(0, dt || 0);
      uniforms.uDustTime.value = time;
      if (mesh.visible && time > until) mesh.visible = false;
    },
    get used() {
      let n = 0;
      for (let i = 0; i < count; i++) if (!free(i)) n++;
      return n;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      mesh.dispose?.();
    },
  };
}
