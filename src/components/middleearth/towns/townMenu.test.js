import { describe, expect, it, vi } from 'vitest';
import { listSlot } from './townMenu';

describe('the town’s open list, for Esc', () => {
  it('closes the list that is open, and says so', () => {
    const slot = listSlot();
    const close = vi.fn();
    slot.open(close);
    expect(slot.close()).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('has nothing to close with no list open, or once it has gone', () => {
    const slot = listSlot();
    expect(slot.close()).toBe(false);
    const close = vi.fn();
    const gone = slot.open(close);
    gone();
    expect(slot.close()).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
  it('keeps the newer list when an older one goes', () => {
    const slot = listSlot();
    const first = vi.fn();
    const second = vi.fn();
    const firstGone = slot.open(first);
    slot.open(second);
    firstGone();
    expect(slot.close()).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
