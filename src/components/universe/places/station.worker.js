// A planned station built off the page's thread (stationPlans.js's buildStation: tens of
// thousands of triangles put together in code, a long task on the page), its numbers handed back
// without a copy. Pooled by the runtime's workers (runtime/workers.js) as 'station', asked by
// stationMeshes.js through stationLook.js.
//
//   { key, model, detail } → { key, built } (null where the model has no plan)
import { buildStation } from './stationPlans';

self.onmessage = (e) => {
  const { key, model, detail, type } = e.data ?? {};
  if (type === 'cancel' || !key) return;
  let built = null;
  try {
    built = buildStation(model, { detail });
  } catch {
    built = null;
  }
  const transfer = [];
  for (const s of Object.values(built?.slots ?? {})) for (const a of Object.values(s)) transfer.push(a.buffer);
  self.postMessage({ key, built }, transfer);
};
