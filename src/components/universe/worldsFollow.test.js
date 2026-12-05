import { describe, expect, it } from 'vitest';
import { LOCAL, STILL, excuse, followed, leftBehind, placesIn, stale } from './worldsFollow.fixture';
import { MOVERS, ringAt, systemOf } from './systems';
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
import * as lighting from './lighting';

// The map's own tables, the ones a world's place is read from: the scan of every module in the
// folder is worldsFollow.scenario.test.js's, which takes ten seconds and runs when asked.
// (named as the fixture's lists spell a module: its path in the folder, without its ending)
const MODS = { layout, deep, ship, nav, regions, waypoints, wars, 'chart/marks': marks, 'chart/groups': groups, neighbourhoods, lighting };
const { LAID, POSITIONS, REACH } = layout;
const STATIONS = layout.BODIES.filter((id) => systemOf(id).kind === 'station');
// what the lists name that only the scan of every module finds (worldsFollow.scenario.test.js uses them all)
const SCENARIO_ONLY = ['a slot in a formation', 'a direction', 'a sector’s address', 'three numbers of another kind', 'the phone', 'a pose'];

describe('nothing is left pointing at where a world was', () => {
  it('finds a place wherever it is kept: an array, an object, a map', () => {
    const got = placesIn({ a: [1, 2, 3], b: { at: { x: 4, y: 5, z: 6 } }, c: new Map([['k', [7, 8, 9]]]), d: [1, 2], e: 'no' }, 'm');
    expect(got.map((p) => [p.path, p.read()])).toEqual([
      ['m.a', [1, 2, 3]],
      ['m.b.at', [4, 5, 6]],
      ['m.c<k>', [7, 8, 9]],
    ]);
    // and says what holds it, for a rule that asks which row it is
    const row = { id: 'sun', at: [0, 0, 0] };
    expect(placesIn({ ROWS: [row] }, 'm')[0]).toMatchObject({ path: 'm.ROWS.0.at', holder: row, value: row.at });
  });

  it('takes every place the map’s tables hold near a world round with it, or says why it stays', () => {
    const rows = followed(MODS, MOVERS);
    // (each world’s own place is held in half a dozen tables and more: the solids, the goals, the destinations, the marks)
    for (const id of MOVERS) expect(rows.filter((r) => r.id === id && r.how !== 'still' && r.value === POSITIONS[id]).length, id).toBeGreaterThan(5);
    expect(leftBehind(rows)).toEqual([]);
    // a ramp rides, a war's line turns: both are found
    expect(rows.some((r) => r.how === 'rides' && /^waypoints\.NODES\./.test(r.path))).toBe(true);
    expect(rows.some((r) => r.id === 'breakingbad' && r.how === 'turns' && /^wars\./.test(r.path))).toBe(true);
  });

  it('names what stands still and what is no place, each with its why, and never a world’s own row', () => {
    for (const k of [...LOCAL, ...STILL]) {
      expect(k.what, k.what).toMatch(/^[a-z]/);
      expect(k.why, k.what).toMatch(/^[A-Z].*\.$/);
    }
    // no list is by where a place lies: a place anywhere is excused only by its table and its row
    const sunRow = { id: 'sun', at: [0, 0, 0] };
    expect(excuse({ path: 'ship.SOLIDS.21.at', holder: sunRow, value: sunRow.at })?.what).toBe('the home sun');
    for (const id of STATIONS) {
      // a station's own solid, goal, destination, mark, body or place, in the very tables the sun's rows are in
      const own = { id, kind: 'station', pickable: true, at: [...LAID[id]] };
      for (const path of ['ship.SOLIDS.3.at', 'ship.PLANETS.3.at', 'ship.GOALS.home.at', 'deep.PLACES.3.at', 'nav.DESTINATIONS.3.at', 'chart/marks.HAND_MARKS.3.at', 'waypoints.KEEP_OUT.3.at', 'layout.POSITIONS.home', 'regions.REGIONS.0.members.0']) {
        expect(excuse({ path, holder: own, value: own.at }), `${id} ${path}`).toBeNull();
      }
    }
    // a place near the origin in a table no list names is a place like any other
    expect(excuse({ path: 'waypoints.NODES.9.at', holder: { id: 'ramp:home', kind: 'ramp' }, value: [1, 0, 1] })).toBeNull();
    expect(excuse({ path: 'somewhere.NEW.0', holder: null, value: [0.1, 0.2, 0.3] })).toBeNull();
  });

  it('catches a station’s ramp, park, label or copied place left behind, and passes the same things carried', () => {
    // (each station on the ring it would go round, whether the stations are flown or held: ringAt goes round for both)
    const at = ringAt;
    const home = LAID.home;
    const planted = {
      // a ramp laid 1.6 reaches off the Home station and never handed to ride()
      ramp: { id: 'ramp:home', kind: 'ramp', place: 'home', at: [home[0] + 1.6 * REACH.home, home[1], home[2]] },
      // where the autopilot would stop, worked out once
      park: { x: home[0], y: home[1] + 0.3, z: home[2] + REACH.home + 4, heading: 0 },
      // a label's anchor, a copy of the station's place taken when the module loaded
      label: { id: 'home', name: 'Home', at: [...home] },
      // and a bare copy, as a closure would keep
      copied: [...LAID.projects],
    };
    const rows = followed({ ...MODS, planted }, STATIONS, { at });
    expect(leftBehind(rows).filter((r) => r.includes('planted.'))).toEqual(
      STATIONS.flatMap((id) => ['copied', 'label.at', 'park', 'ramp.at'].map((k) => `${id}: planted.${k}`)).sort(),
    );
    // the same four held as they should be: the live array, and what rides with it
    const live = { label: { id: 'home', at: POSITIONS.home }, copied: POSITIONS.projects };
    const carried = followed({ live }, STATIONS, { at });
    expect(carried.length).toBe(2 * STATIONS.length);
    expect(leftBehind(carried)).toEqual([]);
    // and with the stations stepped, every other table still answers for itself
    expect(leftBehind(rows).filter((r) => !r.includes('planted.'))).toEqual([]);
    expect(stale(rows)).toEqual(SCENARIO_ONLY);
  });
});
