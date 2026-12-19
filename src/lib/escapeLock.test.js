import { describe, expect, it, vi } from 'vitest';
import { createEscapeLock, isUnaskedLockLoss, shouldOpenOnLockLoss } from './escapeLock';

describe('isUnaskedLockLoss', () => {
  it('returns true only when a held lock drops without the app asking while visible', () => {
    expect(isUnaskedLockLoss({ was: true, locked: false, asked: false, hidden: false })).toBe(true);
    expect(isUnaskedLockLoss({ was: true, locked: false, asked: true, hidden: false })).toBe(false);
    expect(isUnaskedLockLoss({ was: true, locked: false, asked: false, hidden: true })).toBe(false);
    expect(isUnaskedLockLoss({ was: false, locked: false, asked: false, hidden: false })).toBe(false);
    expect(isUnaskedLockLoss({ was: true, locked: true, asked: false, hidden: false })).toBe(false);
  });
});

describe('shouldOpenOnLockLoss', () => {
  it('allows opening when enabled, closed, visible and nothing else owns the screen', () => {
    expect(shouldOpenOnLockLoss()).toBe(true);
    expect(shouldOpenOnLockLoss({ enabled: true, open: false, otherDialog: false, busy: false, hidden: false, typing: false })).toBe(true);
  });

  it('refuses when disabled, already open, covered by a modal, busy, hidden or typing', () => {
    expect(shouldOpenOnLockLoss({ enabled: false })).toBe(false);
    expect(shouldOpenOnLockLoss({ open: true })).toBe(false);
    expect(shouldOpenOnLockLoss({ otherDialog: true })).toBe(false);
    expect(shouldOpenOnLockLoss({ busy: true })).toBe(false);
    expect(shouldOpenOnLockLoss({ hidden: true })).toBe(false);
    expect(shouldOpenOnLockLoss({ typing: true })).toBe(false);
  });
});

describe('createEscapeLock', () => {
  it('fires onEscape on a single unasked pointer-lock drop and records what lost lock', () => {
    const onEscape = vi.fn();
    const canvas = { tagName: 'CANVAS' };
    const lock = createEscapeLock({ onEscape });

    expect(lock.onChange(canvas)).toBe(false);
    expect(lock.held()).toBe(canvas);
    expect(lock.lastLost()).toBeNull();

    expect(lock.onChange(null)).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onEscape).toHaveBeenCalledWith(canvas);
    expect(lock.held()).toBeNull();
    expect(lock.lastLost()).toBe(canvas);
  });

  it('stays quiet on programmatic release and clears lastLost', () => {
    const onEscape = vi.fn();
    const canvas = { tagName: 'CANVAS' };
    const lock = createEscapeLock({ onEscape });

    lock.onChange(canvas);
    lock.markProgrammatic();
    expect(lock.onChange(null)).toBe(false);
    expect(onEscape).not.toHaveBeenCalled();
    expect(lock.lastLost()).toBeNull();
  });

  it('preserves lastLost if markProgrammatic runs when nothing is held', () => {
    const canvas = { tagName: 'CANVAS' };
    const lock = createEscapeLock();

    lock.onChange(canvas);
    lock.onChange(null);
    lock.markProgrammatic();
    expect(lock.lastLost()).toBe(canvas);
  });

  it('suppresses onEscape when hidden or disallowed by isAllowed, and resets cleanly on relock', () => {
    const onEscape = vi.fn();
    let allow = false;
    const canvas = { tagName: 'CANVAS' };
    const lock = createEscapeLock({ onEscape, isAllowed: () => allow });

    lock.onChange(canvas);
    expect(lock.onChange(null, { hidden: true })).toBe(false);
    expect(onEscape).not.toHaveBeenCalled();

    lock.onChange(canvas);
    expect(lock.onChange(null)).toBe(false);
    expect(onEscape).not.toHaveBeenCalled();

    allow = true;
    lock.onChange(canvas);
    expect(lock.onChange(null)).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);

    lock.reset();
    expect(lock.held()).toBeNull();
    expect(lock.lastLost()).toBeNull();
  });
});
