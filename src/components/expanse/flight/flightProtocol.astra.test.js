// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import { ROOM, netKeyOf } from './flightProtocol';
import { cellTag, parseTag } from '../../../lib/net/cells';
import { fullSector } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { PLANETS, planetSpecOf } from './planets';
import { worldOf } from '../../../lib/space/world';

describe('the room’s name', () => {
  // generated planets and moons of a layer, as the map names them with Astra's worlds on, `n` at most
  const idsOf = (sx, sy, sz, n) => fullSector(UNIVERSE, sx, sy, sz).systems.flatMap((s) => s.planets.flatMap((p) => [p.id, ...(p.moonList ?? []).map((m) => m.id)])).slice(0, n);

  it('names a room by its planet and chart, in tags the cells read', () => {
    const named = PLANETS.filter((p) => !p.id.startsWith('e:'));
    expect(named).toHaveLength(37);
    for (const p of named) expect(netKeyOf(p.id)).toBe(p.id);
    expect(ROOM(netKeyOf('hoth'))).toBe('fly-v1:hoth');
    expect(netKeyOf('e:1,0:0:1')).toBe('e_1c0_0_1');
    expect(netKeyOf('E:1,0:0:1', '4,7')).toBe('e_1c0_0_1_k4c7');
    // (an Astra world's address, in the same letters)
    expect(netKeyOf('u1:mw:2049:1')).toBe('u1_mw_2049_1');
    expect(netKeyOf('u1:mw:2049:3:0', '4,7')).toBe('u1_mw_2049_3_0_k4c7');

    // (the thirteen, and the first layer's own after them: Astra's bodies, as many as the map lays there)
    const laid = [...idsOf(1, 0, 0, 113), ...idsOf(2, 1, -3, 100)];
    expect(laid).toHaveLength(213);
    const ids = [...new Set([...PLANETS.slice(37).map((p) => p.id), ...laid].map((id) => id.toLowerCase()))];
    // (three of the thirteen are past what Astra's system holds, so the map lays no body there: each is the world of
    // one the map does lay, lib/space/world.js's wrap, and so that world's room)
    const roster = PLANETS.slice(37).map((p) => p.id);
    const past = roster.filter((id) => !laid.some((x) => x.toLowerCase() === id));
    expect(past).toEqual(['e:1,0:0:4', 'e:1,0:0:5', 'e:1,0:0:6']);
    expect(ids.length).toBe(213 + past.length);
    for (const id of past) {
      const twin = roster.find((x) => x !== id && worldOf(x).id === worldOf(id).id);
      expect(laid.map((x) => x.toLowerCase()), id).toContain(twin);
      expect(netKeyOf(planetSpecOf(id).address, '4,7'), id).toBe(netKeyOf(planetSpecOf(twin).address, '4,7'));
    }
    const keys = [];
    for (const [id, chart] of [...ids.flatMap((id) => [[id, null], [id, '4,7']]), ['e:-999999,-999999,-999999:9999:99:9', '99,99']]) {
      const k = netKeyOf(id, chart);
      expect(k.length, k).toBeLessThanOrEqual(64);
      expect(parseTag(cellTag(k, '3,-2')), `${id} ${chart}`).toEqual({ planetId: k, cx: 3, cz: -2 });
      keys.push(k);
    }
    expect(new Set(keys).size).toBe(keys.length);
    for (const id of ids.slice(0, 20)) {
      expect(netKeyOf(id, '4,7')).not.toBe(netKeyOf(id, '4,8'));
      expect(netKeyOf(id, '4,7')).not.toBe(netKeyOf(id));
      // (either case is the one place)
      expect(netKeyOf(id.toUpperCase(), '4,7')).toBe(netKeyOf(id.toLowerCase(), '4,7'));
    }

    // The room a flight joins over an Astra world is its address's (./module.js): every body the map lays is one
    // world with one room, in tags the cells read; two ids are one room only where they are one world; and it is
    // never the room of the site's own ground at that id, whose metres are another ground's.
    const rooms = new Map();
    for (const id of laid.map((x) => x.toLowerCase())) {
      const spec = planetSpecOf(id);
      expect(spec, id).not.toBeNull();
      expect(spec.address, id).toBe(worldOf(id).id);
      // (the same id and chart, read again, is the same room)
      expect(netKeyOf(planetSpecOf(id.toUpperCase()).address, '4,7'), id).toBe(netKeyOf(spec.address, '4,7'));
      // (and the address itself, flown, is that room too)
      expect(netKeyOf(planetSpecOf(spec.address).address, '4,7'), id).toBe(netKeyOf(spec.address, '4,7'));
      for (const chart of [null, '4,7']) {
        const k = netKeyOf(spec.address, chart);
        expect(k.length, k).toBeLessThanOrEqual(64);
        expect(parseTag(cellTag(k, '3,-2')), `${id} ${chart}`).toEqual({ planetId: k, cx: 3, cz: -2 });
        expect(k, id).not.toBe(netKeyOf(id, chart));
      }
      expect(netKeyOf(spec.address, '4,7')).not.toBe(netKeyOf(spec.address, '4,8'));
      expect(netKeyOf(spec.address, '4,7')).not.toBe(netKeyOf(spec.address));
      rooms.set(id, netKeyOf(spec.address, '4,7'));
    }
    // (213 bodies laid, 213 worlds, 213 rooms)
    expect(new Set(rooms.values()).size).toBe(laid.length);
  });
});
