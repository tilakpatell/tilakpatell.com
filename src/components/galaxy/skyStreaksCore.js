// Pure GLSL-free and TSL-free core shared by ./skyStreaks.js (WebGL/GLSL)
// and ./nodes/skyStreaks.js (WebGPU/TSL): streak quad buffer setup and
// per-frame attribute updates.

import * as THREE from 'three';
import { STREAKS, createSkyTraffic, streakAt } from './skyTraffic';

export function createSkyStreaksCore({ renderer, rand = Math.random } = {}, makeStreakMat) {
  const group = new THREE.Group();
  const n = STREAKS.max;
  const geo = new THREE.BufferGeometry();
  const head = new Float32Array(n * 4 * 3);
  const tail = new Float32Array(n * 4 * 3);
  const corner = new Float32Array(n * 4 * 3);
  const index = [];
  for (let i = 0; i < n; i++) {
    [
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 1],
    ].forEach(([a, s], j) => corner.set([a, s, 0], (i * 4 + j) * 3));
    const o = i * 4;
    index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3)); // (unused: the corners are worked out from the ends)
  geo.setAttribute('aHead', new THREE.BufferAttribute(head, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aTail', new THREE.BufferAttribute(tail, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = makeStreakMat();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  // (left visible with nothing to draw, not hidden: three draws nothing for
  // an empty range, and the scene's warm-up compiles only what's visible, so
  // the first ship out doesn't stall a frame compiling it)
  geo.setDrawRange(0, 0);
  group.add(mesh);

  let traffic = createSkyTraffic({ links: [], rand });
  let radius = 1;
  const px = new THREE.Vector2();
  return {
    group,
    get live() {
      return traffic.live.length;
    },
    setSystem(links, r) {
      traffic = createSkyTraffic({ links, rand });
      radius = r;
    },
    update(dt) {
      const live = traffic.update(dt);
      if (!live.length) {
        geo.setDrawRange(0, 0);
        return;
      }
      renderer?.getDrawingBufferSize(px);
      mat.uniforms.uHalf.value.set(Math.max(1, px.x / 2), Math.max(1, px.y / 2));
      mat.uniforms.uWidth.value = 1.3 * (renderer?.getPixelRatio() ?? 1);
      for (let i = 0; i < n; i++) {
        const s = live[i] ? streakAt(live[i], { r: radius }) : null;
        for (let j = 0; j < 4; j++) {
          const v = (i * 4 + j) * 3;
          if (s) {
            head.set(s.head, v);
            tail.set(s.tail, v);
          }
          corner[v + 2] = s ? s.fade : 0;
        }
      }
      geo.setDrawRange(0, Math.min(live.length, n) * 6);
      geo.attributes.aHead.needsUpdate = true;
      geo.attributes.aTail.needsUpdate = true;
      geo.attributes.aCorner.needsUpdate = true;
    },
    dispose() {
      group.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
