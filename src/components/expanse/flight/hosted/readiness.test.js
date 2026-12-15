import { describe, expect, it, vi } from 'vitest';
import { arrivalWait, firstView, loadingClock, requireHull, revealProgress } from './readiness';

describe('the first playable view', () => {
  it('counts overlapping work once and reserves completion for the first draw', () => {
    const seen = [];
    const report = revealProgress((k) => seen.push(k));
    report('sky', .9);
    report('landing', 1);
    report('sky', .6);
    report('hull', 1);
    report('ground', 1);
    report('sky', 1);
    report('shaders', 1);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen)).toBeLessThan(1);
    report('draw', 1);
    expect(seen.at(-1)).toBe(1);
  });

  it('waits for sky, hull and terrain before preparing shaders and drawing', async () => {
    const order = [];
    let frame = 0, release;
    const hull = new Promise((r) => (release = r));
    const hosted = { loaded: () => frame >= 3, failed: () => null, progress: () => frame / 3, stage: () => 'Sky', drawn: () => order.includes('draw') };
    await firstView({
      hosted, ground: Promise.resolve(true), hull, report: () => {}, alive: () => true,
      frame: async () => { if (++frame === 6) { order.push('hull'); release(); } },
      prepare: async () => order.push('shaders'), draw: async () => order.push('draw'),
    });
    expect(order).toEqual(['hull', 'shaders', 'draw']);
  });

  it('never hands over an empty frame, a failed planet or a cancelled load', async () => {
    const hosted = { loaded: () => true, stage: () => 'Ready', failed: () => null, drawn: () => false };
    const options = { hosted, ground: Promise.resolve(true), hull: Promise.resolve(), report: vi.fn(), prepare: vi.fn(), draw: vi.fn(), frame: async () => {}, alive: () => true };
    await expect(firstView(options)).rejects.toThrow(/draw/);
    await expect(firstView({ ...options, ground: Promise.resolve(false) })).rejects.toThrow(/ground/);
    await expect(firstView({ ...options, hosted: { ...hosted, failed: () => new Error('sky') } })).rejects.toThrow('sky');
    await firstView({ ...options, alive: () => false });
    expect(options.draw).toHaveBeenCalledTimes(1);
    expect(options.report).not.toHaveBeenCalledWith('draw', 1);
  });

  it('allows a cold compile to advance to the next material after a long pause', async () => {
    let t = 0;
    const hosted = { loaded: () => t >= 200000, failed: () => null, progress: () => .5, stage: () => t ? 'Materials' : 'Compile', drawn: () => true };
    const draw = vi.fn();
    await firstView({ hosted, ground: Promise.resolve(true), hull: Promise.resolve(), prepare: vi.fn(), draw, report: vi.fn(), frame: async () => (t += 100000), now: () => t, alive: () => true });
    expect(draw).toHaveBeenCalledOnce();
  });

  it('does not hang if a texture fetch stops', async () => {
    const hosted = { loaded: () => false, failed: () => null, progress: () => .1, stage: () => 'Sky' };
    let t = 0;
    await expect(firstView({ hosted, ground: Promise.resolve(true), hull: Promise.resolve(), report: () => {}, frame: async () => (t += 100000), now: () => t, alive: () => true })).rejects.toThrow(/Sky/);
  });
});

it('does not skip the landing after one blocked driver call but still bounds a failed load', async () => {
  let t = 0, frames = 0;
  const now = loadingClock(() => t);
  const signal = new AbortController().signal;
  await arrivalWait(30000, signal, async () => { t += frames++ ? 100 : 45000; }, () => true, now);
  expect(frames).toBe(291);
  expect(now()).toBe(30000);
  const stop = new AbortController();
  const frame = vi.fn(async () => stop.abort());
  await arrivalWait(30000, stop.signal, frame, () => true);
  expect(frame).toHaveBeenCalledOnce();
});

it('holds the capital camera for both models and never accepts a substitute or a failed download', async () => {
  let t = 0, resolve;
  const whole = new Promise((done) => (resolve = done));
  const opts = { alive: () => true, now: () => t, frame: async () => { t += 1000; if (t === 22000) resolve(true); } };
  await requireHull(whole, opts);
  expect(t).toBe(22000);
  await expect(requireHull(Promise.resolve(false), opts)).rejects.toThrow(/Star Destroyer/);
  await expect(requireHull(Promise.reject(new Error('asset')), opts)).rejects.toThrow(/Star Destroyer/);
  await expect(requireHull(new Promise(() => {}), opts)).rejects.toThrow(/Star Destroyer/);
  await requireHull(new Promise(() => {}), { ...opts, alive: () => false });
});
