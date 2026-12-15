// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { describe, expect, it, vi } from 'vitest';

// The owner's budget for making a sector (space.test.js: ten in under 600 ms) holds with the bodies Astra's: a sector
// is made reading no Astra system, and a system's Astra bodies are made when something first reads them, once
// (the orchestrator's ruling, 2026-12-15)
vi.mock('../../../astra/expedition.js', async (real) => {
  const mod = await real();
  return { ...mod, lookup: vi.fn(mod.lookup) };
});
const { lookup } = await import('../../../astra/expedition.js');
const { UNIVERSE, fullSector } = await import('../shared/gen');
const { sectorJob, withMoons } = await import('./job');
const { worldOf } = await import('../../../lib/space/world.js');

describe('a sector’s Astra bodies, made when first read', () => {
  it('makes a sector reading no Astra system, then one when a system’s planets are read, and no more the second time', () => {
    lookup.mockClear();
    const s = fullSector(UNIVERSE, 23, 0, -11);
    expect(s.systems.length).toBeGreaterThan(50);
    expect(lookup).not.toHaveBeenCalled();
    const sys = s.systems[7];
    const first = sys.planets;
    expect(lookup.mock.calls.length).toBeGreaterThan(0);
    const n = lookup.mock.calls.length;
    expect(sys.planets).toBe(first);
    expect(lookup.mock.calls.length).toBe(n);
    for (const p of first) expect(worldOf(p.id)?.name, p.id).toBe(p.name);
  });

  it('sends a sector over from the worker without its Astra bodies, and makes them on the other side when read', () => {
    lookup.mockClear();
    const { answer } = sectorJob({ key: 'k', universe: UNIVERSE, sx: 24, sy: 0, sz: -11 });
    expect(lookup).not.toHaveBeenCalled();
    const sector = withMoons(structuredClone({ ...answer.sector, things: null }));
    expect(lookup).not.toHaveBeenCalled();
    const sys = sector.systems.find((x) => !x.host);
    expect(sys).toBeTruthy();
    for (const p of sys.planets) expect(worldOf(p.id)?.name, p.id).toBe(p.name);
    expect(lookup).toHaveBeenCalled();
  });

  it('lays a system’s Astra bodies within the further of its old law’s reach and the room round it, which nothing in the sector stands in, all but a few', () => {
    // (a few in a hundred can't fit even packed, their moons drawn in to the least: an Astra system of many planets
    // where the old law left little room. Measured 1.5 in a hundred over 2,125 systems; held at 2)
    let n = 0;
    let over = 0;
    for (const [sx, sz] of [[25, -11], [26, -11], [-7, 4], [12, 0]]) {
      for (const sys of fullSector(UNIVERSE, sx, 0, sz, { things: false }).systems) {
        if (sys.host) continue;
        n++;
        const room = Math.max(sys.reach, sys.room);
        if (sys.planets.some((p) => p.orbit + Math.max(p.radius, p.ringBand?.outer ?? 0, ...p.moonList.map((m) => m.orbit + m.radius)) > room + 1e-6)) over++;
      }
    }
    expect(n).toBeGreaterThan(800);
    expect(over).toBeLessThanOrEqual(0.02 * n);
  });

});
