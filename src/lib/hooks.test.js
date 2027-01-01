import { describe, expect, it, vi } from 'vitest';
import { isCoarsePointer, isTypingTarget, local, onIdle, prefersReducedMotion, storage, watchAskedOnSite, watchVisible } from './hooks';

// a document as far as page visibility goes
function page(hidden = false) {
  const doc = new EventTarget();
  doc.hidden = hidden;
  doc.flip = (h) => {
    doc.hidden = h;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return doc;
}

describe('watching whether the page is showing', () => {
  it('says so at once, and again each time the tab is hidden or shown', () => {
    const doc = page(false);
    const seen = [];
    watchVisible(doc, (v) => seen.push(v));
    doc.flip(true);
    doc.flip(false);
    expect(seen).toEqual([true, false, true]);
  });
  it('starts hidden in a tab opened in the background', () => {
    const seen = [];
    watchVisible(page(true), (v) => seen.push(v));
    expect(seen).toEqual([false]);
  });
  it('stops when it’s let go', () => {
    const doc = page(false);
    const seen = [];
    const stop = watchVisible(doc, (v) => seen.push(v));
    stop();
    doc.flip(true);
    expect(seen).toEqual([true]);
  });
});

describe('reduced motion', () => {
  // (tests run with no browser: a page is a stand-in <html>)
  const withPage = (dataset, fn) => {
    globalThis.document = { documentElement: { dataset } };
    try {
      fn();
    } finally {
      delete globalThis.document;
    }
  };

  it('follows the visitor’s own setting on the site as well as the system’s', () => {
    withPage({ motion: 'reduced' }, () => expect(prefersReducedMotion()).toBe(true));
    withPage({}, () => expect(prefersReducedMotion()).toBe(false));
  });

  it('is off with no page at all', () => {
    expect(prefersReducedMotion()).toBe(false);
  });

  it('lets a watcher go', () => {
    const stop = watchAskedOnSite(() => {});
    expect(typeof stop).toBe('function');
    stop();
  });
});

describe('storage and local helpers', () => {
  const mem = () => {
    const map = new Map();
    return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
  };

  it('round-trips JSON and returns fallback on missing or broken storage', () => {
    vi.stubGlobal('window', { sessionStorage: mem(), localStorage: mem() });
    try {
      expect(storage.get('missing', 'def')).toBe('def');
      storage.set('a', { ok: true });
      expect(storage.get('a')).toEqual({ ok: true });
      local.set('b', [1, 2]);
      expect(local.get('b')).toEqual([1, 2]);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(storage.get('a', 99)).toBe(99);
    expect(local.get('b', 99)).toBe(99);
  });
});

describe('isTypingTarget, isCoarsePointer, and onIdle', () => {
  it('recognises editable and form elements safely', () => {
    expect(isTypingTarget(null)).toBe(false);
    class FakeEl {
      constructor(tagName, isContentEditable = false) {
        this.tagName = tagName;
        this.isContentEditable = isContentEditable;
      }
    }
    vi.stubGlobal('HTMLElement', FakeEl);
    try {
      expect(isTypingTarget(new FakeEl('INPUT'))).toBe(true);
      expect(isTypingTarget(new FakeEl('TEXTAREA'))).toBe(true);
      expect(isTypingTarget(new FakeEl('SELECT'))).toBe(true);
      expect(isTypingTarget(new FakeEl('DIV', true))).toBe(true);
      expect(isTypingTarget(new FakeEl('BUTTON'))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads coarse pointer media query and schedules/cancels idle callbacks', () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    const req = vi.fn((cb) => {
      cb();
      return 7;
    });
    vi.stubGlobal('window', {
      matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
      requestIdleCallback: req,
      cancelIdleCallback: cancel,
    });
    try {
      expect(isCoarsePointer()).toBe(true);
      const fn = vi.fn();
      const stop = onIdle(fn, { timeout: 4000 });
      expect(req).toHaveBeenCalledWith(fn, { timeout: 4000 });
      expect(fn).toHaveBeenCalledTimes(1);
      stop();
      expect(cancel).toHaveBeenCalledWith(7);
    } finally {
      vi.unstubAllGlobals();
    }

    const later = vi.fn();
    const stopFallback = onIdle(later, 1200);
    vi.advanceTimersByTime(1199);
    expect(later).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(later).toHaveBeenCalledTimes(1);
    stopFallback();
    vi.useRealTimers();
  });
});
