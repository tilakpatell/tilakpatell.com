// A home station's occlusion baked off the page's thread (stationFinish.js's
// bakeStationAO): its parts' triangles in one tree, each corner's shut share
// of its hemisphere. One job at a time.
//
// Message in: { meshes: [{ positions, normals, index }], reach };
// out: { occlusion: [Float32Array a mesh] } (transferred), or { error }

import { stationAO } from './stationAOBake.js';

self.onmessage = (e) => {
  const { meshes, reach } = e.data ?? {};
  try {
    const occlusion = stationAO(meshes, { reach });
    self.postMessage({ occlusion }, occlusion.map((a) => a.buffer));
  } catch (err) {
    self.postMessage({ error: String(err?.message ?? err) });
  }
};
