import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KIT_MOUNTS } from '../../src/components/galaxy/capitalKitMounts.js';
import { HARDPOINTS, KIT_PLACES } from '../../src/lib/capital/destroyerHardpoints.js';
import { layoutFor } from '../../src/lib/capital/batteries.js';
import { CLEAR, LEVEL } from './places.mjs';

// What scripts/capital-gun-places.mjs measured on the hulls' own files (run it again after a place or a hull changes).
const PLACES = JSON.parse(readFileSync(new URL('./places.json', import.meta.url), 'utf8'));
// (a footprint off the hull’s edge is written as null, the JSON of Infinity: it fails)
const fails = (p) => p.rise == null || p.rise > LEVEL || p.blocked > CLEAR;

// The places that fail today, a level footprint or a clear arc: the gun kit's on its ten ships, as its ray first put
// them (never looked at until 17 December), and the Destroyer's eight heavy houses, whose drums are not level under
// them (the drum's edge drops 0.17 of a house's width under its rim; on four the cap rises 0.46 into its base). A
// place mended comes off; the list only shrinks.
const ALLOWED = Object.freeze([
  'kit:moncal:0', 'kit:moncal:1', 'kit:moncal:2', 'kit:moncal:3', 'kit:moncal:4', 'kit:moncal:5', 'kit:moncal:6', 'kit:moncal:7', 'kit:moncal:8', 'kit:moncal:9', 'kit:moncal:12', 'kit:moncal:13', 'kit:moncal:14', 'kit:providence:0', 'kit:providence:1', 'kit:providence:2', 'kit:providence:3', 'kit:providence:4', 'kit:providence:5', 'kit:providence:6', 'kit:providence:7', 'kit:providence:8', 'kit:providence:9', 'kit:providence:10', 'kit:providence:11', 'kit:providence:12', 'kit:providence:13', 'kit:providence:15', 'kit:munificent:0', 'kit:munificent:1', 'kit:munificent:2', 'kit:munificent:3', 'kit:munificent:4', 'kit:munificent:5', 'kit:munificent:6', 'kit:munificent:8', 'kit:munificent:9', 'kit:munificent:11', 'kit:acclamator:0', 'kit:acclamator:1', 'kit:acclamator:2', 'kit:acclamator:3', 'kit:acclamator:9', 'kit:interdictor:0', 'kit:interdictor:1', 'kit:interdictor:2', 'kit:interdictor:3', 'kit:interdictor:4', 'kit:interdictor:5', 'kit:interdictor:6', 'kit:interdictor:7', 'kit:interdictor:8', 'kit:interdictor:9', 'kit:lightcruiser:0', 'kit:lightcruiser:1', 'kit:lightcruiser:3', 'kit:lightcruiser:4', 'kit:lightcruiser:5', 'kit:hammerhead:0', 'kit:hammerhead:1', 'kit:hammerhead:3', 'kit:hammerhead:4', 'kit:nebulon:0', 'kit:nebulon:1', 'kit:nebulon:2', 'kit:nebulon:3', 'kit:nebulon:4', 'kit:nebulon:5', 'kit:corvette:0', 'kit:corvette:1', 'kit:gozanti:0', 'kit:gozanti:1', 'destroyer:port-1', 'destroyer:starboard-1', 'destroyer:port-2', 'destroyer:starboard-2', 'destroyer:port-3', 'destroyer:starboard-3', 'destroyer:port-4', 'destroyer:starboard-4',
]);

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

  it('fails a place that is not level or not clear, beyond today’s list, and a listed place that now passes', () => {
    const failing = [
      ...Object.entries(PLACES.kit).flatMap(([ship, ps]) => ps.filter(fails).map((p) => `kit:${ship}:${p.i}`)),
      ...Object.entries(PLACES.destroyer.houses).filter(([, p]) => fails(p)).map(([id]) => `destroyer:${id}`),
    ];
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
