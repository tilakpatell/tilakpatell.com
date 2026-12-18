import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

// (no canvas under Node: one that draws nothing, so the station’s pieces are built and only the painting skipped)
class Ctx2D {
  constructor(c) {
    this.canvas = c;
  }
  measureText(t) {
    return { width: String(t).length * 10 };
  }
  getImageData(x, y, w, h) {
    return { data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { data: new Uint8ClampedArray(w * h * 4) };
  }
  createLinearGradient() {
    return { addColorStop() {} };
  }
  createRadialGradient() {
    return { addColorStop() {} };
  }
}
const proxied = (c) => new Proxy(new Ctx2D(c), { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? () => {} : undefined), set: () => true });
globalThis.OffscreenCanvas = class {
  constructor(w, h) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    return proxied(this);
  }
};
// (the canvases redrawn while running are the page’s own: one that draws nothing)
globalThis.document ??= { createElement: () => new OffscreenCanvas(4, 4) };

const build = async () => {
  const { createZone } = await import('../../../../../../lib/three/built/room');
  const { createLibrary } = await import('../../../../../../lib/three/built/library');
  const { createMaps } = await import('../../../../../../lib/three/built/maps');
  const mod = (await import('./station')).default;
  const fake = (S) => ({ size: S, colour: new OffscreenCanvas(4, 4), normal: new OffscreenCanvas(4, 4), orm: new OffscreenCanvas(4, 4), cut: null });
  const maps = createMaps({ tex: 64, deck: 64, paint: (n, s) => fake(s) });
  const root = new THREE.Group();
  const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], walk: [], act: { card() {}, stop() {}, fly() {}, stations() {}, toast() {} }, zones: {}, scene: root, turn: new THREE.Matrix4(), station: mod, stations: [{ id: 'home', name: 'Home', what: 'x', accent: '#fff', built: true }, { id: 'experience', name: 'Experience', what: 'x', accent: '#fff', built: true }], px: 1 };
  ctx.T = new Proxy({}, { get: (_, n) => maps.of(n) });
  ctx.L = createLibrary(maps);
  ctx.loadModel = async () => {
    throw new Error('no');
  };
  Object.assign(ctx.zones, mod.zones(createZone));
  for (const z of Object.values(ctx.zones)) root.add(z.group);
  await mod.build(ctx, async () => {});
  return { ctx, mod, root, createZone };
};

describe('the Experience station’s module', () => {
  it('builds every room of his, in his order, each lit by at most the pool, its things to use in the room it says', async () => {
    const { ctx, mod, root, createZone } = await build();
    let n = 0;
    root.traverse((o) => {
      if (o.isMesh) n++;
    });
    expect(n).toBeGreaterThan(300);
    expect(ctx.rooms.map((r) => r.Z.name)).toEqual(['hangar', 'lobby', 'nave', 'rotunda', 'instr', 'screen']);
    for (const [k, z] of Object.entries(ctx.zones)) {
      expect(z.rig.spots.length, k).toBeGreaterThan(0);
      expect(z.rig.spots.length, k).toBeLessThanOrEqual(4);
      expect(z.rig.points.length, k).toBeLessThanOrEqual(4);
    }
    // (the nave lights the pair of alcoves you stand between, and the crossing: his rigAt)
    const nave = ctx.zones.nave;
    const rigs = new Set([12, 20, 28, 40].map((z) => nave.rigAt(new THREE.Vector3(0, 1.7, z))));
    expect(rigs.size).toBe(4);
    const hots = ctx.hots.map((h) => h.userData.hot);
    // (the site’s words: six cases, six plaques and six marks are a role’s card, six panels its tools)
    const slots = hots.filter((h) => h.slot).map((h) => h.slot);
    for (let i = 0; i < 6; i++) {
      expect(slots.filter((s) => s === `role${i}`).length, `role${i}`).toBe(3);
      expect(slots.filter((s) => s === `tools${i}`).length, `tools${i}`).toBe(1);
    }
    // (the things to do: the questions at his lectern; and what he made usable says his card’s words)
    expect(hots.filter((h) => h.use).map((h) => h.use)).toEqual(['questions']);
    const own = hots.filter((h) => !h.slot && !h.use);
    expect(own.map((h) => h.label).sort()).toEqual(['Go outside', 'Read the directory', 'Turn the armillary', 'Wind up the timeline']);
    for (const h of own) expect(typeof h.fn(0), h.label).toBe('string');
    for (const h of hots) expect(Object.keys(mod.zones(createZone)), h.label).toContain(h.zone);
    // (a ring over each case for the passport, lit by the scene)
    expect(ctx.stamps.length).toBe(6);
  });

  it('stands nothing on a pad’s line, and every spot to read a thing where a person can stand', async () => {
    const { ctx } = await build();
    const { HANGAR, HB, READS, walkMask } = await import('./plan');
    for (const p of HANGAR.pads)
      for (const [x, , z, r] of ctx.blocks) {
        const onLine = z <= p.z && z >= HB.z0 && Math.abs(x - p.x) < p.r + r;
        expect(onLine, `${x}, ${z} on pad ${p.id}’s line`).toBe(false);
      }
    // (where you stand to read a thing is clear of everything he blocks, and of the rotunda’s plinth)
    for (const [k, r] of Object.entries(READS)) {
      const [x, z] = r.stand;
      expect(walkMask(x, z), k).toBe(true);
      for (const [bx, , bz, br] of ctx.blocks) expect(Math.hypot(x - bx, z - bz) > br + 0.25, `${k} stands in a block at ${bx}, ${bz}`).toBe(true);
    }
  });
});
