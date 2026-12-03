import { describe, expect, it } from 'vitest';
import { BUDGET, POSES, budgetFor, overBudget, rowOf, tableOf } from './hogwarts-poses.mjs';

describe('the poses Hogwarts is measured at', () => {
  it('are the design’s six and the arrival’s station, each named once', () => {
    const ids = POSES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['station', 'boats', 'lawn', 'greatHall', 'staircase', 'pitch', 'hogsmeade']) expect(ids).toContain(id);
    for (const p of POSES) {
      expect(typeof p.go).toBe('function');
      expect(['outside', 'room']).toContain(p.where);
      expect(['first', 'sorted']).toContain(p.visit);
    }
  });
  it('hold the design’s table', () => {
    expect(budgetFor('outside', 'high')).toEqual({ draws: 400, tris: 1400000 });
    expect(budgetFor('outside', 'low')).toEqual({ draws: 220, tris: 450000 });
    expect(budgetFor('room', 'high')).toEqual({ draws: 300, tris: 800000 });
    expect(budgetFor('outside', 'ultra')).toEqual(BUDGET.outside.high);
  });
  it('say what is over and nothing when nothing is', () => {
    const pose = POSES.find((p) => p.id === 'lawn');
    const under = rowOf({ tier: 'high', pose, row: { draws: 120, ktris: 900 } });
    expect(overBudget(under)).toEqual([]);
    const over = rowOf({ tier: 'low', pose, row: { draws: 300, ktris: 500 } });
    expect(overBudget(over)).toEqual(['300 draws, over 220', '500k triangles, over 450k']);
    // (a pose nobody could measure is not a pass and not a failure of the budget)
    expect(overBudget(rowOf({ tier: 'high', pose }))).toEqual([]);
  });
  it('write a row a run, a dash for what was not measured', () => {
    const pose = POSES.find((p) => p.id === 'greatHall');
    const t = tableOf([rowOf({ tier: 'high', pose, row: { draws: 101, ktris: 324, p50: 41.26 }, held: { textures: 60 } })]);
    const rows = t.split('\n');
    expect(rows).toHaveLength(3);
    expect(rows[2]).toContain('| high | the Great Hall | 101 | 324 |');
    expect(rows[2]).toContain('41.3');
    expect(rows[2]).toContain('–');
  });
});
