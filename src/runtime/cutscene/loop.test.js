import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runLoop } from './loop';

describe('the worker’s frame loop', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('steps sixty times a second where there is no requestAnimationFrame, till a step says no', () => {
    expect(typeof globalThis.requestAnimationFrame).toBe('undefined');
    let n = 0;
    const step = vi.fn(() => ++n < 5);
    runLoop(step);
    expect(step).not.toHaveBeenCalled(); // (the first step is the next frame’s)
    vi.advanceTimersByTime(1000);
    expect(step).toHaveBeenCalledTimes(5);
    expect(typeof step.mock.calls[0][0]).toBe('number');
  });

  it('stops when told', () => {
    const step = vi.fn(() => true);
    const stop = runLoop(step);
    vi.advanceTimersByTime(100);
    const seen = step.mock.calls.length;
    expect(seen).toBeGreaterThanOrEqual(5);
    stop();
    vi.advanceTimersByTime(1000);
    expect(step).toHaveBeenCalledTimes(seen);
  });
});
