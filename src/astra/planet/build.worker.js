// The engine's chunk worker (docs/superpowers/specs/2026-12-16-astra-planet-
// engine-design.md, section 2). One world a worker at a time:
//   { type: 'world', elevate: [...Astra's switches], profile: { k, seed, radiusKm, climate } }
//     sets the switches before Astra's terrain is first loaded (as the site's
//     own src/lib/space/astraSwitches.js does on the main thread: the same
//     list, so the same ground), then makes the world;
//   { type: 'build', id, face, level, i, j } → { id, chunk, ms }, its arrays moved.
// Jobs that come before the world is ready wait for it.

import { runJob } from './jobs.js';

let ready = null;
let world = null;

self.onmessage = async ({ data }) => {
  if (data.type === 'world') {
    if (globalThis.__ASTRA_ELEVATE__ == null) globalThis.__ASTRA_ELEVATE__ = [...data.elevate];
    ready = import('./astraWorld.js').then(({ astraWorld }) => { world = astraWorld(data.profile); });
    return;
  }
  if (data.type === 'build') {
    await ready;
    const { message, transfer } = runJob(world, data);
    self.postMessage(message, transfer);
  }
};
