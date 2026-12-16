// Generate orbit maps off the draw thread. The close and intermediate
// passes run one latitude strip at a time. The pool can cancel a job or
// prioritise another world's preview between requests.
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
import { TYPE_BIOMES, familyOf } from './planetTables.js';

const specOfRow = (row) => {
  try {
    // Astra can resolve the id alone. Keep rejecting malformed worker rows.
    if (typeof row?.id !== 'string' || typeof row.seed !== 'string' || !/^\d+$/.test(row.seed) || !Object.hasOwn(TYPE_BIOMES, familyOf(row.type))) return null;
    return planetSpecOf(row.id, { expanse: [row] });
  } catch {
    return null;
  }
};

// Reuse one spec per worker between strips. A preview for another
// world can run in the same worker before the next strip is requested.
let active = null;
self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, width, height } = msg;
  const strip = msg.rows > 0;
  const same = strip && active && active.id === msg.row?.id && active.seed === msg.row?.seed && active.type === msg.row?.type;
  const spec = same ? active.spec : 'row' in msg ? specOfRow(msg.row) : msg.spec;
  if (!spec) {
    self.postMessage({ key, width, height, rgba: null }, []);
    return;
  }
  if (strip && msg.row) active = { id: msg.row.id, seed: msg.row.seed, type: msg.row.type, spec };
  // Sample spherical previews once per texel, like the 2K and 4K passes.
  // Hand-painted worlds and cloud decks retain their own sampling paths.
  const map = strip ? bakeOrbitStrip(spec, msg)
    : spec.round && width >= 512 ? bakeOrbitStrip(spec, { width, height, start: 0, rows: height })
    : bakeOrbitMap(spec, { width, height });
  self.postMessage({ key, ...map }, [map.rgba.buffer, map.biome.buffer, map.relief.buffer]);
};
