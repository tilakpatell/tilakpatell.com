// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector } from './shared/gen';
import { addressOf, worldOf } from '../../lib/space/world.js';
import { moonRadiusOf, moonTypeOf, radiusOf, typeOf } from './gen/astraBodies';

// The planet on the map is the world a pilot lands on (the orchestrator's order for Astra's swap, 2026-12-15, on
// the owner's “replace tilakpatells logic for astra for world generation completely”): for 200 of the map's
// generated planets and moons, near home and far, on the level and above it, in families and past the old ids'
// range, the body the map draws (its kind, planet or moon; its type; its size) is Astra's world at the same address
// (lib/space/world.js's worldOf, which the flight and the landing open), by the one mapping (gen/astraBodies.js).
const SECTORS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [2, 0, 1], [-3, 0, 2], [5, 0, -3], [40, 0, -3], [1, 1, 0], [-2, -1, 3], [300, 0, -7], [-100000, 0, 4]];

describe('the map’s generated bodies are Astra’s worlds', () => {
  it('draws, for 200 of them, the kind, type and size of the world at the same address', () => {
    const bodies = [];
    for (const [sx, sy, sz] of SECTORS) {
      const s = fullSector(UNIVERSE, sx, sy, sz, { things: false, lattice: false });
      for (const sys of s.systems) for (const p of sys.planets) bodies.push(['planet', p, null], ...(p.moonList ?? []).map((m) => ['moon', m, p]));
    }
    // (an even spread of them, every kind of sector among them)
    const step = Math.max(1, Math.floor(bodies.length / 200));
    const sample = bodies.filter((_, i) => i % step === 0).slice(0, 200);
    expect(sample.length).toBe(200);
    for (const [kind, b] of sample) {
      expect(addressOf(b.id), b.id).toBeTruthy();
      const world = worldOf(b.id);
      expect(world, b.id).toBeTruthy();
      expect(world.primary ? 'moon' : 'planet', b.id).toBe(kind);
      if (kind === 'planet') {
        expect(b.type, b.id).toBe(typeOf(world));
        expect(b.radius, b.id).toBe(radiusOf(world));
      } else {
        expect(b.type, b.id).toBe(moonTypeOf(world));
        expect(b.radius, b.id).toBe(moonRadiusOf(world));
      }
      expect(b.name, b.id).toBe(world.name);
    }
  });
});
