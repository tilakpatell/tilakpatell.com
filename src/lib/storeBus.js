// Shared browser event-bus, cross-tab storage subscription, and URL/hash query
// parameter reader used by settings, input, and device tier modules. Pure DOM
// guards (safe in Node / SSR / private windows).

export function emitEvent(eventName, listeners, detail) {
  for (const fn of listeners) {
    try {
      fn(detail);
    } catch {
      // keep notifying remaining subscribers
    }
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    }
  } catch {
    // ignore dispatch errors outside a browser window
  }
}

export function subscribeStorage(key, listeners, read, fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key !== key) return;
    fn(read(e.storageArea ?? null));
  };
  const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindow) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    if (hasWindow) window.removeEventListener('storage', onStorage);
  };
}

export function readQueryParam(key, search = '', hash = '') {
  return new URLSearchParams(search).get(key) ?? new URLSearchParams(String(hash).split('?')[1] ?? '').get(key);
}
