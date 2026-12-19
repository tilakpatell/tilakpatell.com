// The portal fluid’s atlases, loaded once a page and shared by every face and
// tunnel that draws them (lib/three/textures.js caches each file by URL). A
// material starts on its own procedural fluid and takes the atlas up as it
// arrives, fading over a little more than half a second, so nothing flashes.
//
//   loadPortalSwirl(level, { renderer }) → Promise<{ swirl, flow, cell }>
//   loadPortalTunnel(level, { renderer }) → Promise<{ tunnel, flow, cell }>
//   portalSwirlNow(level), portalTunnelNow(level) → the same, once loaded, or null
//   prefetchPortalAssets(level, { tunnel }) → warms the browser’s cache
//   placeholderTexture() → the 1 × 1 texture a sampler holds until then
//   atlasRamp(ms) → a uniform whose value runs 0 → 1 from start()
//   portalLevel(level) → the detail level to load (this device’s by default)

import * as THREE from 'three';
import { detailLevel } from '../../detail';
import { loadTexture } from '../textures';
import { PORTAL_LEVELS, swirlUrls, tunnelUrls } from './core';

// (the fluid’s cells are sampled as data, never through a colour transfer; no
// mipmaps, so a cell never bleeds into the next one as it shrinks)
const DATA = { color: false, mipmaps: false, wrap: false };
const browser = () => typeof window !== 'undefined' && typeof document !== 'undefined';

export function portalLevel(level) {
  if (level && PORTAL_LEVELS[level]) return level;
  try {
    return detailLevel();
  } catch {
    return 'high';
  }
}

const loads = new Map(); // `${kind}:${level}` → Promise
const ready = new Map(); // `${kind}:${level}` → the loaded set
function load(kind, level, urls, renderer) {
  const key = `${kind}:${level}`;
  if (!loads.has(key)) {
    const [main, flow] = urls;
    const p = Promise.all([loadTexture(main, { renderer, ...DATA }), loadTexture(flow, { renderer, ...DATA })]).then(([a, b]) => {
      const set = { [kind]: a, flow: b, cell: PORTAL_LEVELS[level] };
      ready.set(key, set);
      return set;
    });
    // (a file that can’t be had is asked for again next time)
    p.catch(() => loads.delete(key));
    loads.set(key, p);
  }
  return loads.get(key);
}

export function loadPortalSwirl(level, { renderer = null } = {}) {
  const l = portalLevel(level);
  if (!browser()) return Promise.reject(new Error('no browser to load the portal in'));
  const { swirl, flow } = swirlUrls(l);
  return load('swirl', l, [swirl, flow], renderer);
}

export function loadPortalTunnel(level, { renderer = null } = {}) {
  const l = portalLevel(level);
  if (!browser()) return Promise.reject(new Error('no browser to load the portal in'));
  const { tunnel, flow } = tunnelUrls(l);
  return load('tunnel', l, [tunnel, flow], renderer);
}

export const portalSwirlNow = (level) => ready.get(`swirl:${portalLevel(level)}`) ?? null;
export const portalTunnelNow = (level) => ready.get(`tunnel:${portalLevel(level)}`) ?? null;

// Before a scene that opens a portal is shown: the files into the browser’s
// cache, so the atlas is there by the time the first face asks for it.
export function prefetchPortalAssets(level, { tunnel = true } = {}) {
  if (!browser() || typeof fetch !== 'function') return;
  const l = portalLevel(level);
  const urls = [...Object.values(swirlUrls(l)), ...(tunnel ? Object.values(tunnelUrls(l)) : [])];
  for (const url of urls) fetch(url).catch(() => {});
}

let blank = null;
export function placeholderTexture() {
  if (!blank) {
    // (no liquid: the mask nought, so a face shows its procedural fluid alone)
    blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.colorSpace = THREE.NoColorSpace;
    blank.needsUpdate = true;
  }
  return blank;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
// A uniform that runs from 0 to 1 over `ms` once started: read each frame as
// the material draws, so a face fades its atlas in with no update of its own.
export function atlasRamp(ms = 650) {
  let at = null;
  return {
    start(instant = false) {
      if (at == null) at = instant ? -Infinity : now();
    },
    get value() {
      return at == null ? 0 : Math.min(1, Math.max(0, (now() - at) / ms));
    },
    set value(v) {
      at = v >= 1 ? -Infinity : v <= 0 ? null : now() - v * ms;
    },
  };
}
