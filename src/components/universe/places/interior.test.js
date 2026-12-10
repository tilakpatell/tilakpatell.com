import { describe, expect, it } from 'vitest';
import { buildLayout, validateStation } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { GRID, KINDS, SIZES, TYPE_ROOM, interiorOf, sizeOfStation } from './interior';

const FAMILIES = ['own', 'rm', 'sw'];
const TYPES = Object.keys(TYPE_ROOM);
const onGrid = (v) => Math.abs(v / GRID - Math.round(v / GRID)) < 1e-9;
const every = function* (seeds = 1) {
  for (const family of FAMILIES) for (const type of TYPES) for (const size of SIZES) for (let seed = 0; seed < seeds; seed++) yield { seed: seed * 7919 + 13, type, family, size };
};

describe('a station’s inside', () => {
  it('is one the rooms library accepts, for every family, type and size, over many seeds', () => {
    for (const ask of every(40)) expect(validateStation(interiorOf(ask)), JSON.stringify(ask)).toEqual([]);
  });

  it('always has the bay, your ship’s pad in it, and both starts there', () => {
    for (const ask of every(3)) {
      const s = interiorOf(ask);
      expect(s.rooms.filter((r) => r.kind === 'bay')).toHaveLength(1);
      expect(s.spots.pad.room).toBe('bay');
      expect(s.starts.rebel).toEqual(s.starts.imperial);
      expect(s.starts.rebel.room).toBe('bay');
    }
  });

  it('is the same graph from the same seed, and another from another', () => {
    const ask = { seed: 99, type: 'mining', family: 'own', size: 'big' };
    expect(interiorOf(ask)).toEqual(interiorOf({ ...ask }));
    const shapes = new Set(Array.from({ length: 12 }, (_, seed) => JSON.stringify(interiorOf({ ...ask, seed }).rooms.map((r) => [r.kind, r.x, r.z, r.w, r.d]))));
    expect(shapes.size).toBeGreaterThan(6);
  });

  it('stands every room on the 4 m grid, walls and all', () => {
    for (const ask of every(5))
      for (const r of interiorOf(ask).rooms) {
        for (const v of [r.x - r.w / 2, r.x + r.w / 2, r.z - r.d / 2, r.z + r.d / 2]) expect(onGrid(v), `${r.id} ${JSON.stringify(ask)}`).toBe(true);
      }
  });

  it('has the rooms its size gives it: a small one a bar corner and a workshop, a big one every room', () => {
    const kinds = (ask) => interiorOf(ask).rooms.map((r) => r.kind).sort();
    expect(kinds({ seed: 1, type: 'farming', family: 'own', size: 'small' })).toEqual(['bar', 'bay', 'concourse', 'lobby', 'workshop']);
    expect(kinds({ seed: 1, type: 'farming', family: 'own', size: 'middle' })).toEqual(['bar', 'bay', 'concourse', 'exchange', 'greenhouse', 'lobby', 'workshop']);
    expect(kinds({ seed: 1, type: 'farming', family: 'own', size: 'big' })).toEqual(['bar', 'bay', 'concourse', 'exchange', 'greenhouse', 'lobby', 'observation', 'workshop']);
  });

  it('gives each type its own room from the middle size up', () => {
    for (const type of TYPES) {
      const s = interiorOf({ seed: 5, type, family: 'own', size: 'middle' });
      expect(s.rooms.some((r) => r.kind === TYPE_ROOM[type]), type).toBe(true);
    }
  });

  it('uses only its own kinds, and hands them to the validator', () => {
    for (const ask of every(2)) {
      const s = interiorOf(ask);
      expect(s.kinds).toBe(KINDS);
      for (const r of s.rooms) expect(KINDS).toContain(r.kind);
    }
  });

  it('can be walked from your ship’s pad to every room', () => {
    for (const ask of every(2)) {
      const s = interiorOf(ask);
      const nav = createNav(buildLayout(s));
      for (const r of s.rooms) {
        if (r.id === 'bay') continue;
        expect(route(nav, s.spots.pad, s.spots[r.id]), `${r.id} ${JSON.stringify(ask)}`).not.toBeNull();
      }
    }
  });

  it('opens the bay to space at +z, with nothing past it there', () => {
    for (const ask of every(3)) {
      const s = interiorOf(ask);
      const bay = s.rooms.find((r) => r.id === 'bay');
      for (const r of s.rooms) if (r !== bay) expect(r.z + r.d / 2, r.id).toBeLessThanOrEqual(bay.z - bay.d / 2 + 1e-9);
    }
  });

  it('falls back to a middle frontier station of the universe’s own when asked nothing it knows', () => {
    const s = interiorOf({ seed: 3, type: 'nonsense', family: 'nobody', size: 'huge' });
    expect(s.size).toBe('middle');
    expect(s.rooms.some((r) => r.kind === 'market')).toBe(true);
    expect(validateStation(s)).toEqual([]);
  });
});

describe('a station’s skeleton', () => {
  it('grows with its size on the map', () => {
    expect([10, 24, 25, 36, 37, 80].map(sizeOfStation)).toEqual(['small', 'small', 'middle', 'middle', 'big', 'big']);
    expect(sizeOfStation(undefined)).toBe('small');
  });
});
