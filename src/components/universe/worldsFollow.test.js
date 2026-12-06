import { describe, expect, it } from 'vitest';
import { followed, nearOf, placesIn } from './worldsFollow.fixture';
import { MOVERS, STATIONS_ORBIT, systemOf } from './systems';
import { LAID, POSITIONS, REACH, SECTOR_OF } from './layout';
import { SPREAD } from './scale';
import { ride, unride } from './worldsNow';
import * as layout from './layout';
import * as deep from './deep';
import * as ship from './ship';
import * as nav from './nav';
import * as regions from './regions';
import * as waypoints from './waypoints';
import * as wars from './wars';
import * as marks from './chart/marks';
import * as groups from './chart/groups';
import * as neighbourhoods from './neighbourhoods';

// The map's own tables, the ones a world's place is read from: the scan of every module in the
// folder is worldsFollow.scenario.test.js's, which takes ten seconds and runs when asked.
const MODS = { layout, deep, ship, nav, regions, waypoints, wars, marks, groups, neighbourhoods };
// What stands still by design, by its path: where a world was laid; and a neighbourhood's own, which
// lie at its middle, where the world it was named for was laid before it went round its star (Games,
// the Curve's world, the gate: 2026-12-06): the middle itself, its region's beacon, the beacon's
// waypoint, and the chart's name for it and its group. A neighbourhood keeps its place in its sectors;
// its world goes round inside it. (The generator's keep-outs are made from laid places and rings, never
// from where a world is now: expanse/gen/keepOuts.test.js.)
const STILL = [/^layout\.LAID\./, /^neighbourhoods\.NEIGHBOURHOODS\.\d+\.centre$/, /^regions\.REGIONS\.\d+\.hub$/, /^groups\.GROUPS\.\d+\.at$/];
// (and, by what they are rather than their path, a beacon's waypoint and a region's name on the chart)
const nth = (path, re) => Number(re.exec(path)?.[1] ?? -1);
const stillByKind = (path) => waypoints.NODES[nth(path, /^waypoints\.NODES\.(\d+)\.at$/)]?.kind === 'beacon' || marks.HAND_MARKS[nth(path, /^marks\.HAND_MARKS\.(\d+)\.at$/)]?.kind === 'region';

describe('nothing is left pointing at where a world was', () => {
  it('finds a place wherever it is kept: an array, an object, a map', () => {
    const got = placesIn({ a: [1, 2, 3], b: { at: { x: 4, y: 5, z: 6 } }, c: new Map([['k', [7, 8, 9]]]), d: [1, 2], e: 'no' }, 'm');
    expect(got.map((p) => [p.path, p.read()])).toEqual([
      ['m.a', [1, 2, 3]],
      ['m.b.at', [4, 5, 6]],
      ['m.c<k>', [7, 8, 9]],
    ]);
  });

  it('takes every place the map’s tables hold near a world round with it, or says why it stays', () => {
    const rows = followed(MODS, MOVERS);
    // (each world’s own place is held in half a dozen tables and more: the solids, the goals, the destinations, the marks)
    for (const id of MOVERS) expect(rows.filter((r) => r.id === id && r.how === 'rides').length, id).toBeGreaterThan(5);
    const still = rows.filter((r) => r.how === 'still' && !STILL.some((re) => re.test(r.path)) && !stillByKind(r.path));
    expect(still.map((r) => `${r.id}: ${r.path}`)).toEqual([]);
    // a ramp rides, a war's line turns: both are found
    expect(rows.some((r) => r.how === 'rides' && /^waypoints\.NODES\./.test(r.path))).toBe(true);
    expect(rows.some((r) => r.id === 'breakingbad' && r.how === 'turns' && /^wars\./.test(r.path))).toBe(true);
    // the stations go round too, each with its own (its solid, its goal, its destination, its mark, its ramp)
    expect(MOVERS.filter((id) => systemOf(id).kind === 'station')).toHaveLength(STATIONS_ORBIT ? 6 : 0);
  });

  it('looks round a station as far as its own things go, and no further: past four reaches is the home system’s', () => {
    // (inside four reaches: its ramp, 1.6 off, its park, reach + 4, its label; what lies further, out to the
    // next station 140 away, is the sun's, the home sector's, the chart's and the ships' own hull offsets, none
    // of a station's: measured 2026-12-05 by widening the look to seven reaches)
    for (const id of MOVERS) {
      // (the Curve's pocket is laid a spread smaller than the main map: layout.js)
      if (systemOf(id).kind !== 'station') expect(nearOf(id), id).toBe(SECTOR_OF[id] === 'rickmorty' ? 3000 / SPREAD : 3000);
      else {
        expect(nearOf(id), id).toBe(4 * REACH[id]);
        expect(nearOf(id), id).toBeGreaterThan(REACH[id] + 4);
        expect(nearOf(id), id).toBeLessThan(Math.hypot(LAID[id][0], LAID[id][2])); // (short of the sun's middle, and of the next station)
      }
    }
  });

  it('catches a station’s ramp, park, label or copied place left behind, and lets one that rides go', () => {
    const id = 'projects';
    const at = LAID[id];
    const r = REACH[id];
    const planted = {
      copy: [...POSITIONS[id]], // (a copy of its place, taken once)
      ramp: [at[0] + 1.6 * r, at[1], at[2]],
      park: { x: at[0], y: at[1] + 0.3, z: at[2] + r + 4 },
      label: { at: [at[0], at[1] + 1.2 * r, at[2]] },
      ridden: [at[0] - 1.6 * r, at[1], at[2]],
    };
    ride(id, planted.ridden);
    const rows = followed({ planted }, [id]);
    unride(planted.ridden);
    const how = Object.fromEntries(rows.map((row) => [row.path, row.how]));
    expect(how).toEqual({ 'planted.copy': 'still', 'planted.ramp': 'still', 'planted.park': 'still', 'planted.label.at': 'still', 'planted.ridden': 'rides' });
  });
});
