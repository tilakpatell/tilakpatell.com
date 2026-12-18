import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KIT_MOUNTS, UNPLACED } from '../../src/components/galaxy/capitalKitMounts.js';
import { HARDPOINTS, KIT_PLACES } from '../../src/lib/capital/destroyerHardpoints.js';
import { layoutFor } from '../../src/lib/capital/batteries.js';
import { CLEAR, LEVEL } from './places.mjs';

// What scripts/capital-gun-places.mjs measured on the hulls' own files (run it again after a place or a hull changes).
const PLACES = JSON.parse(readFileSync(new URL('./places.json', import.meta.url), 'utf8'));
// (a footprint off the hull’s edge is written as null, the JSON of Infinity: it fails)
const fails = (p) => p.rise == null || p.rise > LEVEL || p.blocked > CLEAR;

// The Destroyer's eight heavy houses fail a level footprint: they stand on the owner's drums, so they are held to being
// seated over their mounts instead (the capital ships manager, 7800491937), not to this. The list only shrinks.
const ALLOWED = Object.freeze(['destroyer:port-1', 'destroyer:port-2', 'destroyer:port-3', 'destroyer:port-4', 'destroyer:starboard-1', 'destroyer:starboard-2', 'destroyer:starboard-3', 'destroyer:starboard-4']);

// Each ship's kit guns by number, the fight's key for a gun's health, a bolt's part and the reading's guns: a mount that
// moves keeps its number and its gun (the engagement builder's ask on #3001).
const ORDER = Object.freeze({
  moncal: ['heavy-twin', 'heavy-twin', 'heavy-twin', 'heavy-twin', 'heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'ion-cannon', 'ion-cannon'],
  providence: ['heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'ion-cannon', 'ion-cannon'],
  munificent: ['heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'heavy-twin-sep', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'ion-cannon', 'ion-cannon'],
  acclamator: ['heavy-twin', 'heavy-twin', 'heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence'],
  interdictor: ['heavy-twin', 'heavy-twin', 'heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence', 'point-defence'],
  lightcruiser: ['heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence'],
  hammerhead: ['heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence'],
  nebulon: ['heavy-twin', 'heavy-twin', 'point-defence', 'point-defence', 'point-defence', 'point-defence'],
  corvette: ['heavy-twin', 'point-defence', 'point-defence'],
  gozanti: ['point-defence', 'point-defence'],
});

describe('every capital gun’s place', () => {
  it('was measured where it stands now: the kit’s places and her houses as their tables have them', () => {
    expect(Object.keys(PLACES.kit).sort()).toEqual(Object.keys(KIT_MOUNTS).sort());
    for (const [ship, mounts] of Object.entries(KIT_MOUNTS)) expect(PLACES.kit[ship].map((p) => [p.gun, p.at]), ship).toEqual(mounts.map((m) => [m.gun, m.at]));
    expect(Object.fromEntries(Object.entries(PLACES.destroyer.houses).map(([id, p]) => [id, p.at]))).toEqual(Object.fromEntries(Object.entries(HARDPOINTS).map(([id, at]) => [id, [...at]])));
  });

  it('gives the Destroyer her six kit guns where the rules want them, each level and clear', () => {
    const want = Object.fromEntries(layoutFor(1600, { heavy: 0 }).map((b) => [b.id, b]));
    expect(Object.keys(KIT_PLACES).sort()).toEqual(Object.keys(want).sort());
    for (const [id, place] of Object.entries(KIT_PLACES)) {
      const p = PLACES.destroyer.places[id];
      expect(p.at, id).toEqual([...place.at]);
      expect(p.size, id).toBe(place.size);
      expect(place.gun, id).toBe(want[id].kind === 'ion' ? 'ion-cannon' : 'point-defence');
      expect(p.rise, id).toBeLessThanOrEqual(LEVEL);
      expect(p.blocked, id).toBeLessThanOrEqual(CLEAR);
      // (moved off bad ground, not across the ship: an ion gun within 40 m of its place in the rules, point defence 160)
      expect(Math.hypot(place.at[0] - want[id].at[0], place.at[2] - want[id].at[2]), id).toBeLessThanOrEqual(want[id].kind === 'ion' ? 40 : 160);
    }
  });

  it('stands every kit gun on a level, clear place, but those listed as having none within reach', () => {
    const failing = Object.entries(PLACES.kit).flatMap(([ship, ps]) => ps.filter(fails).map((p) => `${ship}:${p.i}`));
    expect(failing.sort()).toEqual(Object.entries(UNPLACED).flatMap(([ship, is]) => is.map((i) => `${ship}:${i}`)).sort());
  });

  it('stands no two of a ship’s kit guns on the same plating: their round bases do not overlap', () => {
    const overlaps = Object.entries(KIT_MOUNTS).flatMap(([ship, ms]) =>
      ms.flatMap((a, i) => ms.slice(i + 1).flatMap((b, k) => (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) < (a.size + b.size) / 2 ? [`${ship}:${i}-${i + 1 + k}`] : []))));
    expect(overlaps).toEqual([]);
  });

  it('keeps each ship’s kit guns in their numbered order', () => {
    expect(Object.fromEntries(Object.entries(KIT_MOUNTS).map(([ship, ms]) => [ship, ms.map((m) => m.gun)]))).toEqual(ORDER);
  });

  it('lists the Destroyer’s houses that are not level, and no more: they are held to being seated', () => {
    const failing = Object.entries(PLACES.destroyer.houses).filter(([, p]) => fails(p)).map(([id]) => `destroyer:${id}`);
    expect(failing.sort()).toEqual([...ALLOWED].sort());
  });
});

// What scripts/capital-house-seated.mjs measured of each of the Destroyer's houses on its drum (run it again after the
// house, its height or its place changes).
const SEATED = JSON.parse(readFileSync(new URL('./seated.json', import.meta.url), 'utf8'));
// Today every house's tail (16.4 m behind its turning axis; it does not turn about its own middle) runs into the
// superstructure's flank at some of its turns, all but port-3 at rest, and the blocks on each drum's top show past its
// shell at some turn: faults for the capital ships manager's ruling (#3001). The list only shrinks.
const UNSEATED = Object.freeze(['port-1', 'port-2', 'port-3', 'port-4', 'starboard-1', 'starboard-2', 'starboard-3', 'starboard-4']);

describe('the Destroyer’s houses on their drums', () => {
  it('stands each on its drum’s top, neither floating nor sunk, and overhangs its edge by no more than a tenth of its width', () => {
    expect(Object.keys(SEATED).sort()).toEqual(Object.keys(HARDPOINTS).sort());
    for (const [id, s] of Object.entries(SEATED)) {
      expect(Math.abs(s.standOff), id).toBeLessThanOrEqual(0.02);
      expect(s.overhang, id).toBeLessThanOrEqual(0.1);
    }
  });

  it('lists the houses whose drum shows past the shell or that run into the hull as they turn, and no more', () => {
    const unseated = Object.entries(SEATED).filter(([, s]) => s.shows > 0 || s.meets > 0).map(([id]) => id);
    expect(unseated.sort()).toEqual([...UNSEATED].sort());
  });
});
