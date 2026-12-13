import { describe, expect, it } from 'vitest';
import { adoptable, firstStatus, madeFor, recoverNow, sameProps, wants3D, watchNear } from './useWorld';

// A page mounting a module finds a world of that module already on the
// runtime: one handed over to it (adopt it), or one made for something else
// (a world built for the hero or the mission the page has since changed
// from: make it again, not adopt it and show the old one)
describe('which world on the runtime a page may adopt', () => {
  const mod = { id: 'galaxy-surface' };
  const world = () => ({ draw() {} });
  it('one handed over (made by no page): adopted, whatever the page asks for', () => {
    expect(adoptable({ module: mod, world: world() }, mod, 'chase')).toBe(true);
    expect(adoptable({ module: mod, world: world() }, mod, null)).toBe(true);
  });
  it('one a page made for the same thing: adopted (React’s second run, the page again)', () => {
    const w = world();
    madeFor.set(w, 'explore');
    expect(adoptable({ module: mod, world: w }, mod, 'explore')).toBe(true);
  });
  it('one a page made for something else: not adopted', () => {
    const w = world();
    madeFor.set(w, 'explore');
    expect(adoptable({ module: mod, world: w }, mod, 'chase')).toBe(false);
  });
  it('another module’s, or none: not adopted', () => {
    expect(adoptable({ module: { id: 'earth' }, world: world() }, mod, null)).toBe(false);
    expect(adoptable(null, mod, null)).toBe(false);
  });
});

// A lost device on WebGPU: the page mounts its world again, once, on the
// node renderer over WebGL 2; a second loss leaves the page's own fallback
describe('when a page mounts its world again after a loss', () => {
  it('once, after a loss the runtime can come back from', () => {
    expect(recoverNow({ status: 'lost', recoverable: true, tried: false, mine: true })).toBe(true);
    // (a page opened while another page's world is lost: that page's to mount again, not this one's)
    expect(recoverNow({ status: 'lost', recoverable: true, tried: false, mine: false })).toBe(false);
    expect(recoverNow({ status: 'lost', recoverable: true, tried: true, mine: true })).toBe(false);
    expect(recoverNow({ status: 'lost', recoverable: false, tried: false, mine: true })).toBe(false);
    expect(recoverNow({ status: 'failed', recoverable: true, tried: false, mine: true })).toBe(false);
    expect(recoverNow({ status: 'on', recoverable: true, tried: false, mine: true })).toBe(false);
  });
});

// A page with its world below the fold (`near`): the world is made once its
// box comes within the margin of the viewport, as lib/three/useScene's
// scenes were, and stays made; with no margin, or no IntersectionObserver
// to ask, at once.
describe('a world made when its box comes near', () => {
  const fakeIO = () => {
    const made = [];
    class IO {
      constructor(fn, opts) {
        this.fn = fn;
        this.opts = opts;
        this.off = false;
        made.push(this);
      }
      observe(el) {
        this.el = el;
      }
      disconnect() {
        this.off = true;
      }
    }
    return { IO, made };
  };
  it('no margin: near at once, nothing watched', () => {
    const { IO, made } = fakeIO();
    const seen = [];
    watchNear({}, null, () => seen.push(true), { IO });
    expect(seen).toEqual([true]);
    expect(made).toEqual([]);
  });
  it('no IntersectionObserver: near at once', () => {
    const seen = [];
    watchNear({}, '0px', () => seen.push(true), { IO: undefined });
    expect(seen).toEqual([true]);
  });
  it('a margin: near the first time the box is within it, then no longer watched', () => {
    const { IO, made } = fakeIO();
    const el = {};
    const seen = [];
    watchNear(el, '100% 0px', () => seen.push(true), { IO });
    expect(made[0].opts).toEqual({ rootMargin: '100% 0px' });
    expect(made[0].el).toBe(el);
    made[0].fn([{ isIntersecting: false }]);
    expect(seen).toEqual([]);
    made[0].fn([{ isIntersecting: true }]);
    expect(seen).toEqual([true]);
    expect(made[0].off).toBe(true);
  });
  it('let go before it came near: nothing said', () => {
    const { IO, made } = fakeIO();
    const seen = [];
    const stop = watchNear({}, '0px', () => seen.push(true), { IO });
    stop();
    expect(made[0].off).toBe(true);
  });
});

// (the page's props reach its world's update() only when one changed: a
// page that re-renders eight times a second with the same props, as
// Battlefront's does for its HUD, asked its world for a fresh frame each time)
describe('whether a page’s props are the ones its world has', () => {
  it('are the same when every value is, in a new object or the same one', () => {
    const p = { level: 'hoth', mode: 'ga', weather: 'day' };
    expect(sameProps(p, p)).toBe(true);
    expect(sameProps(p, { level: 'hoth', mode: 'ga', weather: 'day' })).toBe(true);
    expect(sameProps(undefined, undefined)).toBe(true);
    expect(sameProps(null, undefined)).toBe(true);
  });

  it('differ when a value, a callback or the set of names does', () => {
    const f = () => {};
    expect(sameProps({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameProps({ on: f }, { on: () => {} })).toBe(false);
    expect(sameProps({ on: f }, { on: f })).toBe(true);
    expect(sameProps({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameProps({ a: 1 }, null)).toBe(false);
    expect(sameProps({ a: NaN }, { a: NaN })).toBe(true);
  });
});

describe('whether a page draws in 3D', () => {
  it('a page with its own 3D switch decides alone; every other page still asks the site', () => {
    expect(wants3D(true, true)).toBe(true);
    expect(wants3D(true, false)).toBe(false);
    expect(wants3D(true, false, true)).toBe(true);
    expect(wants3D(false, true, true)).toBe(false);
    expect(wants3D(false, true)).toBe(false);
  });
});

describe('a page’s status before it has heard the runtime', () => {
  const mine = { id: 'mine' };
  const theirs = { id: 'theirs' };
  it('is the runtime’s while the world up, or being made, is this page’s', () => {
    expect(firstStatus({ current: { module: mine }, loading: null, status: 'on' }, mine)).toBe('on');
    expect(firstStatus({ current: null, loading: mine, status: 'loading' }, mine)).toBe('loading');
  });
  it('is loading while another world is up or being made, whatever that one says', () => {
    expect(firstStatus({ current: { module: theirs }, loading: null, status: 'on' }, mine)).toBe('loading');
    expect(firstStatus({ current: null, loading: theirs, status: 'loading' }, mine)).toBe('loading');
    expect(firstStatus({ current: { module: theirs }, loading: null, status: 'lost' }, mine)).toBe('loading');
  });
  it('with none up, is the runtime’s, but for another world’s failure', () => {
    expect(firstStatus({ current: null, loading: null, status: 'idle' }, mine)).toBe('idle');
    expect(firstStatus({ current: null, loading: null, status: 'failed', failure: { world: 'theirs' } }, mine)).toBe('loading');
    expect(firstStatus({ current: null, loading: null, status: 'failed', failure: { world: 'mine' } }, mine)).toBe('failed');
    expect(firstStatus({ current: null, loading: null, status: 'slow' }, mine)).toBe('slow');
  });
});
