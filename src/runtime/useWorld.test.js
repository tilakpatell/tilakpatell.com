import { describe, expect, it } from 'vitest';
import { adoptable, drewFor, firstStatus, loadingShown, madeFor, nearAtOnce, recoverNow, recoveringNow, restoringShown, sameProps, wants3D, watchNear } from './useWorld';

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

// A page mounted over a world of its module already up (a flight handed over,
// parked, or kept through React's second run) is near its box at once: held a
// frame for its margin's observer, it said it wasn't drawing, and its loading
// screen came up over the flight it adopted.
describe('whether a page is near its box from its first render', () => {
  const mod = { id: 'universe' };
  it('with no margin, always', () => {
    expect(nearAtOnce(null, null, mod, null)).toBe(true);
    expect(nearAtOnce(undefined, null, mod, null)).toBe(true);
  });
  it('with a margin, only over a world of its module it adopts', () => {
    expect(nearAtOnce('200px', { module: mod, world: {} }, mod, null)).toBe(true);
    expect(nearAtOnce('200px', null, mod, null)).toBe(false);
    expect(nearAtOnce('200px', { module: { id: 'earth' }, world: {} }, mod, null)).toBe(false);
    const w = {};
    madeFor.set(w, 'explore');
    expect(nearAtOnce('200px', { module: mod, world: w }, mod, 'chase')).toBe(false);
  });
});

// Drawn once for a module and `rebuild`, a page's loading screen never comes
// back: not for a lag, a frame of `close`, a quality step, nor a recovery.
describe('a page’s loading screen once its world has drawn', () => {
  const mod = { id: 'universe' };
  it('the latch holds for the same module and rebuild, and starts anew for another', () => {
    expect(drewFor({ module: mod, rebuild: 'a' }, mod, 'a')).toBe(true);
    expect(drewFor({ module: mod, rebuild: null }, mod, null)).toBe(true);
    expect(drewFor({ module: mod, rebuild: 'a' }, mod, 'b')).toBe(false);
    expect(drewFor({ module: { id: 'earth' }, rebuild: 'a' }, mod, 'a')).toBe(false);
    expect(drewFor(null, mod, 'a')).toBe(false);
  });
  it('is shown on a first load only', () => {
    expect(loadingShown({ on: false, hasDrawn: false })).toBe(true);
    expect(loadingShown({ on: true, hasDrawn: false })).toBe(false);
    // (a lag spike, a step, the context lost and the world made again: the flight is never covered)
    expect(loadingShown({ on: false, hasDrawn: true })).toBe(false);
  });
  it('gives way, while the world is made again after a loss, to a quiet word in a corner', () => {
    expect(restoringShown({ on: false, hasDrawn: true, recovering: true })).toBe(true);
    expect(restoringShown({ on: true, hasDrawn: true, recovering: true })).toBe(false);
    expect(restoringShown({ on: false, hasDrawn: false, recovering: true })).toBe(false);
    expect(restoringShown({ on: false, hasDrawn: true, recovering: false })).toBe(false);
  });
});

// A recovery runs from the loss the runtime can come back from till the world
// made again draws, fails, is let go, or is lost past coming back.
describe('whether a page is bringing its world back from a loss', () => {
  it('from the loss, as recoverNow says', () => {
    expect(recoveringNow({ was: false, status: 'lost', recoverable: true, tried: false, mine: true })).toBe(true);
    expect(recoveringNow({ was: false, status: 'lost', recoverable: true, tried: false, mine: false })).toBe(false);
  });
  it('while the world is made again', () => {
    for (const status of ['lost', 'loading', 'ready']) expect(recoveringNow({ was: true, status, recoverable: true, tried: true, mine: true })).toBe(true);
  });
  it('till it draws, fails, is let go, or is lost past coming back', () => {
    for (const status of ['on', 'failed', 'idle']) expect(recoveringNow({ was: true, status, recoverable: true, tried: true, mine: true })).toBe(false);
    expect(recoveringNow({ was: true, status: 'lost', recoverable: false, tried: true, mine: true })).toBe(false);
    expect(recoveringNow({ was: false, status: 'loading', recoverable: true, tried: true, mine: true })).toBe(false);
  });
});
