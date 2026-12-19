import { describe, expect, it, vi } from 'vitest';
import { useAssetPool } from '../../lib/assetLoad';
import { device } from '../../lib/device';
import { hullMapUrl } from '../../lib/three/hull/materials';
import { loadSteps } from './loadSteps';
import { startAhead } from './startAhead';

describe('startAhead', () => {
  it('waits for every job, telling each share as it settles', async () => {
    const steps = [];
    let finish;
    const slow = new Promise((r) => (finish = r));
    const p = startAhead(
      [
        ['a', () => Promise.resolve()],
        ['b', () => slow],
      ],
      { onStep: (f) => steps.push(f) },
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(steps).toContain(0.5);
    finish();
    await expect(p).resolves.toEqual({ late: [] });
    expect(steps.at(-1)).toBe(1);
  });

  it('counts a failure as settled', async () => {
    const r = await startAhead([
      ['bad', () => Promise.reject(new Error('404'))],
      ['throws', () => {
        throw new Error('sync');
      }],
    ]);
    expect(r.late).toEqual([]);
  });

  it('lifts after the limit and logs what was still coming', async () => {
    vi.useFakeTimers();
    const log = vi.fn();
    const p = startAhead([['hull', () => new Promise(() => {})]], { ms: 50, log });
    vi.advanceTimersByTime(60);
    await expect(p).resolves.toEqual({ late: ['hull'] });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[reveal]'));
    vi.useRealTimers();
  });

  it('gives the sky and station first choice, and keeps reserves out of the wait', async () => {
    const calls = [];
    const steps = [];
    const job = (name, wait) => [name, () => (calls.push(name), wait)];
    let arrive;
    const hull = new Promise((resolve) => (arrive = resolve));
    const pending = new Promise(() => {});
    const p = startAhead([
      job('tiedefender', pending), job('tie'), job('sky'), job('props'),
      job('tiestriker', pending), job('hull', hull), job('decoders'),
    ], { onStep: (f) => steps.push(f) });
    expect(calls.slice(0, 3).sort()).toEqual(['decoders', 'hull', 'sky']);
    expect(calls).toHaveLength(5);
    await Promise.resolve();
    await Promise.resolve();
    expect(steps.at(-1)).toBe(4 / 5);
    arrive();
    await expect(p).resolves.toEqual({ late: [] });
    expect(steps.at(-1)).toBe(1);
    expect(calls.slice(-2).sort()).toEqual(['tiedefender', 'tiestriker']);
  });

  it('holds a slow map while critical jobs finish, then bounds a genuine stall', async () => {
    vi.useFakeTimers();
    try {
      const log = vi.fn();
      const onStep = vi.fn();
      let finish;
      const p = startAhead([
        ['hull', () => new Promise((resolve) => setTimeout(resolve, 40))],
        ['sky', () => new Promise((resolve) => (finish = resolve))],
      ], { ms: 50, onStep, log });
      await vi.advanceTimersByTimeAsync(60);
      expect(log).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(30);
      await expect(p).resolves.toEqual({ late: ['sky'] });
      expect(log).toHaveBeenCalledOnce();
      finish();
      await vi.runAllTimersAsync();
      expect(onStep).toHaveBeenLastCalledWith(0.5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts new station bytes during a long transfer and ignores unrelated files and retried bytes', async () => {
    vi.useFakeTimers();
    let chunk;
    const stop = vi.fn();
    useAssetPool({ watch(fn) { chunk = fn; return stop; } });
    try {
      const log = vi.fn();
      const onStep = vi.fn();
      const p = startAhead([
        ['hull', () => new Promise(() => {})],
        ['sky', () => Promise.resolve()],
      ], { ms: 45000, onStep, log });
      const url = hullMapUrl('plating', 'color', device().detail);
      await vi.advanceTimersByTimeAsync(30000);
      chunk('/h/1234' + url, 1000000, 4000000);
      const progress = onStep.mock.lastCall[0];
      expect(progress).toBeGreaterThan(0.5);
      expect(progress).toBeLessThan(1);
      await vi.advanceTimersByTimeAsync(30000);
      chunk('https://assets.example.com/abcd' + url, 2000000, 4000000);
      expect(onStep.mock.lastCall[0]).toBeGreaterThan(progress);
      await vi.advanceTimersByTimeAsync(30000);
      expect(log).not.toHaveBeenCalled();
      chunk(url, 1000000, 4000000);
      chunk('/textures/space/hull/other-4k.ktx2', 1000000, 4000000);
      chunk('/models/imperial/tie-defender.glb', 1000000, 4000000);
      await vi.advanceTimersByTimeAsync(15000);
      expect(log).toHaveBeenCalledOnce();
      await expect(p).resolves.toEqual({ late: ['hull'] });
      expect(stop).toHaveBeenCalledOnce();
    } finally {
      useAssetPool(null);
      vi.useRealTimers();
    }
  });

  it.each(['finished', 'left'])('drops the byte watcher as soon as the station wait is %s', async (end) => {
    let chunk;
    const stop = vi.fn();
    const reserve = vi.fn();
    useAssetPool({ watch(fn) { chunk = fn; return stop; } });
    try {
      let disposed = false;
      let hull, sky;
      const p = startAhead([
        ['hull', () => new Promise((resolve) => (hull = resolve))],
        ['sky', () => new Promise((resolve) => (sky = resolve))],
        ['tiestriker', reserve],
      ], { onStep: loadSteps(() => !disposed).ahead });
      if (end === 'left') {
        disposed = true;
        chunk(hullMapUrl('rock', 'normal', device().detail), 500000, 1000000);
      } else {
        hull();
        await Promise.resolve();
        await Promise.resolve();
      }
      expect(stop).toHaveBeenCalledOnce();
      expect(reserve).not.toHaveBeenCalled();
      sky();
      hull();
      await p;
      expect(stop).toHaveBeenCalledOnce();
      expect(reserve).toHaveBeenCalledTimes(disposed ? 0 : 1);
    } finally {
      useAssetPool(null);
    }
  });

  it('never starts a reserve download if the map was left while its last job was running', async () => {
    const reserve = vi.fn();
    const emit = vi.fn();
    let disposed = false;
    const steps = loadSteps((value, step) => !disposed && emit(value, step));
    let finish;
    const p = startAhead([
      ['hull', () => new Promise((resolve) => (finish = resolve))],
      ['sky', () => Promise.resolve()],
      ['tiedefender', reserve],
      ['tiestriker', reserve],
    ], { onStep: steps.ahead });
    await Promise.resolve();
    await Promise.resolve();
    expect(emit).toHaveBeenCalledTimes(2);
    disposed = true;
    finish();
    await expect(p).resolves.toEqual({ late: [] });
    expect(reserve).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('starts background jobs after foreground jobs settle without blocking or counting toward progress', async () => {
    const order = [];
    const steps = [];
    let finishFg;
    const fg = new Promise((r) => (finishFg = r));
    const never = new Promise(() => {});
    const p = startAhead(
      [['fg', () => fg]],
      {
        onStep: (f) => steps.push(f),
        background: [['bg', () => (order.push('bg'), never)]],
      },
    );
    expect(order).toEqual([]);
    finishFg();
    await expect(p).resolves.toEqual({ late: [] });
    expect(order).toEqual(['bg']);
    expect(steps.at(-1)).toBe(1);
    expect(steps.filter((s) => s > 0 && s < 1)).toEqual([]);
  });

  it('starts background jobs right away when foreground jobs are empty unless onStep(1) returns false', async () => {
    const ran = vi.fn();
    await expect(startAhead([], { background: [['bg', ran]] })).resolves.toEqual({ late: [] });
    expect(ran).toHaveBeenCalledOnce();
    const skipped = vi.fn();
    await expect(startAhead([], { onStep: () => false, background: [['bg', skipped]] })).resolves.toEqual({ late: [] });
    expect(skipped).not.toHaveBeenCalled();
  });

  it('with nothing to do is done at once', async () => {
    const onStep = vi.fn();
    await expect(startAhead([], { onStep })).resolves.toEqual({ late: [] });
    expect(onStep).toHaveBeenCalledWith(1);
  });
});
