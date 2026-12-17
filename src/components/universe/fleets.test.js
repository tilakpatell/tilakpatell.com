import { describe, expect, it } from 'vitest';
import FLEET_TRIS from '../../data/fleetTris.json';
import { FLEET_BUDGET, checkRow, fleetCost, standAt } from '../../lib/capital/deploy';
import { FLEETS, fleetsAt } from './fleets';
import { byId } from './universes';

describe('the universe map’s own fleets', () => {
  it('every row is good: its place on the map exists, every kind on the ruler with a model that loads', () => {
    for (const row of FLEETS) expect(checkRow(row, { hasSystem: (id) => Boolean(byId(id)) }), row.system).toEqual([]);
  });

  it('a fandom’s ship built in code cannot stand: refused, nothing put in its place', () => {
    for (const kind of ['federation', 'fedcruiser', 'fedbattleship']) expect(checkRow({ system: 'starwars', fleet: 'federation', stance: 'garrison', ships: [{ kind, count: 1 }] }).length, kind).toBeGreaterThan(0);
  });

  it('every row fits each level’s budget, every ship drawn', () => {
    for (const row of FLEETS) {
      const laid = standAt(row, { at: [0, 0, 0], radius: 1_000_000 });
      const guide = laid.find((s) => s.guide);
      const eye = guide.station.map((v, k) => v + guide.frame.toward[k] * 6000);
      for (const level of Object.keys(FLEET_BUDGET)) {
        const cost = fleetCost(laid, eye, level, FLEET_TRIS);
        expect(cost.triangles, level).toBeLessThanOrEqual(FLEET_BUDGET[level].triangles);
        expect(cost.draws, level).toBeGreaterThanOrEqual(laid.length);
      }
    }
    expect(fleetsAt('starwars').length).toBe(1);
  });
});
