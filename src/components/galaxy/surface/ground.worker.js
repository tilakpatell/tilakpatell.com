// The free roam's ground worker: a new ground round a middle (groundJob.js:
// its heights, its mesh's arrays, its map) made off the frame, every buffer
// handed back without a copy. One job at a time (runtime/workers.js gives a
// worker one). The world's own maker is kept between jobs, by the world and
// the tier's numbers, so its layers are set up once.

import { createGroundJobs } from './groundJob';

let held = null; // { id, make }

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type === 'cancel') return;
  const { key, world, spec, centre } = msg;
  if (held?.id !== world) held = { id: world, make: createGroundJobs(spec) };
  const out = held.make(centre);
  self.postMessage({ key, ...out }, [out.heights, out.pos, out.nor, out.index, out.texels, out.lifted].filter(Boolean).map((a) => a.buffer));
};
