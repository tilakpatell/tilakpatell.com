import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FLEET } from './fleetRickmorty';
import { buildModel } from './trafficModels';

// a canvas that takes any drawing and keeps none of it (the builders paint
// their plating, rust, cargo placards and decals on one; these tests check the material settings)
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything()), apply: () => anything(), set: () => true });
const had = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) };
});
afterAll(() => {
  globalThis.document = had;
});

const DIELECTRIC = new Set(['paint', 'cargo', 'decal', 'glass', 'crew', 'eyes', 'wings']);
const METALLIC = new Set(['metal', 'gear', 'cogs']);

describe('the Rick and Morty built fleet’s PBR materials', () => {
  it('every craft keeps paint, rust, cargo, decals and glass dielectric (metalness 0) and bare metal at 1', () => {
    for (const [kind, builder] of Object.entries(FLEET)) {
      const model = buildModel(builder, kind);
      try {
        const seen = new Set();
        model.group.traverse((o) => {
          if (!o.isMesh || !o.material) return;
          const m = o.material;
          if (!m.isMeshStandardMaterial) return;
          seen.add(o.name);
          if (DIELECTRIC.has(o.name)) {
            expect(m.metalness, `${kind}.${o.name} metalness`).toBe(0);
            if (o.name === 'glass' && !m.isMeshPhysicalMaterial) {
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

  it('the hauler’s rusted cab and cargo containers and the Council saucer’s decals are pure dielectrics, and the gear ship’s brass gears are bare metal', () => {
    const hauler = buildModel(FLEET.hauler, 'hauler');
    const council = buildModel(FLEET.councilship, 'councilship');
    const gear = buildModel(FLEET.gearship, 'gearship');
    try {
      const byName = (model) => {
        const out = {};
        model.group.traverse((o) => {
          if (o.isMesh) out[o.name] = o.material;
        });
        return out;
      };
      const h = byName(hauler);
      expect(h.paint.metalness).toBe(0);
      expect(h.cargo.metalness).toBe(0);
      expect(h.glass.metalness).toBe(0);
      const c = byName(council);
      expect(c.paint.metalness).toBe(0);
      expect(c.decal.metalness).toBe(0);
      expect(c.glass.metalness).toBe(0);
      const g = byName(gear);
      expect(g.paint.metalness).toBe(0);
      expect(g.glass.metalness).toBe(0);
      expect(g.gear.metalness).toBe(1);
      expect(g.cogs.metalness).toBe(1);
    } finally {
      hauler.dispose();
      council.dispose();
      gear.dispose();
    }
  });
});
