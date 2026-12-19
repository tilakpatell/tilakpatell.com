import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildGalaxyShip } from './fleet';
import { FLEET } from './fleetRebels';

// a canvas that takes any drawing and keeps none of it (the builders paint
// their plating on one; these tests check the material settings)
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything()), apply: () => anything(), set: () => true });
const had = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) };
});
afterAll(() => {
  globalThis.document = had;
});

const DIELECTRIC = new Set(['paint', 'glass']);
const METALLIC = new Set(['metal']);

describe('the Rebel and Imperial built fleet’s PBR materials', () => {
  it('every ship paints hulls and glass as dielectrics (metalness 0) and bare metal at 1', () => {
    for (const kind of Object.keys(FLEET)) {
      const model = buildGalaxyShip(kind);
      try {
        const seen = new Set();
        model.group.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const m = o.material;
          if (!m.isMeshStandardMaterial) return;
          seen.add(o.name);
          if (DIELECTRIC.has(o.name)) {
            expect(m.metalness, `${kind}.${o.name} metalness`).toBe(0);
            if (o.name === 'paint') {
              expect(m.roughness, `${kind}.paint roughness`).toBeGreaterThanOrEqual(0.35);
              expect(m.roughness, `${kind}.paint roughness`).toBeLessThanOrEqual(0.75);
            }
            if (o.name === 'glass') {
              expect(m.roughness, `${kind}.glass roughness`).toBeGreaterThan(0);
              expect(m.roughness, `${kind}.glass roughness`).toBeLessThanOrEqual(0.05);
            }
          } else if (METALLIC.has(o.name)) {
            expect(m.metalness, `${kind}.${o.name} metalness`).toBe(1);
            expect(m.roughness, `${kind}.${o.name} roughness`).toBeGreaterThanOrEqual(0.15);
            expect(m.roughness, `${kind}.${o.name} roughness`).toBeLessThanOrEqual(0.45);
          } else {
            throw new Error(`unexpected standard material mesh ${kind}.${o.name}`);
          }
        });
        expect(seen.has('paint'), `${kind} has paint`).toBe(true);
      } finally {
        model.dispose();
      }
    }
  });
});
