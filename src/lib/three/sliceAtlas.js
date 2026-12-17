// A volume baked in Houdini, shipped as one lossless WebP: the slices of
// an n-cube laid out as tiles (scripts/houdini/space/nebula_lib.py writes
// them). Fetched and decoded in a worker, so the main thread only makes
// the Data3DTexture. Slice z is the tile at column z % cols, row
// floor(z / cols); inside a tile, image row y is voxel row y. Alpha is
// always 255, so a browser's premultiply never changes a channel.
import * as THREE from 'three';

export { atlasGrid, unpackAtlas } from './sliceAtlasLayout.js';

// The bake stores gas and dust as sqrt(value / top): a shader undoes it
// with `v * v * top`.
export const SLICE_DECODE_GLSL = /* glsl */ `
float sliceValue(float stored, float top) { return stored * stored * top; }
`;

export function volumeTexture(data, n) {
  const texture = new THREE.Data3DTexture(data, n, n, n);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

// A worker resolves a relative URL against its own script, not the page:
// make it absolute against the page first.
export function absoluteUrl(url, base = typeof location !== 'undefined' ? location.href : undefined) {
  return base ? new URL(url, base).href : url;
}

// Fetch, decode and unpack in a worker. Resolves to a Data3DTexture the
// caller owns (and disposes); `cancel()` stops the worker and rejects.
// Without workers it rejects at once: the caller keeps what it drew before.
export function loadSliceAtlas(url, n, { makeWorker = defaultWorker } = {}) {
  let job = null;
  let reject = null;
  const promise = new Promise((resolve, fail) => {
    reject = fail;
    job = makeWorker();
    if (!job) return fail(new Error('sliceAtlas: no worker'));
    job.onmessage = ({ data }) => {
      job.terminate();
      if (data.error) return fail(new Error(data.error));
      resolve(volumeTexture(new Uint8Array(data.buffer), n));
    };
    job.onerror = (event) => {
      job.terminate();
      fail(new Error(event?.message || 'sliceAtlas: worker failed'));
    };
    job.postMessage({ url: absoluteUrl(url), n });
  });
  return {
    promise,
    cancel() {
      job?.terminate();
      reject?.(new Error('sliceAtlas: cancelled'));
    },
  };
}

function defaultWorker() {
  if (typeof Worker !== 'function') return null;
  return new Worker(new URL('./sliceAtlas.worker.js', import.meta.url), { type: 'module' });
}
