import { describe, expect, it, vi } from 'vitest';
import { QUEUE, createBuildQueue } from './buildQueue';

// a page's clock, its timers and its idle slices, run by hand
function pageOf() {
  let t = 0, n = 0;
  const timers = new Map();
  const idles = new Map();
  const page = {
    now: () => t,
    later: (fn, ms) => (timers.set(++n, { fn, at: t + ms }), n),
    clear: (id) => timers.delete(id),
    idle: (fn) => (idles.set(++n, fn), n),
    cancelIdle: (id) => idles.delete(id),
    get idles() {
      return idles.size;
    },
    // the clock moved on: each timer due run in turn, and each idle slice it asked for
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        await settled();
        for (const [id, fn] of [...idles]) {
          idles.delete(id);
          fn();
        }
        await settled();
        let next = null;
        for (const [id, d] of timers) if (d.at <= end && (!next || d.at < next[1].at)) next = [id, d];
        if (!next) break;
        timers.delete(next[0]);
        t = next[1].at;
        next[1].fn();
      }
      t = end;
    },
  };
  return page;
}
// (every promise a build's end runs through let run)
const settled = async () => {
  for (let i = 0; i < 8; i++) await null;
};
// a build that lands when it is told to
function buildsOf() {
  const started = [];
  const finish = new Map();
  const build = vi.fn((id) => {
    started.push(id);
    return new Promise((resolve, reject) => finish.set(id, { resolve, reject }));
  });
  return { build, started, done: (id) => finish.get(id).resolve(), fail: (id, err) => finish.get(id).reject(err) };
}
const queueOf = (page, opts) => createBuildQueue({ idle: page.idle, cancelIdle: page.cancelIdle, later: page.later, clear: page.clear, now: page.now, ...opts });

describe('the rooms ahead built one at a time', () => {
  it('leaves the room entered to settle first, then builds one room at a time in idle slices, in order', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build });
    q.want(['corridor', 'lift', 'training', 'corridor']);
    expect(q.pending).toEqual(['corridor', 'lift', 'training']);
    await page.advance(QUEUE.settle - 1);
    expect(b.started).toEqual([]);
    await page.advance(1);
    expect(b.started).toEqual(['corridor']);
    expect(q.busy).toBe(true);
    // (the next waits on the last: however long it takes)
    await page.advance(QUEUE.wait * 10);
    expect(b.started).toEqual(['corridor']);
    b.done('corridor');
    await page.advance(0);
    expect(b.started).toEqual(['corridor', 'lift']);
    b.done('lift');
    await page.advance(0);
    b.done('training');
    await page.advance(0);
    expect(b.started).toEqual(['corridor', 'lift', 'training']);
    expect(q.pending).toEqual([]);
    expect(q.busy).toBe(false);
  });

  it('builds only while the walker stands still, looking again every `wait`', async () => {
    const page = pageOf();
    const b = buildsOf();
    let still = false;
    const q = queueOf(page, { build: b.build, ready: () => still });
    q.want(['corridor']);
    await page.advance(QUEUE.settle + QUEUE.wait * 4);
    expect(b.started).toEqual([]);
    still = true;
    await page.advance(QUEUE.wait);
    expect(b.started).toEqual(['corridor']);
  });

  it('builds the next anyway once the walker has kept moving past `patience`', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build, ready: () => false });
    q.want(['corridor', 'lift']);
    await page.advance(QUEUE.settle + QUEUE.patience - QUEUE.wait);
    expect(b.started).toEqual([]);
    await page.advance(QUEUE.wait * 2);
    expect(b.started).toEqual(['corridor']);
    // (the next room's patience runs from when it became due)
    b.done('corridor');
    await page.advance(QUEUE.patience - QUEUE.wait);
    expect(b.started).toEqual(['corridor']);
    await page.advance(QUEUE.wait * 2);
    expect(b.started).toEqual(['corridor', 'lift']);
  });

  it('takes a new list in place of the old, the build under way left to finish', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build });
    q.want(['corridor', 'lift']);
    await page.advance(QUEUE.settle);
    expect(b.started).toEqual(['corridor']);
    q.want(['hangar']);
    expect(q.pending).toEqual(['hangar']);
    b.done('corridor');
    await page.advance(QUEUE.settle);
    expect(b.started).toEqual(['corridor', 'hangar']);
  });

  it('drops what is pending on cancel, and asks for no idle slice after it', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build });
    q.want(['corridor', 'lift']);
    await page.advance(QUEUE.settle);
    q.cancel();
    expect(q.pending).toEqual([]);
    b.done('corridor');
    await page.advance(QUEUE.settle * 4);
    expect(b.started).toEqual(['corridor']);
    expect(page.idles).toBe(0);
  });

  it('builds nothing while put away, and goes on, settled again, when taken out', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build });
    q.want(['corridor', 'lift']);
    q.pause();
    expect(q.paused).toBe(true);
    await page.advance(QUEUE.settle * 4);
    expect(b.started).toEqual([]);
    q.resume();
    expect(q.paused).toBe(false);
    await page.advance(QUEUE.settle - 1);
    expect(b.started).toEqual([]);
    await page.advance(1);
    expect(b.started).toEqual(['corridor']);
    // (put away mid-build: the build ends, the next waits for it to be taken out again)
    q.pause();
    b.done('corridor');
    await page.advance(QUEUE.settle * 4);
    expect(b.started).toEqual(['corridor']);
    q.resume();
    await page.advance(QUEUE.settle);
    expect(b.started).toEqual(['corridor', 'lift']);
  });

  it('tells a failed build to onError and goes on to the next', async () => {
    const page = pageOf();
    const b = buildsOf();
    const onError = vi.fn();
    const q = queueOf(page, { build: b.build, onError });
    q.want(['corridor', 'lift']);
    await page.advance(QUEUE.settle);
    const err = new Error('no scans');
    b.fail('corridor', err);
    await page.advance(0);
    expect(onError).toHaveBeenCalledWith(err, 'corridor');
    expect(b.started).toEqual(['corridor', 'lift']);
    expect(q.busy).toBe(true);
  });

  it('asks for nothing with nothing wanted', async () => {
    const page = pageOf();
    const b = buildsOf();
    const q = queueOf(page, { build: b.build });
    q.want([]);
    await page.advance(QUEUE.settle * 2);
    expect(b.build).not.toHaveBeenCalled();
    expect(page.idles).toBe(0);
  });
});
