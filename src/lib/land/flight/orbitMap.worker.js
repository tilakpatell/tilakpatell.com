// A planet's orbit map (./orbitMap.js) made off the main thread: a 1,024 × 512
// bake is seconds of noise (its first, 512 × 256, a quarter of that). One
// job at a time (runtime/workers.js gives a worker one), so a cancel never reaches a job here but the one being
// made, whose answer the pool then ignores; the cancel itself is ignored.
// Its buffers go back transferred, without a copy.
//
// Given a spec, it bakes it. Given the planet's row (an Expanse row, as
// ./planetSpec.js takes one), it makes the spec here: a generated spec
// places its POIs by sampling its sphere, a few milliseconds a planet, which
// a page asking for twenty bodies at once never does on its own thread. A
// row with no spec (not a planet or a moon, or of another shape) answers
// with no bytes, and never throws.
//
// Message in: { key, spec, width, height } or { key, row, width, height };
// out: { key, width, height, rgba, biome, relief }, or { key, width, height, rgba: null }

import { bakeOrbitMap, bakeOrbitStrip } from './orbitMap.js';
import { planetSpecOf } from './planetSpec.js';

const specOfRow = (row) => {
  try {
    return typeof row?.id === 'string' ? planetSpecOf(row.id, { expanse: [row] }) : null;
  } catch {
    return null;
  }
};

// Reuse one spec per worker while it visits several latitudes of a 4K
// body. This worker group is closed as soon as the globe is ready.
let active = null;
self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, width, height } = msg;
  const strip = msg.rows > 0;
  const same = strip && active && active.id === msg.row?.id && active.seed === msg.row?.seed;
  const spec = same ? active.spec : 'row' in msg ? specOfRow(msg.row) : msg.spec;
  if (!spec) {
    self.postMessage({ key, width, height, rgba: null }, []);
    return;
  }
  if (strip && msg.row) active = { id: msg.row.id, seed: msg.row.seed, spec };
  const map = strip ? bakeOrbitStrip(spec, msg) : bakeOrbitMap(spec, { width, height });
  self.postMessage({ key, ...map }, [map.rgba.buffer, map.biome.buffer, map.relief.buffer]);
};
