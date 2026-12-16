// The flight's terrain worker: a leaf's mesh, normals, heights and clutter
// (lib/land/flight/leafMesh.js), and on High and Ultra its own shade from
// the sun (./horizon.js), made off the main thread, every buffer handed
// back without a copy. One job at a time (runtime/workers.js gives a worker
// one), so a cancel for a queued leaf never reaches here; one for the leaf
// being made comes after its answer, which the pool then ignores. A job of
// `type: 'raster'` is the planet map's (lib/land/flight/mapRaster.js): a 2 km
// square's biomes and heights, asked behind the ground. A job of `type:
// 'tufts'` is the tuft field's (./tuftField.js, lib/land/flight/tufts.js): a
// 30 m chunk's ground cover round the eye, asked behind everything.

import { makeLeaf } from '../../../lib/land/flight/leafMesh.js';
import { fieldKey, planetField } from '../../../lib/land/flight/field.js';
import { rasterFor } from '../../../lib/land/flight/mapRaster.js';
import { tuftsFor } from '../../../lib/land/flight/tufts.js';
import { leafLight } from './horizon.js';
import { arrivalSite } from './arrive/capital.js';

// one field a planet (a round one's, a spot): its noises are built once, not once a leaf
const fields = new Map();

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, spec, leaf, n, tier, sun = null } = msg;
  const k = fieldKey(spec);
  let field = fields.get(k);
  if (!field) fields.set(k, (field = planetField(spec)));
  if (msg.type === 'berth') {
    // A Destroyer's footprint spans thousands of ground samples. Search
    // here while the dive keeps drawing on the main thread.
    const site = arrivalSite(msg.mode, msg.landing, field.heightAt, spec.water, spec.pois);
    self.postMessage({ key, site });
    return;
  }
  if (msg.type === 'raster') {
    const { biome, height } = rasterFor(field, leaf);
    self.postMessage({ key, biome, height }, [biome.buffer, height.buffer]);
    return;
  }
  if (msg.type === 'tufts') {
    const t0 = performance.now();
    const tufts = tuftsFor(spec, msg.chunk, { field, tier, n, touch: msg.touch });
    // (with the job's own time, for the checks)
    self.postMessage({ key, tufts, ms: performance.now() - t0 }, [tufts.buffer]);
    return;
  }
  const out = makeLeaf(spec, leaf, { n, field, tier });
  // (asked with the sun, High's and Ultra's: the ground's own shade, ./horizon.js)
  // (a sun that moves is asked as its two ways, `{ ways }`: the horizon toward each, three a vertex)
  const light = sun ? leafLight({ leaf, n, heights: out.heights, heightAt: field.heightAt, ...(Array.isArray(sun) ? { sun } : { ways: sun.ways }), contact: Boolean(out.climate) }) : null;
  // The tints and climate are two views of one transferable buffer.
  const handed = [out.positions.buffer, out.normals.buffer, out.indices.buffer, out.heights.buffer, out.clutter.buffer];
  if (out.tints) handed.push(out.tints.buffer);
  if (light) handed.push(light.buffer);
  self.postMessage({ ...out, light, key }, handed);
};
