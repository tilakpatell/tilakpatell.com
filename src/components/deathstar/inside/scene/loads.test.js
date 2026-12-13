import { describe, expect, it, vi } from 'vitest';
import { createLoads } from './loads';

const gate = () => {
  let open;
  const promise = new Promise((resolve, reject) => (open = { resolve, reject }));
  return { promise, ...open };
};

describe('the models on their way, for the first frame to wait on', () => {
  it('is idle at once with nothing asked for', async () => {
    const loads = createLoads();
    expect(loads.count).toBe(0);
    expect(await loads.idle(1000)).toBe(true);
  });

  it('hands a tracked load back as it was, and counts it until it lands or fails', async () => {
    const loads = createLoads();
    const a = gate();
    const b = gate();
    expect(loads.track(a.promise)).toBe(a.promise);
    loads.track(b.promise).catch(() => {});
    expect(loads.count).toBe(2);
    expect(loads.started).toBe(2);
    a.resolve('figure');
    await a.promise;
    await Promise.resolve();
    expect(loads.count).toBe(1);
    b.reject(new Error('no model'));
    await b.promise.catch(() => {});
    await Promise.resolve();
    expect(loads.count).toBe(0);
    // (how many were ever asked for: a frame that asks for none is the last the warm runs ahead)
    expect(loads.started).toBe(2);
  });

  it('waits for every load, the ones a load starts as it lands too', async () => {
    const loads = createLoads();
    const a = gate();
    const b = gate();
    loads.track(a.promise.then(() => void loads.track(b.promise)));
    let done = null;
    loads.idle(10000).then((ok) => (done = ok));
    a.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(null);
    b.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(done).toBe(true);
  });

  it('gives up at its wait: a slow line never holds the first frame', async () => {
    vi.useFakeTimers();
    try {
      const loads = createLoads();
      loads.track(new Promise(() => {}));
      let done = null;
      loads.idle(2500).then((ok) => (done = ok));
      await vi.advanceTimersByTimeAsync(2499);
      expect(done).toBe(null);
      await vi.advanceTimersByTimeAsync(2);
      expect(done).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes what is no promise as landed', () => {
    const loads = createLoads();
    expect(loads.track(null)).toBe(null);
    expect(loads.count).toBe(0);
  });
});
