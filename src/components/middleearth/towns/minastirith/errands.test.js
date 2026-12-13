import { describe, expect, it } from 'vitest';
import { CLUMPS, LAMPS, light, nearest, newErrands, nextHour, pick, saved } from './errands';
import { ATHELAS, LAMP_POSTS } from './courtLayout';

describe('the Citadel’s errands', () => {
  it('counts the court’s own lamps and clumps', () => {
    expect(LAMP_POSTS).toHaveLength(LAMPS);
    expect(ATHELAS).toHaveLength(CLUMPS);
  });

  it('starts by day with nothing done, and reads a save it can trust', () => {
    expect(newErrands()).toEqual({ hour: 'day', lit: [], started: null, best: null, athelas: [] });
    expect(newErrands({ hour: 'night', best: 41.5, athelas: ['prow', 'prow', 3] })).toEqual({ hour: 'night', lit: [], started: null, best: 41.5, athelas: ['prow'] });
    expect(newErrands({ hour: 'noon', best: -2 }).hour).toBe('day');
    expect(newErrands({ best: Infinity }).best).toBe(null);
  });

  it('turns the hour day, dusk, night and round again, the lamps out by day', () => {
    let e = newErrands();
    e = nextHour(e);
    expect(e.hour).toBe('dusk');
    e = light(e, 3, 10).errands;
    e = nextHour(e);
    expect(e.hour).toBe('night');
    expect(e.lit).toEqual([3]);
    e = nextHour(e);
    expect(e).toMatchObject({ hour: 'day', lit: [], started: null });
  });

  it('finds what is nearest within reach, and nothing beyond it', () => {
    const pts = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 5, z: 5 }];
    expect(nearest(pts, 0.9, 0)).toBe(1);
    expect(nearest(pts, 0.9, 0, { skip: (_, i) => i === 1 })).toBe(0);
    expect(nearest(pts, 3, 3)).toBe(-1);
  });

  it('lights the lamps only from dusk, each once, and times the round from the first to the last', () => {
    let e = newErrands();
    expect(light(e, 0, 1).errands).toBe(e);
    e = nextHour(e);
    let r = light(e, 0, 100);
    expect(r).toMatchObject({ done: false, time: null });
    e = r.errands;
    expect(light(e, 0, 101).errands).toBe(e);
    expect(light(e, LAMPS, 101).errands).toBe(e);
    for (let i = 1; i < LAMPS; i++) {
      r = light(e, i, 100 + i * 4);
      e = r.errands;
    }
    expect(r.done).toBe(true);
    expect(r.time).toBe((LAMPS - 1) * 4);
    expect(e.best).toBe((LAMPS - 1) * 4);
  });

  it('keeps the quickest round', () => {
    let e = nextHour(newErrands({ best: 20 }));
    for (let i = 0; i < LAMPS; i++) e = light(e, i, i * 5).errands;
    expect(e.best).toBe(20);
    e = nextHour(nextHour(nextHour(e)));
    for (let i = 0; i < LAMPS; i++) e = light(e, i, i).errands;
    expect(e.best).toBe(LAMPS - 1);
  });

  it('picks each clump of kingsfoil once, and saves the hour, the best round and the clumps', () => {
    let e = pick(newErrands(), 'prow');
    expect(pick(e, 'prow')).toBe(e);
    e = pick(e, 'planter');
    expect(saved({ ...e, best: 12 })).toEqual({ hour: 'day', best: 12, athelas: ['prow', 'planter'] });
  });
});
