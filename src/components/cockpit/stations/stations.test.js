import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MOUNTS } from '../../../lib/flight/turret';
import { STATIONS, buildStation } from './index';

// (no DOM here: a canvas whose 2D context takes every call and gives back
// something that takes more, enough for the kit's painted textures)
const fakeCanvas = () => {
  const ctx = new Proxy(() => ctx, {
    get: (_, key) => (key === 'getImageData' || key === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 512 * 512), width: 512, height: 512 }) : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    set: () => true,
    apply: () => ctx,
  });
  return { width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {} };
};
let had;
beforeAll(() => {
  had = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() };
});
afterAll(() => {
  globalThis.document = had;
});

const count = (root) => {
  let draws = 0;
  let tris = 0;
  root.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    draws += 1;
    const g = o.geometry;
    if (!g) return;
    const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    tris += n * (o.isInstancedMesh ? o.count : 1);
  });
  return { draws, tris };
};

describe('the gun stations', () => {
  it('has one for each ship with a turret', () => {
    expect(Object.keys(STATIONS).sort()).toEqual(Object.keys(MOUNTS).sort());
  });
  it('has none for a ship without one', async () => {
    expect(await buildStation('nothing')).toBeNull();
  });
  for (const kind of Object.keys(STATIONS)) {
    describe(kind, () => {
      it('builds within a cockpit’s budget (the design’s A4: under 150 draws and 150,000 triangles on high)', async () => {
        const s = await buildStation(kind, { tier: 'high' });
        const { draws, tris } = count(s.inside);
        expect(draws).toBeGreaterThan(10);
        expect(draws).toBeLessThan(150);
        expect(tris).toBeLessThan(150000);
        s.dispose();
      });
      it('turns with the aim and keeps the eye in the turning part', async () => {
        const s = await buildStation(kind, { tier: 'mid' });
        expect(s.kind).toBe(kind);
        expect(s.eye).toHaveLength(3);
        expect(s.turn.parent).toBe(s.inside);
        const m = MOUNTS[kind];
        for (const p of m.arc.pitch) {
          s.update(1 / 60, 1, { aim: { y: 1.2, p }, heat: 0.5, firing: 1, read: { heat: 0.5, yaw: 1.2, pitch: p, target: { name: 'Hunter', range: 120 } } });
          expect(s.turn.rotation.y).toBeCloseTo(1.2, 9);
        }
        s.dispose();
      });
      it('is lit by the cabin rig, the lamps capped by the tier', async () => {
        const low = await buildStation(kind, { tier: 'low' });
        const ultra = await buildStation(kind, { tier: 'ultra' });
        expect(low.rig.lamps.length).toBeLessThanOrEqual(1);
        expect(ultra.rig.lamps.length).toBeGreaterThanOrEqual(low.rig.lamps.length);
        const state = ultra.rig.apply({ key: { dir: [0, 1, -0.5], colour: [1, 0.95, 0.9], intensity: 2 }, fill: { dir: [0, -1, 0], colour: [0.3, 0.4, 0.6], intensity: 0.4 }, shield: 20, t: 0.4, dt: 1 / 60 });
        expect(state.alarm).toBeGreaterThan(0);
        expect(ultra.rig.group.children.some((c) => c instanceof THREE.DirectionalLight)).toBe(true);
        low.dispose();
        ultra.dispose();
      });
    });
  }
});
