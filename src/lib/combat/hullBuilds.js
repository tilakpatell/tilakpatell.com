// Hulls from triangles made in a worker (./hull.worker.js), so a ship's
// hull never costs the page a frame: build(positions, indices, opts) → a
// Promise of what ./hulls.js's hullFromTriangles gives for the same, the
// same numbers (a structured clone copies a float as it is). Where no worker
// can be made, or the one made fails, it is made here and now, as before
// (and the answer is the hull itself, not a promise). The arrays are copied
// to the worker, not handed over: a job still out when the worker fails is
// made here from them.
//
// createHullBuilds({ make }) → { warm(), build(positions, indices, { maxTris, name, property }), dispose() }
//   make() → a Worker, or null (a test hands in its own)

import { hullFromTriangles } from './hulls';

const makeHullWorker = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./hull.worker.js', import.meta.url), { type: 'module' }));

export function createHullBuilds({ make = makeHullWorker } = {}) {
  let worker = null;
  let broken = false;
  let n = 0;
  const waiting = new Map(); // key → { resolve, positions, indices, opts }
  const here = (positions, indices, opts) => hullFromTriangles(positions, indices, opts);
  const fail = () => {
    broken = true;
    worker?.terminate?.();
    worker = null;
    for (const job of waiting.values()) {
      try {
        job.resolve(here(job.positions, job.indices, job.opts));
      } catch {
        job.resolve(null);
      }
    }
    waiting.clear();
  };
  const start = () => {
    if (worker || broken) return worker;
    try {
      worker = make();
    } catch {
      worker = null;
    }
    if (!worker) {
      broken = true;
      return null;
    }
    worker.onmessage = (e) => {
      const { key, hull, error } = e.data ?? {};
      const job = waiting.get(key);
      if (!job) return;
      waiting.delete(key);
      if (error) {
        try {
          job.resolve(here(job.positions, job.indices, job.opts));
        } catch {
          job.resolve(null);
        }
      } else job.resolve(hull ?? null);
    };
    worker.onerror = fail;
    return worker;
  };
  return {
    // (the worker started now: the map's loading page starts it, so its start-up is not in the map's first seconds)
    warm() {
      start();
    },
    build(positions, indices, opts = {}) {
      const w = start();
      if (!w) return here(positions, indices, opts);
      const key = ++n;
      return new Promise((resolve) => {
        waiting.set(key, { resolve, positions, indices, opts });
        w.postMessage({ key, positions, indices, maxTris: opts.maxTris, name: opts.name, property: opts.property });
      });
    },
    dispose() {
      broken = true;
      worker?.terminate?.();
      worker = null;
      for (const job of waiting.values()) job.resolve(null);
      waiting.clear();
    },
  };
}
