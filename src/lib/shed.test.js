import { describe, expect, it } from 'vitest';
import { KEPT, SHED, shedAt, shedLevels, shedOrder } from './shed';

describe('the shedding order', () => {
  it('gives up the dearest extras, then density, and the shadows last of all', () => {
    expect(SHED.map((r) => r.key)).toEqual(['volumes', 'gi', 'reflections', 'rays', 'occlusion', 'shadowDetail', 'bloom', 'msaa', 'grass', 'props', 'reach', 'shadows']);
    const kinds = SHED.map((r) => r.kind);
    expect(kinds.lastIndexOf('extra')).toBeLessThan(kinds.indexOf('density'));
    expect(kinds.lastIndexOf('density')).toBeLessThan(kinds.indexOf('last'));
    expect(SHED.at(-1).key).toBe('shadows');
  });

  it('never has a row for the resolution, the materials’ maps, the tone map or the light model', () => {
    expect(KEPT).toEqual(['resolution', 'maps', 'toneMap', 'lightModel']);
    const keys = new Set(SHED.map((r) => r.key));
    for (const k of KEPT) expect(keys.has(k)).toBe(false);
    expect(SHED.some((r) => /ratio|resolution|texture|tone|map$/i.test(r.key))).toBe(false);
  });

  it('keeps a share of what can be scaled and turns the rest off', () => {
    for (const r of SHED) {
      expect(r.keep).toBeGreaterThanOrEqual(0);
      expect(r.keep).toBeLessThan(1);
      expect(typeof r.what).toBe('string');
    }
    expect(Object.isFrozen(SHED)).toBe(true);
    expect(Object.isFrozen(SHED[0])).toBe(true);
  });

  it('is the same order for a scene that has only some rows, given as a list, a set or an object', () => {
    const want = ['occlusion', 'bloom', 'msaa', 'shadows'];
    expect(shedOrder(['shadows', 'bloom', 'msaa', 'occlusion']).map((r) => r.key)).toEqual(want);
    expect(shedOrder(new Set(want)).map((r) => r.key)).toEqual(want);
    expect(shedOrder({ shadows: true, bloom: 1, msaa: true, occlusion: true, grass: false }).map((r) => r.key)).toEqual(want);
    expect(shedOrder().length).toBe(SHED.length);
    expect(shedLevels(want)).toBe(4);
    expect(shedLevels([])).toBe(0);
  });

  it('sheds one more row a level, nothing at level 0 and nothing past the last', () => {
    const has = ['volumes', 'gi', 'shadowDetail', 'shadows'];
    expect(shedAt(0, has)).toEqual({});
    expect(shedAt(1, has)).toEqual({ volumes: 0.5 });
    expect(shedAt(3, has)).toEqual({ volumes: 0.5, gi: 0, shadowDetail: 0.5 });
    expect(shedAt(99, has)).toEqual({ volumes: 0.5, gi: 0, shadowDetail: 0.5, shadows: 0 });
    expect(shedAt(-2, has)).toEqual({});
    expect(shedAt(Number.NaN, has)).toEqual({});
    expect(shedAt(2.9, has)).toEqual({ volumes: 0.5, gi: 0 });
  });
});
