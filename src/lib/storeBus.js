// Shared browser event-bus, safe Web Storage helpers, cross-tab storage
// subscription, listener-set subscription, and URL/hash query parameter
// reader used across src/lib/. Pure DOM guards (safe in Node / SSR / private windows).

export function safeStorage(kind = 'local') {
  const prop = kind === 'session' ? 'sessionStorage' : 'localStorage';
  try {
    const host = typeof window !== 'undefined' ? window : globalThis;
    return host?.[prop] ?? null;
  } catch {
    return null;
  }
}

export function readJson(storage, key, fallback = null) {
  try {
    const raw = storage?.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(storage, key, value) {
  try {
    if (!storage) return false;
    if (value === undefined) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function subscribeSet(listeners, fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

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
  const off = subscribeSet(listeners, fn);
  const onStorage = (e) => {
    if (e.key !== key) return;
    fn(read(e.storageArea ?? null));
  };
  const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
  if (hasWindow) window.addEventListener('storage', onStorage);
  return () => {
    off();
    if (hasWindow) window.removeEventListener('storage', onStorage);
  };
}

export function readQueryParam(key, search = '', hash = '') {
  return new URLSearchParams(search).get(key) ?? new URLSearchParams(String(hash).split('?')[1] ?? '').get(key);
}
