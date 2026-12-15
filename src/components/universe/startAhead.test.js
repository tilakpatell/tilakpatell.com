import { describe, expect, it, vi } from 'vitest';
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

  it('with nothing to do is done at once', async () => {
    const onStep = vi.fn();
    await expect(startAhead([], { onStep })).resolves.toEqual({ late: [] });
    expect(onStep).toHaveBeenCalledWith(1);
  });
});
