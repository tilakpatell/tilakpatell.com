import { describe, expect, it, vi } from 'vitest';
import { emitEvent, readQueryParam, subscribeStorage } from './storeBus';

describe('storeBus', () => {
  it('reads query params from search first and falls back to hash query', () => {
    expect(readQueryParam('tier', '?tier=low', '#/x?tier=high')).toBe('low');
    expect(readQueryParam('tier', '', '#/x?tier=high')).toBe('high');
    expect(readQueryParam('tier', '', '#/x')).toBeNull();
  });

  it('notifies all listeners even when one throws and cleans up subscriptions', () => {
    const listeners = new Set();
    const seen = [];
    const bad = () => {
      throw new Error('boom');
    };
    const unsub1 = subscribeStorage('k', listeners, (s) => s, bad);
    const unsub2 = subscribeStorage('k', listeners, (s) => s, (v) => seen.push(v));
    emitEvent('tp:test', listeners, 42);
    expect(seen).toEqual([42]);
    unsub1();
    unsub2();
    expect(listeners.size).toBe(0);
  });

  it('invokes storage callback only on matching key when window exists', () => {
    const handlers = {};
    vi.stubGlobal('window', {
      addEventListener: (k, fn) => { handlers[k] = fn; },
      removeEventListener: (k) => { delete handlers[k]; },
      dispatchEvent: () => true,
    });
    try {
      const listeners = new Set();
      const got = [];
      const stop = subscribeStorage('my-key', listeners, (area) => area?.v ?? null, (v) => got.push(v));
      handlers.storage({ key: 'other', storageArea: { v: 1 } });
      handlers.storage({ key: 'my-key', storageArea: { v: 2 } });
      expect(got).toEqual([2]);
      stop();
      expect(handlers.storage).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
