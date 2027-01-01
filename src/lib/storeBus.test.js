import { describe, expect, it, vi } from 'vitest';
import { emitEvent, readJson, readQueryParam, safeStorage, subscribeSet, subscribeStorage, writeJson } from './storeBus';

describe('storeBus', () => {
  it('reads query params from search first and falls back to hash query', () => {
    expect(readQueryParam('tier', '?tier=low', '#/x?tier=high')).toBe('low');
    expect(readQueryParam('tier', '', '#/x?tier=high')).toBe('high');
    expect(readQueryParam('tier', '', '#/x')).toBeNull();
  });

  it('reads and writes JSON safely and guards blocked storage', () => {
    const map = new Map();
    const store = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
    expect(readJson(store, 'missing', { a: 1 })).toEqual({ a: 1 });
    expect(writeJson(store, 'k', { ok: true })).toBe(true);
    expect(readJson(store, 'k')).toEqual({ ok: true });
    expect(writeJson(store, 'k', undefined)).toBe(true);
    expect(readJson(store, 'k')).toBeNull();
    map.set('bad', '{not json');
    expect(readJson(store, 'bad', 'fb')).toBe('fb');
    expect(writeJson(null, 'k', 1)).toBe(false);

    vi.stubGlobal('window', {
      localStorage: store,
      get sessionStorage() {
        throw new Error('blocked');
      },
    });
    try {
      expect(safeStorage('local')).toBe(store);
      expect(safeStorage('session')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('subscribes and unsubscribes listener sets cleanly', () => {
    const set = new Set();
    const fn = () => {};
    const off = subscribeSet(set, fn);
    expect(set.has(fn)).toBe(true);
    off();
    expect(set.size).toBe(0);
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
