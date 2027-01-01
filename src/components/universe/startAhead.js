// What the first view wants, fetched and made behind its loading page.
// The map’s stations and sky get first choice of a connection. The two
// Imperial kinds outside the starting traffic (sides.js) wait for the
// foreground to finish. Their files then travel while prepareScene sends
// the first view to the chip. glbFleet.js readies them in idle slices.
//
// startAhead(jobs, { ms, onStep, log, timer, clear, background }) → Promise<{ late: string[] }>
//   jobs: [[name, () => Promise], …]. A failed asset keeps its usual fallback.
//   background: optional non-blocking jobs started once foreground jobs settle.
//   onStep(f): 0…1, the share of foreground work done. The map returns
//   false once disposed, so a late job cannot start more requests.
//   late: names still coming on a timeout. On the map only, where a 4K
//   hull set alone takes over a minute at 9 Mbit/s, bound a stall, as the
//   asset pool does. A completed job or new hull bytes renew the wait.

import { assetPool, atPriority } from '../../lib/assetLoad';
import { device } from '../../lib/device';
import { hullMapUrls } from '../../lib/three/hull/materials';
import { currentRuntime } from '../../runtime/current';

export const AHEAD_MS = 45000;
export const FOREGROUND_PRIORITY = 2;
export const BACKGROUND_PRIORITY = -2;
export const reserveHull = (name) => name === 'tiestriker' || name === 'tiedefender';
const first = new Set(['decoders', 'hull', 'sky']);
const SKY_PATHS = ['/astra/galactic16.webp', '/astra/sky/milky-way-8k.webp', '/astra/sky/milky-way-4k.webp', '/astra/galaxy-turbulence.webp'];

// Background asset loaders created during scene.js create() (4K station hulls on
// mines/wrecks/built things, main-belt asteroid rocks) must not grab all 8
// assetPool() slots ahead of planet maps and startAhead foreground fetches.
// While a non-low universe mount is loading, hold them until startAhead's
// foreground batch settles (still before prepareScene and first-frame reveal,
// so reveal-check.mjs sees zero late fetches in the first 5 s).
const deferred = new Set();
let foregroundBusy = false;
let fallbackObserver = null;
let fallbackTimer = null;

const isLoadingUniverse = () => {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return false;
  if (!document.querySelector('[data-gl="loading"]')) return false;
  try {
    return device().tier !== 'low';
  } catch {
    return false;
  }
};

function clearFallback() {
  fallbackObserver?.disconnect();
  fallbackObserver = null;
  if (fallbackTimer != null) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

function flushDeferred() {
  clearFallback();
  const list = [...deferred];
  deferred.clear();
  for (const entry of list) {
    if (!entry.cancelled) entry.run();
  }
}

function armFallback() {
  if (fallbackObserver || typeof document === 'undefined' || typeof document.querySelector !== 'function' || typeof MutationObserver === 'undefined') return;
  const check = () => {
    if (!deferred.size) return clearFallback();
    if (foregroundBusy || document.querySelector?.('[data-gl="loading"]')) return;
    clearFallback();
    if (document.querySelector?.('[data-gl="on"]')) {
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null;
        if (!foregroundBusy) flushDeferred();
      }, 5500);
    } else {
      flushDeferred();
    }
  };
  fallbackObserver = new MutationObserver(check);
  fallbackObserver.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-gl'] });
}

export function afterForeground(fn, { priority = BACKGROUND_PRIORITY } = {}) {
  if (typeof fn !== 'function') return () => {};
  const run = () => {
    try {
      atPriority(priority, fn);
    } catch {
      /* optional background asset */
    }
  };
  if (!foregroundBusy && !isLoadingUniverse()) {
    run();
    return () => {};
  }
  const entry = { run, cancelled: false };
  deferred.add(entry);
  armFallback();
  return () => {
    entry.cancelled = true;
    deferred.delete(entry);
    if (!deferred.size) clearFallback();
  };
}

// Canonical path for deduplicating hashed (/h/<hash12>/…) or bucket URLs.
const canonicalUrl = (url) => {
  const clean = String(url).split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/i, '');
  return clean.replace(/^\/h\/[0-9a-f]{12}(?=\/)/i, '').replace(/^\/[0-9a-f]{12}(?=\/)/i, '');
};

const isForegroundAsset = (path, pending) => {
  if (!path || path.includes('/textures/space/hull/')) return false;
  if (path.includes('tie-defender') || path.includes('tie-striker')) return false;
  for (const [name] of pending) {
    if (name === 'sky' && SKY_PATHS.some((p) => path.endsWith(p))) return true;
    if (name !== 'sky' && name !== 'decoders' && name !== 'foes' && name !== 'hull worker' && (path.includes('/models/') || path.includes('/games/'))) return true;
  }
  return false;
};

// A station’s 14 maps share one job. Count each file’s fraction once,
// keeping one share for decoding and fitting. The site and the bucket
// both prefix the same path with their hash. A retry must pass the old
// mark before it counts. Tell the bar at most once per 128 KiB per file.
function watchHull(tell) {
  const pool = assetPool();
  if (typeof pool?.watch !== 'function') return () => {};
  const files = new Map([...hullMapUrls(device().detail)].map((url) => [url, { bytes: 0, share: 0 }]));
  let received = 0;
  return pool.watch((url, bytes, total) => {
    if (typeof url !== 'string') return;
    const file = files.get(url.slice(url.lastIndexOf('/textures/space/hull/')));
    if (!file || bytes <= file.bytes || (bytes !== total && bytes - file.bytes < 128 * 1024)) return;
    const share = total ? Math.min(1, bytes / total) : file.share;
    received += share - file.share;
    file.bytes = bytes;
    file.share = share;
    tell(received / (files.size + 1), url);
  });
}

// Live byte progress across foreground sky + active fleet GLB fetches so the bar
// advances smoothly from 50%→58% instead of freezing at 53% during large downloads.
function watchForeground(pending, tell) {
  const pool = assetPool();
  const files = new Map();
  const shareOf = () => {
    if (!pending.size) return 0;
    let sum = 0;
    let active = 0;
    for (const [key, f] of files) {
      if (!isForegroundAsset(key, pending)) continue;
      sum += f.share;
      active += 1;
    }
    if (!active) return 0;
    const denom = Math.max(pending.size, active);
    const cap = Math.max(0, pending.size - 0.15);
    return Math.min(cap, (sum / denom) * pending.size);
  };
  if (typeof pool?.watch !== 'function') return { stop: () => {}, shareOf };
  const stop = pool.watch((url, bytes, total) => {
    if (typeof url !== 'string' || !pending.size) return;
    const key = canonicalUrl(url);
    if (!isForegroundAsset(key, pending)) return;
    const prev = files.get(key) ?? { bytes: 0, share: 0 };
    if (bytes <= prev.bytes || (bytes !== total && bytes - prev.bytes < 64 * 1024)) return;
    const share = total ? Math.min(1, bytes / total) : prev.share;
    files.set(key, { bytes, share });
    tell(shareOf(), key);
  });
  return { stop, shareOf };
}

function begin(run, priority) {
  try {
    return Promise.resolve(priority == null ? run() : atPriority(priority, run)).catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

export function startAhead(jobs, { ms = AHEAD_MS, onStep = null, log = (m) => console.info(m), timer = setTimeout, clear = clearTimeout, background = [], events = currentRuntime()?.events ?? null } = {}) {
  const list = jobs.filter(([, run]) => typeof run === 'function');
  const bg = Array.isArray(background) ? background.filter(([, run]) => typeof run === 'function') : [];
  if (!list.length) {
    if (onStep?.(1) !== false) {
      for (const [, run] of bg) begin(run, BACKGROUND_PRIORITY);
      flushDeferred();
    }
    return Promise.resolve({ late: [] });
  }
  const hasSky = list.some(([name]) => name === 'sky');
  const map = list.some(([name]) => name === 'hull') && hasSky;
  const later = map ? list.filter(([name]) => reserveHull(name)) : [];
  const now = list.filter((job) => !later.includes(job));
  now.sort(([a], [b]) => Number(first.has(b)) - Number(first.has(a)));
  const pending = new Set(now);
  if (onStep?.(0) === false) return Promise.resolve({ late: [] });
  foregroundBusy = true;
  return new Promise((resolve) => {
    let done = false;
    let stop = null;
    let fgShare = null;
    let offSkip = null;
    let waitBeat = null;
    let extra = 0;
    let best = 0;
    let activeFile = null;
    const finish = (late = [], { aborted = false } = {}) => {
      if (done) return;
      done = true;
      foregroundBusy = false;
      clear(t);
      if (waitBeat != null) clearInterval(waitBeat);
      waitBeat = null;
      stop?.();
      stop = null;
      offSkip?.();
      offSkip = null;
      if (!aborted) flushDeferred();
      resolve({ late });
    };
    const startBackground = () => {
      for (const [, run] of later) begin(run, BACKGROUND_PRIORITY);
      for (const [, run] of bg) begin(run, BACKGROUND_PRIORITY);
    };
    const timeout = () => {
      const late = [...pending].map(([name]) => name);
      log?.(`[reveal] start-ahead timed out after ${ms} ms, lifting with ${late.join(', ')} still coming`);
      startBackground();
      finish(late);
    };
    const skip = () => {
      if (done) return;
      const late = [...pending].map(([name]) => name);
      log?.(`[reveal] start-ahead skipped, lifting with ${late.join(', ')} still coming`);
      startBackground();
      finish(late);
    };
    let t = timer(timeout, ms);
    const progress = () => {
      const cap = pending.size ? Math.min(extra, Math.max(0, pending.size - 0.01)) : 0;
      best = Math.max(best, (now.length - pending.size + cap) / now.length);
      if (onStep?.(best) === false) return finish([], { aborted: true });
      if (!pending.size) {
        startBackground();
        finish();
      } else if (map) {
        clear(t);
        t = timer(timeout, ms);
      }
    };
    if (map) {
      stop = watchHull((share, url) => {
        extra = share;
        if (url) activeFile = canonicalUrl(url);
        progress();
      });
    } else if (hasSky) {
      const watcher = watchForeground(pending, (share, url) => {
        extra = share;
        if (url) activeFile = url;
        progress();
      });
      stop = watcher.stop;
      fgShare = watcher.shareOf;
    }
    if (events?.on) {
      offSkip = events.on('prepare-skip', (e) => {
        if (!e?.module || e.module === 'universe') skip();
      });
    }
    if (events?.emit && hasSky) {
      waitBeat = setInterval(() => {
        if (done) return;
        const waiting = assetPool()?.progress?.()?.waiting?.url ?? activeFile;
        if (waiting) events.emit('prepare-wait', { module: 'universe', file: waiting });
      }, 1000);
    }
    for (const job of now) {
      begin(job[1], FOREGROUND_PRIORITY).then(() => {
        if (done) return;
        pending.delete(job);
        if (job[0] === 'hull') {
          stop?.();
          stop = null;
          extra = 0;
        } else if (fgShare) {
          extra = fgShare();
        }
        progress();
      });
    }
  });
}
