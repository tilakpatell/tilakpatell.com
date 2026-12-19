import { describe, expect, it } from 'vitest';
import FLEET_TRIS from '../../data/fleetTris.json';
import { CUT_AT, FLEET_BUDGET, STANCES, checkRow, cutFor, fleetCost, shipsOf, standAt } from './deploy';
import { boxesOf, gapOf } from './line';

const world = { at: [0, 0, 0], radius: 6_000_000, air: 100_000 };
const row = (o = {}) => ({ system: 'hoth', fleet: 'empire', ships: [{ kind: 'destroyer', count: 2 }, { kind: 'interdictor', count: 1 }], stance: 'garrison', ...o });

describe('a deployment row, its one shape and its checker', () => {
  it('a good row passes', () => {
    expect(checkRow(row())).toEqual([]);
  });

  it('a kind built in code is refused, and one with no model', () => {
    expect(checkRow(row({ ships: [{ kind: 'federation', count: 1 }] })).join()).toMatch(/built in code/);
    expect(checkRow(row(), { costs: { ...FLEET_TRIS, interdictor: null } }).join()).toMatch(/“interdictor” has no model/);
    for (const k of Object.keys(FLEET_TRIS).filter((x) => FLEET_TRIS[x] === null)) expect(checkRow(row({ ships: [{ kind: k, count: 1 }] })).length, k).toBeGreaterThan(0);
    expect(checkRow(row({ ships: [{ kind: 'nonsense', count: 1 }] })).join()).toMatch(/no row on the ruler/);
  });

  it('a system that does not exist, an unknown stance, a count that is not whole: refused', () => {
    expect(checkRow(row({ system: 'nowhere' }), { hasSystem: (id) => id === 'hoth' }).join()).toMatch(/no system/);
    expect(checkRow(row({ stance: 'sulk' })).join()).toMatch(/no stance/);
    expect(checkRow(row({ ships: [{ kind: 'destroyer', count: 1.5 }] })).join()).toMatch(/whole count/);
    expect(STANCES).toEqual(['garrison', 'patrol', 'blockade']);
  });
});

describe('a group laid at its system', () => {
  it('every ship of the row, each kind its count', () => {
    expect(shipsOf(row()).map((s) => s.kind)).toEqual(['destroyer', 'destroyer', 'interdictor']);
    expect(standAt(row(), world).length).toBe(3);
  });

  it('the same for every pilot: seeded by the system, never a clock', () => {
    expect(standAt(row(), world)).toEqual(standAt(row(), world));
    expect(standAt(row({ system: 'endor' }), world)[0].station).not.toEqual(standAt(row(), world)[0].station);
  });

  it('its guide stands one of her lengths above the top of the air by default, or at the row’s stand-off', () => {
    const guide = standAt(row(), world).find((s) => s.guide);
    expect(Math.hypot(...guide.station)).toBeCloseTo(world.radius + world.air + 1600, 3);
    const far = standAt(row({ standOff: 50_000 }), world).find((s) => s.guide);
    expect(Math.hypot(...far.station)).toBeCloseTo(world.radius + world.air + 50_000, 3);
  });

  it('a garrison faces out from the world; a blockade the way ships come in', () => {
    const g = standAt(row(), world).find((s) => s.guide);
    const out = g.station.map((v) => v / Math.hypot(...g.station));
    expect(g.frame.toward[0] * out[0] + g.frame.toward[2] * out[2]).toBeCloseTo(1, 9);
    const b = standAt(row({ stance: 'blockade' }), { ...world, way: [0, 0, 1] }).find((s) => s.guide);
    expect(b.frame.toward).toEqual([0, 0, 1]);
  });

  it('no two hulls of a laid group meet', () => {
    const laid = standAt(row({ ships: [{ kind: 'destroyer', count: 3 }, { kind: 'lightcruiser', count: 2 }, { kind: 'interdictor', count: 1 }] }), world);
    const boxes = boxesOf(laid);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const apart = [0, 1].some((k) => Math.abs(a.mid[k] - b.mid[k]) - a.half[k] - b.half[k] >= gapOf(laid[i].metres, laid[j].metres) - 1e-6) || Math.abs(a.mid[2] - b.mid[2]) - a.half[2] - b.half[2] >= -1e-6;
        expect(apart, `${laid[i].id} ${laid[j].id}`).toBe(true);
      }
  });
});

describe('what a fleet in view costs a level', () => {
  it('a near hull draws its level’s cut, a far one its far cut: every ship drawn, none left out', () => {
    expect(cutFor(1600, 1600 / CUT_AT.ultra, 'ultra')).toBe('near');
    expect(cutFor(1600, 100_000, 'ultra')).toBe('far');
    const laid = standAt(row(), world);
    const far = fleetCost(laid, [1e9, 0, 0], 'ultra');
    expect(far.draws).toBe(laid.length); // (each far cut one draw: every ship counted)
  });

  it('the budget falls level by level', () => {
    const levels = ['ultra', 'high', 'mid', 'low'];
    for (let i = 1; i < levels.length; i++) {
      expect(FLEET_BUDGET[levels[i]].triangles).toBeLessThan(FLEET_BUDGET[levels[i - 1]].triangles);
      expect(FLEET_BUDGET[levels[i]].draws).toBeLessThan(FLEET_BUDGET[levels[i - 1]].draws);
    }
  });

  it('a cut kept off the checkout is named, not guessed', () => {
    const costs = { destroyer: { ultra: { url: 'x', absent: true }, far: { url: 'y', triangles: 9000, draws: 1 } } };
    const laid = [{ kind: 'destroyer', metres: 1600, station: [0, 0, 0] }];
    expect(fleetCost(laid, [0, 0, 100], 'ultra', costs)).toEqual({ triangles: 9000, draws: 1, unmeasured: ['destroyer'] });
  });
});
