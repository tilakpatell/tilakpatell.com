import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { TAU, bestOf, cookScore, cooked, dishesAt, foodOf, pacer, picks, scored } from './free';

describe('what every free station shares', () => {
  it('lists a station’s dishes among those open, or all of them', () => {
    expect(dishesAt('steamer', ['idli', 'masala_dosa'])).toEqual(['idli']);
    expect(dishesAt('tawa').length).toBe(Object.values(DISHES).filter((d) => d.station === 'tawa').length);
    expect(dishesAt('tawa', [])).toEqual([]);
    expect(TAU).toBeCloseTo(Math.PI * 2);
  });

  it('calls a food the open dish it is most like, and names it', () => {
    const judge = (facts, d) => ({ total: d.name === DISHES[facts.like]?.name ? 90 : 10 });
    expect(bestOf('steamer', { like: 'idli' }, judge, ['idli'])).toEqual({ as: 'idli', total: 90 });
    expect(bestOf('steamer', {}, judge, [])).toEqual({ as: null, total: 0 });
    expect(foodOf('steamer', { like: 'idli' }, judge, ['idli'])).toMatchObject({ kind: 'steamer', as: 'idli', name: DISHES.idli.name });
    expect(foodOf('steamer', {}, judge, []).name).toBe('Something');
  });

  it('weighs its parts into a score, with a note for each part short of right', () => {
    const r = scored([
      { id: 'a', v: 1, weight: 3, note: 'A' },
      { id: 'b', v: 0.5, weight: 1, note: 'B' },
    ]);
    expect(r.total).toBe(88);
    expect(r.parts).toEqual({ a: 100, b: 50 });
    expect(r.notes).toEqual(['B']);
    expect(scored([{ id: 'a', v: 1, weight: 1, note: 'A' }]).notes).toEqual(['Perfect']);
  });

  it('cooks on its own: underdone, done in its band, then burning', () => {
    const curve = { secs: 10, band: 4, burn: 6 };
    expect(cooked(5, curve)).toMatchObject({ value: 0.25, ready: false, burning: false });
    expect(cooked(12, curve)).toMatchObject({ ready: true, burning: false, target: [0.5, 0.7] });
    expect(cooked(15, curve).burning).toBe(true);
    expect(cookScore(12, curve)).toEqual({ v: 1, note: null });
    expect(cookScore(2, curve).note).toBe('Underdone');
    expect(cookScore(20, curve, 'Raw', 'Charred')).toEqual({ v: 0, note: 'Charred' });
  });

  it('keeps a circle’s pace: even inside its band, too fast past it', () => {
    const even = pacer([0.5, 1.5]);
    for (let i = 0; i < 90; i++) {
      even.turn(1 / 30);
      even.tick(1 / 30);
    }
    expect(even.rate).toBeCloseTo(1, 1);
    expect(even.even()).toBeGreaterThan(0.9);
    const fast = pacer([0.5, 1.5]);
    for (let i = 0; i < 90; i++) {
      fast.turn(4 / 30);
      fast.tick(1 / 30);
    }
    expect(fast.even()).toBeLessThan(0.2);
  });

  it('marks what was picked against what was wanted, extras counting against it', () => {
    expect(picks(['a', 'b'], ['a', 'b'])).toEqual({ v: 1, short: false, extra: 0 });
    expect(picks(['a'], ['a', 'b'])).toMatchObject({ v: 0.5, short: true });
    expect(picks(['a', 'b', 'x'], ['a', 'b'])).toMatchObject({ v: 2 / 3, extra: 1 });
    expect(picks(['a', 'o'], ['a'], ['o'])).toMatchObject({ v: 1, extra: 0 });
  });
});
