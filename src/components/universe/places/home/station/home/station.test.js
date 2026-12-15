import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

// (no canvas under Node: one that draws nothing, so the station’s pieces are built and only the painting skipped)
class Ctx2D {
  constructor(c) { this.canvas = c; }
  measureText(t) { return { width: String(t).length * 10 }; }
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}
const proxied = (c) => new Proxy(new Ctx2D(c), { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return proxied(this); } };

describe('the Home station’s module', () => {
it('builds every room, its things to use and what blocks the walker, each in the room it is said to be', async () => {
  const { createZone } = await import('../../../../../../lib/three/built/room');
  const { createLibrary } = await import('../../../../../../lib/three/built/library');
  const { createMaps } = await import('../../../../../../lib/three/built/maps');
  const mod = (await import('./station')).default;
  const fake = (S) => ({ size: S, colour: new OffscreenCanvas(4, 4), normal: new OffscreenCanvas(4, 4), orm: new OffscreenCanvas(4, 4), cut: null });
  const maps = createMaps({ tex: 64, deck: 64, paint: (n, s) => fake(s) });
  const root = new THREE.Group();
  const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], walk: [], act: { card() {}, stop() {}, fly() {}, stations() {}, toast() {} }, zones: {}, scene: root, turn: new THREE.Matrix4(), station: mod, stations: [{ id: 'home', name: 'Home', what: 'x', accent: '#fff', built: true }], px: 1 };
  ctx.T = new Proxy({}, { get: (_, n) => maps.of(n) });
  ctx.L = createLibrary(maps);
  ctx.loadModel = async () => { throw new Error('no'); };
  Object.assign(ctx.zones, mod.zones(createZone));
  for (const z of Object.values(ctx.zones)) root.add(z.group);
  await mod.build(ctx, async () => {});
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n++;
  });
  for (const z of Object.values(ctx.zones)) z.localize();
  expect(n).toBeGreaterThan(100);
  // (every room has its lamps for the pool, at most four spots and four points; the hull’s borrowed)
  for (const [k, z] of Object.entries(ctx.zones)) {
    expect(z.rig.spots.length, k).toBeGreaterThan(0);
    expect(z.rig.spots.length, k).toBeLessThanOrEqual(4);
    expect(z.rig.points.length, k).toBeLessThanOrEqual(4);
  }
  // (his rooms built in order, the hull round all seven, and his three pads painted in the bay)
  expect(ctx.rooms.map((r) => r.Z.name)).toEqual(['hangar', 'lobby', 'atrium', 'cantina', 'garden', 'gallery', 'screen']);
  // (what he made usable: the panels of the site’s words, the things to do, and his own)
  const hots = ctx.hots.map((h) => h.userData.hot);
  expect(hots.filter((h) => h.slot).length).toBe(13);
  expect(hots.filter((h) => h.use).map((h) => h.use).sort()).toEqual(['bar', 'course', 'postcard-c137', 'postcard-castle', 'postcard-desert', 'postcard-rim', 'postcard-scranton', 'postcard-shire']);
  expect(hots.filter((h) => !h.slot && !h.use).map((h) => h.label).sort()).toEqual(['Go outside', 'Look through the telescope', 'Turn the orrery']);
  for (const h of hots) expect(Object.keys(mod.zones(createZone)), h.label).toContain(h.zone);
});
});
