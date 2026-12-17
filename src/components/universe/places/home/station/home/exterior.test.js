import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

// (no canvas under Node: one that draws nothing, as station.test.js's)
class Ctx2D {
  constructor(c) { this.canvas = c; }
  measureText(t) { return { width: String(t).length * 10 }; }
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}
const proxied = (c) => new Proxy(new Ctx2D(c), { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.OffscreenCanvas ??= class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return proxied(this); } };

describe('the Home station from outside', () => {
  it('asks for exactly the surfaces it says it wears, so the map can paint them ahead, one a frame', async () => {
    const { createLibrary } = await import('../../../../../../lib/three/built/library');
    const { createMaps } = await import('../../../../../../lib/three/built/maps');
    const { buildExterior, SURFACES } = await import('./exterior');
    const asked = [];
    const fake = (S) => ({ size: S, colour: new OffscreenCanvas(4, 4), normal: new OffscreenCanvas(4, 4), orm: new OffscreenCanvas(4, 4), cut: null });
    const maps = createMaps({ tex: 64, deck: 64, paint: (n, s) => (asked.push(n), fake(s)) });
    const ref = new THREE.Group();
    buildExterior({ L: createLibrary(maps), T: new Proxy({}, { get: (_, n) => maps.of(n) }), zones: { ext: { group: ref, tick: [] } }, noAO: [], noProbe: [] });
    expect([...asked].sort()).toEqual([...SURFACES].sort());
    // (painted ahead, the build paints nothing more)
    const before = asked.length;
    buildExterior({ L: createLibrary(maps), T: new Proxy({}, { get: (_, n) => maps.of(n) }), zones: { ext: { group: new THREE.Group(), tick: [] } }, noAO: [], noProbe: [] });
    expect(asked.length).toBe(before);
  });
});
