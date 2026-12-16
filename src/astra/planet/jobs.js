// A chunk made in a worker and handed to the main thread
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md,
// section 2): what the worker does with a job, apart from the worker, so it
// is tested in Node.
//
// Pure.
//
//   runJob(world, { id, face, level, i, j }) → { message, transfer }: the chunk built (./chunk.js),
//     its arrays listed to be moved, not copied, and the time it took
//   unpack(message) → the chunk again, on the main thread
//   runPlants(scatter, { id, face, level, i, j }) → { message: { id, block, ms }, transfer }: a block of plants
//     (./plants.js's gatherBlock, scatter: the climate lane's scatterCell with its world and life bound)

import { buildChunk } from './chunk.js';
import { gatherBlock } from './plants.js';

export function runJob(world, job) {
  const t = performance.now();
  const c = buildChunk(world, job.face, job.level, job.i, job.j);
  const message = { id: job.id, chunk: c, ms: performance.now() - t };
  return { message, transfer: [c.position.buffer, c.target.buffer, c.normal.buffer, c.targetNormal.buffer] };
}

export const unpack = (message) => message.chunk;

export function runPlants(scatter, job) {
  const t = performance.now();
  const b = gatherBlock(scatter, job.face, job.level, job.i, job.j);
  const message = { id: job.id, block: b, ms: performance.now() - t };
  return { message, transfer: [b.positions.buffer, b.species.buffer, b.scale.buffer, b.crown.buffer, b.yaw.buffer, b.rank.buffer, b.id.buffer] };
}
