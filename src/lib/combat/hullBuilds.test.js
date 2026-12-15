import { describe, expect, it, vi } from 'vitest';
import { hullFromTriangles } from './hulls';
import { createHullBuilds } from './hullBuilds';

// a box's twelve triangles
const box = () => {
  const positions = new Float32Array([-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1]);
  const indices = new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2]);
  return { positions, indices };
};

// a stand-in worker: answers as hull.worker.js does, a structured clone each way
function fakeWorker({ fails = false } = {}) {
  const w = {
    posted: [],
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      const m = structuredClone(msg);
      w.posted.push(m);
      setTimeout(() => {
        if (fails) return w.onerror?.(new Event('error'));
        const hull = hullFromTriangles(m.positions, m.indices, { maxTris: m.maxTris, name: m.name, property: m.property });
        w.onmessage?.({ data: structuredClone({ key: m.key, hull }) });
      }, 0);
    },
    terminate() {
      w.terminated = true;
    },
  };
  return w;
}

describe('hulls made in a worker', () => {
  it('answers with what the page would have made itself, number for number', async () => {
    const worker = fakeWorker();
    const builds = createHullBuilds({ make: () => worker });
    const { positions, indices } = box();
    const out = builds.build(positions, indices, { maxTris: 900, name: 'crate' });
    expect(typeof out.then).toBe('function');
    expect(await out).toEqual(hullFromTriangles(positions, indices, { maxTris: 900, name: 'crate' }));
    expect(worker.posted[0]).toMatchObject({ maxTris: 900, name: 'crate' });
  });

  it('starts its worker once when warmed, before any hull is asked for', () => {
    const make = vi.fn(() => ({ postMessage() {}, terminate() {} }));
    const builds = createHullBuilds({ make });
    builds.warm();
    builds.warm();
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('makes it here and now where no worker can be made', () => {
    const { positions, indices } = box();
    for (const make of [() => null, () => { throw new Error('no workers'); }]) {
      const out = createHullBuilds({ make }).build(positions, indices, { maxTris: 900 });
      expect(out).toEqual(hullFromTriangles(positions, indices, { maxTris: 900 }));
    }
  });

  it('makes what was out here when the worker fails, and everything after it', async () => {
    const worker = fakeWorker({ fails: true });
    const builds = createHullBuilds({ make: () => worker });
    const { positions, indices } = box();
    const want = hullFromTriangles(positions, indices, { maxTris: 900 });
    expect(await builds.build(positions, indices, { maxTris: 900 })).toEqual(want);
    expect(worker.terminated).toBe(true);
    expect(builds.build(positions, indices, { maxTris: 900 })).toEqual(want);
  });

  it('answers null for what was out when it is let go', async () => {
    const worker = fakeWorker();
    const builds = createHullBuilds({ make: () => worker });
    const { positions, indices } = box();
    const out = builds.build(positions, indices, {});
    builds.dispose();
    expect(await out).toBeNull();
    expect(worker.terminated).toBe(true);
  });
});
