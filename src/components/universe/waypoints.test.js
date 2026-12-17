import { afterEach, describe, expect, it } from 'vitest';
import { HOME_BEACONS, NODES, nodeById, rampOf } from './waypoints';
import TAKEN from './__fixtures__/nodes.json';

// (rows retaken, each noted: the Veil's and the Cradle's own ramps, 2026-12-16, which go with the clouds to open space
// at their true sizes, deep.js's `open`: the Veil's from [-272940.161739, -250, 120311.195162], the Cradle's from
// [-57055.66969, 175, 295172.743349]. Every beacon keeps its id, name and point: regions.js's OPEN_WAS)
const RETAKEN = { 'ramp:veil': [-388955.600831, -250, 75404.512517], 'ramp:cradle': [-114043.895349, 175, 290086.393847] };
const FIXTURE = TAKEN.map((n) => (RETAKEN[n.id] ? { ...n, at: RETAKEN[n.id] } : n));
import { LAID, POSITIONS, REACH } from './layout';
import { ringAt } from './systems';
import { setWorldsTime, worldsLaid } from './worldsNow';

afterEach(() => worldsLaid());

// The places the far fights are at: the lane
// nodes as they were (__fixtures__/nodes.json, taken from hyperlanes.js
// before the lanes went; their places moved out with the spread to six on
// 2026-10-09, scale.js's SPREAD, and again with the worlds when they moved
// out to their neighbourhoods on 2026-11-18, neighbourhoods.js, the regions
// with them, and with the five worlds laid at their own distances from
// their stars on 2026-12-05, systems.js; three ramps added that day for
// the suns Vesper, Chorus and Schism, every older node as it was; and with
// what moved so every world goes round a sun on 2026-12-06, Hero Reach,
// Glacia, the Veil, Chorus and the Rift's beacon, the ramps that face a
// moved beacon turned with it, and a ramp added for Lodestar, the gate's
// sun; and with the Maw made supermassive on 2026-12-08, its beacon and
// its ramp moved out past its wider disk, maw.js; and with the worlds grown
// half again later that day, scale.js's WORLD_SCALE, Glacia and the Twins
// with them, every world's ramp out with its reach, and the beacons of the
// regions they pull, a hub being its members' middle weighted by their
// reach: the Twins', Ember's, the Maw's, Halcyon's, the Cradle's and the
// Veil's, the Veil's 920); and with the home system grown about its
// bigger sun on 2026-12-09, scale.js's SUN_SCALE, the four home beacons out
// past its wider edge, 572 to 727, and the express ramps that face them
// (the gate's, the Curve's portal's, the Maw's) turned with them, ids and
// all, since online the far fights are shared by these ids; and with the
// stations' ring moved out of the sun's glow on 2026-12-12, layout.js's
// RING_OUT, the home system's edge with it, the four home beacons out again,
// 727 to 918, and those three ramps turned with them, ids and all; and the Marvel ramp's name with its world on 2026-12-13, the Citadel at the End of Time for Avengers HQ (lane M4), its id kept.
// 2026-12-14: six additional star ramps and new positions for the worlds
// with separate suns. Every existing beacon and ramp retains its id.
// 2026-12-17: the home stations grown to their true size and their ring to
// 1,600, the home system's edge with it: the four home beacons out again,
// 918 to 3,253, and the three ramps that face them turned with them, ids and all.
describe('the waypoints', () => {
  it('are the lane nodes as they were', () => {
    expect(NODES.map((n) => n.id)).toEqual(FIXTURE.map((n) => n.id));
    NODES.forEach((n, i) => {
      const f = FIXTURE[i];
      expect({ kind: n.kind, region: n.region, name: n.name, place: n.place ?? null }, n.id).toEqual({ kind: f.kind, region: f.region, name: f.name, place: f.place });
      n.at.forEach((v, k) => expect(v, `${n.id}[${k}]`).toBeCloseTo(f.at[k], 5));
    });
  });

  it('keeps every beacon of main on 2026-12-17 its id, name and point, the full list (they are shared online)', () => {
    const beacons = TAKEN.filter((n) => n.kind === 'beacon');
    expect(beacons.length).toBeGreaterThan(10);
    expect(NODES.filter((n) => n.kind === 'beacon').map((n) => n.id)).toEqual(beacons.map((n) => n.id));
    for (const b of beacons) {
      const n = nodeById(b.id);
      expect({ region: n.region, name: n.name }, b.id).toEqual({ region: b.region, name: b.name });
      n.at.forEach((v, k) => expect(v, `${b.id}[${k}]`).toBeCloseTo(b.at[k], 5));
    }
  });

  it('finds a node by id, and a place by its ramp', () => {
    expect(nodeById('beacon:home').at).toEqual(HOME_BEACONS[0].at);
    expect(nodeById('nope')).toBe(null);
    for (const n of NODES.filter((x) => x.kind === 'ramp')) {
      expect(n.place, n.id).toBeTruthy();
      expect(rampOf(n.place)).toBe(n);
    }
  });

  it('takes a ramp round with its world, id and name as they were, the same offset from it at any time', () => {
    const ramp = rampOf('marvel');
    const beacon = nodeById(`beacon:${ramp.region}`);
    const off = ramp.at.map((v, k) => v - LAID.marvel[k]);
    const still = [...beacon.at];
    const other = [...rampOf('invincible').at];
    const T = 1_800_000_123;
    // (the ring every world with a star would go round, flown or not: the law handed in)
    setWorldsTime(T, { at: ringAt, ids: ['marvel'] });
    expect(Math.hypot(POSITIONS.marvel[0] - LAID.marvel[0], POSITIONS.marvel[2] - LAID.marvel[2])).toBeGreaterThan(100);
    expect(ramp.id).toBe('ramp:marvel');
    ramp.at.forEach((v, k) => expect(v - POSITIONS.marvel[k]).toBeCloseTo(off[k], 6));
    // still RAMP_OUT of its reach out, as it was laid
    expect(Math.hypot(...ramp.at.map((v, k) => v - POSITIONS.marvel[k]))).toBeGreaterThan(REACH.marvel * 1.5);
    // a beacon and a world not stepped stay put
    expect(beacon.at).toEqual(still);
    expect(rampOf('invincible').at).toEqual(other);
    worldsLaid();
    ramp.at.forEach((v, k) => expect(v).toBeCloseTo(LAID.marvel[k] + off[k], 9));
  });
});
