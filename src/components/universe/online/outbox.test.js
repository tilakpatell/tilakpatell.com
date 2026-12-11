import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOutbox } from './outbox';

describe('a room’s outbound bundles', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps a game action through a burst of movement, and each recipient’s newest pose', async () => {
    const send = vi.fn();
    const box = createOutbox({ latest: new Set(['p']), limit: 4, flushMs: 100, send });
    box.post(['play', 'start']);
    box.post(['p', 3, 'ally']);
    for (let i = 0; i < 100; i++) box.post(['p', i]);
    box.post(['p', 5, 'ally']);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith([['play', 'start'], ['p', 5, 'ally'], ['p', 99]]);
  });

  it('signs one bundle at a time and keeps only the latest movement while signing is slow', async () => {
    let finish;
    const firstBundle = new Promise((resolve) => { finish = resolve; });
    const send = vi.fn().mockReturnValueOnce(firstBundle);
    const box = createOutbox({ latest: new Set(['p']), limit: 4, flushMs: 100, send });
    box.post(['p', 0]);
    await vi.advanceTimersByTimeAsync(1);
    for (let i = 1; i <= 3; i++) {
      box.post(['p', i]);
      await vi.advanceTimersByTimeAsync(150);
    }
    box.post(['play', 'tag']);
    expect(send).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(1);
    expect(send.mock.calls[1][0]).toEqual([['play', 'tag'], ['p', 3]]);
  });

  it('keeps gameplay first at capacity', async () => {
    const send = vi.fn();
    const box = createOutbox({ latest: new Set(['p']), limit: 2, flushMs: 100, send });
    box.post(['play', 1]);
    box.post(['p', 2]);
    box.post(['play', 3]);
    box.post(['p', 4]);
    await vi.advanceTimersByTimeAsync(1);
    expect(send.mock.calls[0][0]).toEqual([['play', 1], ['play', 3]]);
  });
});
