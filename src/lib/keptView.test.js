import { describe, expect, it, vi } from 'vitest';
import { keptView, pageOf } from './keptView';

const fakeDoc = () => ({
  createElement: () => {
    const c = { parent: null, remove: vi.fn(() => (c.parent = null)) };
    return c;
  },
});
const host = () => ({ append: vi.fn((c) => (c.parent = 'host')) });
const maker = () => {
  const made = [];
  const make = vi.fn((canvas, opts) => {
    const v = { canvas, opts, lostNow: false, park: vi.fn(), wake: vi.fn(), dispose: vi.fn(), lost: () => v.lostNow };
    made.push(v);
    return v;
  });
  return { make, made };
};

describe('pageOf', () => {
  it('is the route’s first part', () => {
    expect(pageOf('#/universe')).toBe('universe');
    expect(pageOf('#/universe/hangar?x=1')).toBe('universe');
    expect(pageOf('#/home')).toBe('home');
    expect(pageOf('')).toBe('');
  });
});

describe('a kept view', () => {
  it('is made once, and woken and parked at each opening after, its canvas put in and taken out', () => {
    const { make, made } = maker();
    let page = 'universe';
    const keeper = keptView(make, { page: () => page, later: (fn) => fn(), doc: fakeDoc() });
    const a = keeper.adopt(host(), { reduced: false });
    a.release();
    const b = keeper.adopt(host(), { reduced: true });
    expect(make).toHaveBeenCalledTimes(1);
    expect(b.view).toBe(a.view);
    expect(made[0].park).toHaveBeenCalledTimes(1);
    expect(made[0].wake).toHaveBeenCalledWith({ reduced: true });
    expect(made[0].dispose).not.toHaveBeenCalled();
    expect(a.canvas.remove).toHaveBeenCalled();
  });

  it('is let go of when the page it was shown on has gone', () => {
    const { make, made } = maker();
    let page = 'universe';
    const keeper = keptView(make, { page: () => page, later: (fn) => fn(), doc: fakeDoc() });
    const a = keeper.adopt(host());
    page = 'home';
    a.release();
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
    keeper.adopt(host());
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('is made again when its context was lost', () => {
    const { make, made } = maker();
    const keeper = keptView(make, { page: () => 'universe', later: (fn) => fn(), doc: fakeDoc() });
    keeper.adopt(host()).release();
    made[0].lostNow = true;
    keeper.adopt(host());
    expect(made[0].dispose).toHaveBeenCalled();
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('gives a second box at once a view of its own, let go of with it', () => {
    const { make, made } = maker();
    const keeper = keptView(make, { page: () => 'universe', later: (fn) => fn(), doc: fakeDoc() });
    const a = keeper.adopt(host());
    const b = keeper.adopt(host());
    expect(b.view).not.toBe(a.view);
    b.release();
    expect(made[1].dispose).toHaveBeenCalled();
    expect(made[0].dispose).not.toHaveBeenCalled();
  });

  it('is nothing without WebGL, and nothing is kept', () => {
    const keeper = keptView(() => null, { doc: fakeDoc() });
    expect(keeper.adopt(host())).toBeNull();
  });

  it('a release twice parks once, and letGo disposes it now', () => {
    const { make, made } = maker();
    const keeper = keptView(make, { page: () => 'universe', later: (fn) => fn(), doc: fakeDoc() });
    const a = keeper.adopt(host());
    a.release();
    a.release();
    expect(made[0].park).toHaveBeenCalledTimes(1);
    keeper.letGo();
    expect(made[0].dispose).toHaveBeenCalledTimes(1);
  });
});
