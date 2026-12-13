import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { JUDGES, STATION_KINDS, createStation, judgeFood, stationOf } from './index';
import { madeRight } from './fixtures/cook';

const COOKED = Object.keys(DISHES).filter((id) => JUDGES[DISHES[id].station]);

describe('the kitchen’s stations', () => {
  it('lists the six kinds and where each dish is cooked', () => {
    expect(STATION_KINDS).toEqual(['tawa', 'steamer', 'fryer', 'stove', 'plating', 'coffee']);
    expect(stationOf('idli')).toBe('steamer');
    expect(stationOf(DISHES.biryani)).toBe('stove');
    expect(stationOf('nothing')).toBeNull();
    expect(() => createStation('oven')).toThrow();
  });

  it('makes every station empty, with its tools out for the day’s dishes', () => {
    const open = Object.keys(DISHES);
    for (const kind of STATION_KINDS) {
      const st = createStation(kind, { open, seed: 3 });
      expect(st.kind).toBe(kind);
      expect(st.phase).toBe('empty');
      expect(st.tools().length, kind).toBeGreaterThan(0);
      for (const t of st.tools()) {
        expect(typeof t.id).toBe('string');
        expect(['pour', 'drop', 'circle', 'take', 'click']).toContain(t.how);
      }
    }
  });

  it.each(COOKED)('%s: made right, it is taken as itself and judged 90 or more', (id) => {
    const food = madeRight(id, { open: Object.keys(DISHES), seed: 7 });
    expect(food, id).toBeTruthy();
    expect(food.as).toBe(id);
    expect(judgeFood(food, id).total).toBeGreaterThanOrEqual(90);
  });

  it('judges a food against a dish from another station as not it', () => {
    const food = madeRight('idli');
    const r = judgeFood(food, 'masala_dosa');
    expect(r.total).toBe(0);
    expect(r.notes[0]).toMatch(/^Not /);
  });
});
