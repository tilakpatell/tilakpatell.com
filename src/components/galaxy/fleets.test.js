import { describe, expect, it } from 'vitest';
import FLEET_TRIS from '../../data/fleetTris.json';
import { FLEET_BUDGET, checkRow, fleetCost, standAt } from '../../lib/capital/deploy';
import { boxesOf, gapOf } from '../../lib/capital/line';
import { FLEETS, SIDE_OF, fleetsAt, readFor, sideOfRow } from './fleets';
import { SIDES, WARS } from './sides';
import { systemById } from './systems';

const WORLD = { at: [0, 0, 0], radius: 6_000_000, air: 100_000 };

describe('the galaxy’s fleets at their systems', () => {
  it('every row is good: its system exists, every kind on the ruler with a model that loads', () => {
    for (const row of FLEETS) expect(checkRow(row, { hasSystem: (id) => Boolean(systemById(id)) }), `${row.war} ${row.system}`).toEqual([]);
  });

  it('every fleet is a side of its war, read from sides.js', () => {
    for (const row of FLEETS) {
      expect(WARS[row.war], row.war).toBeTruthy();
      const side = sideOfRow(row);
      expect(SIDES[side], `${row.war} ${row.fleet}`).toBeTruthy();
      expect([WARS[row.war].liberator, WARS[row.war].raider]).toContain(side);
    }
    for (const [war, table] of Object.entries(SIDE_OF)) for (const side of Object.values(table)) expect([WARS[war].liberator, WARS[war].raider]).toContain(side);
  });

  it('a garrison to one crew is a foe to the other side, and nothing to the Hutts', () => {
    const coruscant = fleetsAt('coruscant', 'gcw')[0];
    expect(readFor(coruscant, 'empire')).toBe('own');
    expect(readFor(coruscant, 'rebel')).toBe('foe');
    expect(readFor(coruscant, 'hutt')).toBe('neutral');
    expect(readFor(fleetsAt('geonosis', 'clone')[0], 'republic')).toBe('foe');
  });

  it('every group lays with no two hulls meeting', () => {
    for (const row of FLEETS) {
      const laid = standAt(row, WORLD);
      const boxes = boxesOf(laid);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const apart = [0, 1].some((k) => Math.abs(a.mid[k] - b.mid[k]) - a.half[k] - b.half[k] >= gapOf(laid[i].metres, laid[j].metres) - 1e-6) || Math.abs(a.mid[2] - b.mid[2]) - a.half[2] - b.half[2] >= -1e-6;
          expect(apart, `${row.system}: ${laid[i].id} ${laid[j].id}`).toBe(true);
        }
    }
  });

  it('every row fits each level’s budget seen from where a pilot comes in, every ship drawn', () => {
    for (const row of FLEETS) {
      const laid = standAt(row, WORLD);
      const guide = laid.find((s) => s.guide);
      // (the eye a range out from the guide, on the way she faces: a pilot arriving at the group)
      const eye = guide.station.map((v, k) => v + guide.frame.toward[k] * 6000);
      for (const level of Object.keys(FLEET_BUDGET)) {
        const cost = fleetCost(laid, eye, level, FLEET_TRIS);
        expect(cost.triangles, `${row.system} at ${level}`).toBeLessThanOrEqual(FLEET_BUDGET[level].triangles);
        expect(cost.draws, `${row.system} at ${level}`).toBeLessThanOrEqual(FLEET_BUDGET[level].draws);
        expect(cost.draws, `${row.system} at ${level}: every ship drawn`).toBeGreaterThanOrEqual(laid.length);
      }
    }
  });
});
