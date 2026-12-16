// A volume baked in Houdini, shipped as one lossless WebP: the slices of
// an n-cube laid out as tiles (scripts/houdini/space/nebula_lib.py writes
// them). Fetched and decoded in a worker, so the main thread only makes
// the Data3DTexture. Slice z is the tile at column z % cols, row
// floor(z / cols); inside a tile, image row y is voxel row y. Alpha is
// always 255, so a browser's premultiply never changes a channel.
import * as THREE from 'three';

// Columns a power of two at least sqrt(n): 64 -> 8 x 8, 128 -> 16 x 8,
// 256 -> 16 x 16 (the Python writer's atlas_grid).
export function atlasGrid(n) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`atlasGrid: bad size ${n}`);
  const cols = 2 ** Math.ceil(Math.log2(Math.sqrt(n)));
  return { cols, rows: Math.ceil(n / cols) };
}

// An atlas's RGBA bytes (width = cols * n) -> the n-cube's RGBA bytes,
// x fastest, then y, then z: the order a Data3DTexture reads.
export function unpackAtlas(rgba, width, n) {
  const { cols, rows } = atlasGrid(n);
  if (width !== cols * n || rgba.length < width * rows * n * 4) {
    throw new Error(`unpackAtlas: ${width} wide, ${rgba.length} bytes is not a ${n}-cube atlas`);
  }
  const out = new Uint8Array(n * n * n * 4);
  const row = n * 4;
  for (let z = 0; z < n; z++) {
    const x0 = (z % cols) * n, y0 = Math.floor(z / cols) * n;
    for (let y = 0; y < n; y++) {
      const from = ((y0 + y) * width + x0) * 4;
      out.set(rgba.subarray(from, from + row), (z * n + y) * row);
    }
  }
  return out;
}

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
    job.postMessage({ url, n });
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
