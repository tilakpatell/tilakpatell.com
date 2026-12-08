import { describe, expect, it } from 'vitest';
import { bezier, laneDepart, laneLocal, laneRiders } from './lanes';
import { HOME_RADIUS, REACH } from './layout';
import { PLACES } from './deep';
import { MOVERS, STATIONS_ORBIT, systemOf } from './systems';
import { seeded } from '../../lib/seeded';

const HOME = { id: 'home', at: [0, 0, 0], reach: HOME_RADIUS }; // (traffic.js's: the home system, as a place to fly round)
const STATIONS = MOVERS.filter((id) => systemOf(id).kind === 'station');

describe('what a traffic lane rides with', () => {
  it('rides a lane laid by a world that goes round with that world, and one by a place that stands still with nothing', () => {
    const pts = [[1, 2, 3], [4, 5, 6]];
    expect(laneRiders(pts, { id: 'marvel' }, MOVERS)).toEqual(pts.map((at) => ({ id: 'marvel', at, turn: false })));
    // (Games was held still till 2026-12-06, when every world went round a sun: the Maw stands still)
    expect(laneRiders(pts, { id: 'gaming' }, MOVERS)).toEqual(pts.map((at) => ({ id: 'gaming', at, turn: false })));
    expect(laneRiders(pts, { id: 'maw' }, MOVERS)).toEqual([]);
    expect(laneRiders(null, { id: 'marvel' }, MOVERS)).toEqual([]);
  });

  it('never takes a lane round the whole home system for the Home station’s own: a station’s lane is the station’s', () => {
    expect(STATIONS).toHaveLength(STATIONS_ORBIT ? 6 : 0);
    const pts = [[0, 0, 400], [400, 0, 0]];
    expect(laneRiders(pts, HOME, MOVERS)).toEqual([]);
    const home = PLACES.find((p) => p.id === 'home' && p.kind === 'station');
    expect(laneRiders(pts, home, MOVERS)).toEqual(STATIONS_ORBIT ? pts.map((at) => ({ id: 'home', at, turn: false })) : []);
  });

  it('lays a lane round the home system outside it, where no station ever comes, so it need ride nothing', () => {
    const ring = systemOf('home').ring.r;
    const far = Math.max(...['home', 'experience', 'projects', 'resume', 'contact', 'terminal'].map((id) => REACH[id]));
    for (let k = 0; k < 200; k++) {
      for (const make of [laneLocal, laneDepart]) {
        const pts = make(HOME, seeded(k + 1));
        if (!pts) continue;
        for (let i = 0; i <= 32; i++) {
          const p = bezier(pts, i / 32);
          expect(Math.hypot(p[0], p[2]), `${make.name} ${k}`).toBeGreaterThan(ring + far + 40);
        }
      }
    }
  });
});
