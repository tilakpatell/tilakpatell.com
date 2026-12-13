// A hull made from triangles (./hulls.js's hullFromTriangles) off the page's
// thread: a capital ship's sixteen thousand kept triangles and the tree over
// them are 30 to 70 ms of a fast laptop's main thread, one long task, the
// frame dropped as a hunter pack came in. One job at a time per worker; a
// cancel is ignored (the page drops an answer it no longer wants).
//
// Message in: { key, positions, indices, maxTris, name, property };
// out: { key, hull } (its arrays transferred, without a copy), or { key, error }

import { hullFromTriangles } from './hulls.js';

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, positions, indices, maxTris, name, property } = msg;
  try {
    const hull = hullFromTriangles(positions, indices, { maxTris, name, property });
    const buffers = new Set();
    for (const a of [hull.probes, ...Object.values(hull.rays)]) if (ArrayBuffer.isView(a)) buffers.add(a.buffer);
    self.postMessage({ key, hull }, [...buffers]);
  } catch (err) {
    self.postMessage({ key, error: String(err?.message ?? err) });
  }
};
