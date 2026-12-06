import { describe, expect, it } from 'vitest';
import { circleStep, countStep, holdStep, orderStep, pickStep, watchStep } from './steps';

const opts = (...ids) => ids.map((id) => ({ id, label: id.toUpperCase() }));

describe('the steps', () => {
  it('a hold fills only while held, spills at the top and ends itself', () => {
    const s = { v: 0, holding: false };
    const h = holdStep({ id: 'h', label: 'Hold', rate: 0.5, target: [0.6, 0.8], get: (x) => x.v, set: (x, k, v) => (x.v = v) });
    expect(h.tick(s, 1)).toBe(false);
    expect(s.v).toBe(0);
    h.act(s, 'hold-start');
    expect(h.tick(s, 1)).toBe(false);
    expect(s.v).toBe(0.5);
    expect(h.tick(s, 5)).toBe(true);
    expect(s.v).toBe(1);
    expect(h.score(s)).toEqual({ v: expect.closeTo(0.2, 5), note: 'Too much' });
    expect(h.act(s, 'circle', 1)).toBeNull();
  });

  it('a circle counts turns either way round, and a meter one spills at the top', () => {
    const s = { n: 0, froth: 0 };
    const c = circleStep({ id: 'c', label: 'Circle', turns: 2, onTurn: (x, n) => (x.n = n) });
    expect(c.act(s, 'circle', -Math.PI * 2)).toBe(false);
    expect(c.act(s, 'circle', Math.PI * 2.01)).toBe(true);
    expect(s.n).toBeCloseTo(2.005);
    const m = circleStep({ id: 'm', label: 'Pull', meter: { get: (x) => x.froth, target: [0.6, 0.8] }, onTurn: (x, n) => (x.froth = Math.min(1, n * 0.25)), high: 'Spilt' });
    expect(m.act(s, 'circle', Math.PI * 6)).toBe(false);
    expect(m.act(s, 'circle', Math.PI * 2)).toBe(true);
    expect(m.score(s)).toEqual({ v: expect.closeTo(0.2, 5), note: 'Spilt' });
  });

  it('a watched meter keeps rising until stopped, and stops itself at the top', () => {
    const s = { b: 0 };
    const w = watchStep({ id: 'w', label: 'Watch', get: (x) => x.b, advance: (x, dt) => (x.b = Math.min(1, x.b + dt * 0.2)) });
    expect(w.tick(s, 3)).toBe(false);
    expect(w.score(s)).toEqual({ v: 1, note: null });
    expect(w.tick(s, 1)).toBe(false);
    expect(w.score(s).note).toBe('Burnt a little');
    expect(w.tick(s, 10)).toBe(true);
    expect(w.score(s)).toEqual({ v: 0, note: 'Burnt' });
  });

  it('a pick wants every one asked for and none other, the optional either way', () => {
    const s = { p: [] };
    const p = pickStep({ id: 'p', label: 'Pick', options: opts('a', 'b', 'c', 'd'), want: ['a', 'b'], optional: ['c'], get: (x) => x.p, set: (x, v) => (x.p = v) });
    expect(p.act(s, 'tap', 'zzz')).toBeNull();
    for (const id of ['a', 'b', 'c']) p.act(s, 'tap', id);
    expect(p.score(s)).toEqual({ v: 1, note: null });
    p.act(s, 'tap', 'd');
    expect(p.score(s)).toEqual({ v: 2 / 3, note: 'Wrong topping' });
    expect(p.ideal(s)).toEqual({ taps: ['d'] });
    p.act(s, 'tap', 'd');
    p.act(s, 'tap', 'b');
    expect(p.score(s)).toEqual({ v: 0.5, note: 'Missed a topping' });
  });

  it('a count stops at its most and marks each one off', () => {
    const s = { n: 0 };
    const c = countStep({ id: 'c', label: 'Count', option: { id: 'x', label: 'X' }, want: 2, max: 4, per: 0.3, get: (x) => x.n, set: (x, n) => (x.n = n) });
    c.act(s, 'tap', 'x');
    expect(c.controls(s)).toMatchObject({ want: 2, got: 1, value: 0.5 });
    for (let i = 0; i < 9; i++) c.act(s, 'tap', 'x');
    expect(s.n).toBe(4);
    expect(c.score(s)).toEqual({ v: expect.closeTo(0.4, 5), note: 'Too many' });
    expect(c.act(s, 'tap', 'y')).toBeNull();
  });

  it('an order gives full marks in place, half for the right thing out of place', () => {
    const s = { a: [] };
    const o = orderStep({ id: 'o', label: 'Add', options: opts('a', 'b', 'c', 'z'), want: ['a', 'b', 'c'], get: (x) => x.a, set: (x, v) => (x.a = v) });
    expect(o.ideal(s)).toEqual({ taps: ['a'] });
    expect(o.act(s, 'tap', 'b')).toBe(false);
    expect(o.act(s, 'tap', 'a')).toBe(false);
    expect(o.act(s, 'tap', 'z')).toBe(true);
    expect(o.score(s)).toEqual({ v: 1 / 3, note: 'Wrong ingredient' });
  });
});
