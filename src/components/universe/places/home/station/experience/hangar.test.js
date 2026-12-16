import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

// (no canvas under Node: one that draws nothing, so the pieces are built and only the painting skipped)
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

describe('the Experience station’s hangar and lobby', () => {
  it('build over the true-size bay: his lamps, his things to use, and nothing on a pad’s line', async () => {
    const { createZone } = await import('../../../../../../lib/three/built/room');
    const { createLibrary } = await import('../../../../../../lib/three/built/library');
    const { createMaps } = await import('../../../../../../lib/three/built/maps');
    const { HB, LB, HANGAR } = await import('./plan');
    const { surfaces } = await import('./surfaces');
    const { buildHangar, buildLobby, DIRECTORY_SAYS } = await import('./hangar');
    const fake = (S) => ({ size: S, colour: new OffscreenCanvas(4, 4), normal: new OffscreenCanvas(4, 4), orm: new OffscreenCanvas(4, 4), cut: null });
    const maps = createMaps({ tex: 64, deck: 64, paint: (n, s) => fake(s) });
    const root = new THREE.Group();
    const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], walk: [], act: { card() {}, stop() {}, fly() {}, stations() {}, toast() {} }, zones: {}, scene: root, turn: new THREE.Matrix4(), station: { id: 'experience' }, stations: [{ id: 'experience', name: 'Experience', what: 'x', accent: '#fff', built: true }], px: 1 };
    ctx.T = new Proxy({}, { get: (_, n) => maps.of(n) });
    ctx.L = createLibrary(maps);
    ctx.zones.hangar = createZone('hangar', [HB.x0, 0, HB.z0], [HB.x1, HB.h, HB.z1], [0, 10, -50], {});
    ctx.zones.lobby = createZone('lobby', [LB.x0, 0, LB.z0], [LB.x1, LB.h, LB.z1], [0, 2.6, 5.2], {});
    for (const z of Object.values(ctx.zones)) root.add(z.group);
    const M = surfaces(ctx);
    buildHangar(ctx, M);
    buildLobby(ctx, M);
    let n = 0;
    root.traverse((o) => {
      if (o.isMesh) n++;
    });
    expect(n).toBeGreaterThan(40);
    for (const [k, z] of Object.entries(ctx.zones)) {
      expect(z.rig.spots.length, k).toBeGreaterThan(0);
      expect(z.rig.spots.length, k).toBeLessThanOrEqual(4);
      expect(z.rig.points.length, k).toBeLessThanOrEqual(4);
    }
    // (every lamp of the hangar’s rig hangs under its new roof, inside its walls)
    for (const l of [...ctx.zones.hangar.rig.spots, ...ctx.zones.hangar.rig.points]) {
      const p = l.p;
      expect(p[1]).toBeLessThan(HB.h);
      expect(Math.abs(p[0])).toBeLessThan(HB.x1);
    }
    // (what he made usable here: the EVA console, the departures board and the directory, which says the six alcoves)
    const labels = ctx.hots.map((h) => h.userData.hot.label).sort();
    expect(labels).toEqual(['Go outside', 'Pick a station', 'Read the directory']);
    expect(DIRECTORY_SAYS).toMatch(/^Six alcoves, the oldest role by the lobby: 1, /);
    // (nothing he blocks stands on a pad’s line from the mouth to the pad: a block within a pad’s radius of x 0, from
    // the mouth in to the pad, would stop a ship landing)
    for (const p of HANGAR.pads)
      for (const [x, , z, r] of ctx.blocks) {
        const onLine = z <= p.z && z >= HB.z0 && Math.abs(x - p.x) < p.r + r;
        expect(onLine, `${x}, ${z} on pad ${p.id}’s line`).toBe(false);
      }
  });
});
