import { describe, expect, it } from 'vitest';
import { KEPT, KINDS, SHED, shedAt, shedLevels, shedOrder } from './shed';

const keys = (rows) => rows.map((r) => r.key);

describe('the shedding order', () => {
  it('never takes a thing away: every row keeps a share of it', () => {
    for (const r of SHED) {
      expect(r.keep).toBeGreaterThan(0);
      expect(r.keep).toBeLessThan(1);
      expect(typeof r.what).toBe('string');
    }
    expect(Object.isFrozen(SHED)).toBe(true);
    expect(Object.isFrozen(SHED[0])).toBe(true);
  });

  it('has no row for a feature itself, the materials’ maps, the tone map or the light model', () => {
    expect(KEPT).toEqual(['feature', 'maps', 'toneMap', 'lightModel']);
    expect(keys(SHED).some((k) => /^(shadows|atmosphere|clouds|sky|stars|texture|material|tone|light|pbr)/i.test(k))).toBe(false);
  });

  it('on a weak device gives up, in the owner’s order: resolution, draw distance, counts, map sizes, steps, update rates', () => {
    expect(KINDS.weak).toEqual(['resolution', 'reach', 'count', 'maps', 'steps', 'rate']);
    expect(keys(shedOrder(null, { sharp: false }))).toEqual(['resolution', 'reach', 'grass', 'props', 'particles', 'shadowDetail', 'bloom', 'volumes', 'gi', 'reflections', 'rays', 'occlusion', 'msaa', 'rates']);
  });

  it('on a device that holds sharp never gives up its resolution, and gives up steps and samples before density', () => {
    expect(KINDS.sharp.includes('resolution')).toBe(false);
    const order = keys(shedOrder());
    expect(order).toEqual(['volumes', 'gi', 'reflections', 'rays', 'occlusion', 'msaa', 'shadowDetail', 'bloom', 'rates', 'grass', 'props', 'particles', 'reach']);
    expect(order.includes('resolution')).toBe(false);
    expect(keys(shedOrder(['resolution', 'grass'], { sharp: true }))).toEqual(['grass']);
  });

  it('places every row in both orders but the resolution, which is a weak device’s alone', () => {
    const kinds = new Set(SHED.map((r) => r.kind));
    expect([...kinds].sort()).toEqual([...KINDS.weak].sort());
    expect(shedLevels(null, { sharp: false })).toBe(SHED.length);
    expect(shedLevels()).toBe(SHED.length - 1);
  });

  it('is the same order for a scene that has only some rows, given as a list, a set or an object', () => {
    const want = ['occlusion', 'msaa', 'bloom'];
    expect(keys(shedOrder(['bloom', 'msaa', 'occlusion']))).toEqual(want);
    expect(keys(shedOrder(new Set(want)))).toEqual(want);
    expect(keys(shedOrder({ bloom: 1, msaa: true, occlusion: true, grass: false }))).toEqual(want);
    expect(shedLevels(want)).toBe(3);
    expect(shedLevels([])).toBe(0);
  });

  it('sheds one more row a level, nothing at level 0 and nothing past the last', () => {
    const has = ['volumes', 'gi', 'shadowDetail', 'reach'];
    expect(shedAt(0, has)).toEqual({});
    expect(shedAt(1, has)).toEqual({ volumes: 0.5 });
    expect(shedAt(3, has)).toEqual({ volumes: 0.5, gi: 0.5, shadowDetail: 0.5 });
    expect(shedAt(99, has)).toEqual({ volumes: 0.5, gi: 0.5, shadowDetail: 0.5, reach: 0.75 });
    expect(shedAt(1, has, { sharp: false })).toEqual({ reach: 0.75 });
    expect(shedAt(-2, has)).toEqual({});
    expect(shedAt(Number.NaN, has)).toEqual({});
    expect(shedAt(2.9, has)).toEqual({ volumes: 0.5, gi: 0.5 });
  });
});
