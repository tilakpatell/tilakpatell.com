import * as THREE from 'three';
import { NURSERY_GRID } from './nurseryNoise';

const clients = new Set();
let texture = null;
let worker = null;
let attempted = false;

// Cloud, fog and sky share the same generated texture. An older browser
// or a worker failure can still draw the gas with its existing RG noise.
export function createNurseryTexture(fallback) {
  const uniforms = { uNurseryNoise: { value: fallback }, uNurseryReady: { value: 0 } };
  const bind = () => {
    uniforms.uNurseryNoise.value = texture;
    uniforms.uNurseryReady.value = 1;
  };
  let disposed = false;
  return {
    uniforms,
    load() {
      if (disposed || clients.has(bind) || typeof Worker !== 'function') return;
      clients.add(bind);
      if (texture) return bind();
      if (attempted) return;
      attempted = true;
      try {
        const job = new Worker(new URL('./nurseryNoise.worker.js', import.meta.url), { type: 'module' });
        worker = job;
        job.onmessage = ({ data }) => {
          if (worker !== job) return;
          texture = new THREE.Data3DTexture(data, NURSERY_GRID, NURSERY_GRID, NURSERY_GRID);
          texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
          texture.magFilter = texture.minFilter = THREE.LinearFilter;
          texture.needsUpdate = true;
          clients.forEach((ready) => ready());
          job.terminate();
          worker = null;
        };
        job.onerror = () => {
          job.terminate();
          if (worker === job) worker = null;
        };
        job.postMessage(null);
      } catch {
        worker?.terminate();
        worker = null;
      }
    },
    dispose() {
      disposed = true;
      clients.delete(bind);
      if (clients.size) return;
      worker?.terminate();
      texture?.dispose();
      worker = texture = null;
      attempted = false;
    },
  };
}
