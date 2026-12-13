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

import { bakeOrbitMap } from './orbitMap.js';
import { planetSpecOf } from './planetSpec.js';

const specOfRow = (row) => {
  try {
    return typeof row?.id === 'string' ? planetSpecOf(row.id, { expanse: [row] }) : null;
  } catch {
    return null;
  }
};

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, width, height } = msg;
  const spec = 'row' in msg ? specOfRow(msg.row) : msg.spec;
  if (!spec) {
    self.postMessage({ key, width, height, rgba: null }, []);
    return;
  }
  const { rgba, biome, relief } = bakeOrbitMap(spec, { width, height });
  self.postMessage({ key, width, height, rgba, biome, relief }, [rgba.buffer, biome.buffer, relief.buffer]);
};
