import { describe, expect, it } from 'vitest';
import { followed, placesIn } from './worldsFollow';
import { MOVERS } from './systems';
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
import * as keepOuts from '../expanse/gen/keepOuts';

// The map's own tables, the ones a world's place is read from: the scan of every module in the
// folder is worldsFollow.scenario.test.js's, which takes ten seconds and runs when asked.
const MODS = { layout, deep, ship, nav, regions, waypoints, wars, marks, groups, neighbourhoods, keepOuts };
// What stands still by design, by its path: where a world was laid, and the generator's rows
// (made from laid places and rings, never from where a world is now).
export const STILL = [/^layout\.LAID\./, /^keepOuts\.KEEP_OUTS\./];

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
    const still = rows.filter((r) => r.how === 'still' && !STILL.some((re) => re.test(r.path)));
    expect(still.map((r) => `${r.id}: ${r.path}`)).toEqual([]);
    // a ramp rides, a war's line turns: both are found
    expect(rows.some((r) => r.how === 'rides' && /^waypoints\.NODES\./.test(r.path))).toBe(true);
    expect(rows.some((r) => r.id === 'breakingbad' && r.how === 'turns' && /^wars\./.test(r.path))).toBe(true);
  });
});
