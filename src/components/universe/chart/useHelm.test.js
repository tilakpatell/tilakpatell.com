import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HELM } from './helm';

// useHelm run by hand, as React would run it, with no DOM here (as
// useCharted.test.js runs useCharted): its hooks kept between runs, its
// effects run after each and again till its state settles, and undone when
// it's taken off the page. The page it touches stands in: the window's key
// events (listeners called with plain events, so a test says what was
// pressed and in what), an Element to type into or steer, the chart's box
// (on the page while it has a rect), and the frames, which lib/shownLoop asks
// of requestAnimationFrame and the test hands out on its own clock.
const H = vi.hoisted(() => ({ hooks: [], at: 0, effects: [], dirty: false }));
vi.mock('react', async (load) => {
  const React = await load();
  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const slot = (make) => {
    const i = H.at++;
    H.hooks[i] ??= make();
    return H.hooks[i];
  };
  return {
    ...React,
    useState(init) {
      const s = slot(() => ({ v: typeof init === 'function' ? init() : init }));
      s.set ??= (next) => {
        const v = typeof next === 'function' ? next(s.v) : next;
        if (Object.is(v, s.v)) return;
        s.v = v;
        H.dirty = true;
      };
      return [s.v, s.set];
    },
    useRef: (current) => slot(() => ({ current })),
    useCallback(fn, deps) {
      const s = slot(() => ({}));
      if (!same(s.deps, deps)) Object.assign(s, { fn, deps });
      return s.fn;
    },
    useEffect(fn, deps) {
      const s = slot(() => ({}));
      if (same(s.deps, deps)) return;
      H.effects.push(() => {
        s.deps = deps;
        s.undo?.();
        const undo = fn();
        s.undo = typeof undo === 'function' ? undo : null;
      });
    },
  };
});

// (the hook by another name: run by hand below, not by React, which the hooks' rules can't tell)
const { useHelm: helmHook } = await import('./useHelm');

// runs it with these props till it settles: → what it hands the nav map
function run(opts) {
  for (let n = 0; n < 20; n++) {
    H.at = 0;
    H.effects = [];
    H.dirty = false;
    const out = helmHook(opts);
    if (H.dirty) continue;
    for (const fx of H.effects) fx();
    if (!H.dirty) return out;
  }
  throw new Error('it never settles');
}
// (taken off the page: every effect undone, as React does when the map closes)
const unmount = () => {
  for (const s of H.hooks) s?.undo?.();
};

// ── the page, standing in ──
class Element {
  constructor(what = 'div') {
    this.what = what;
  }
  matches(sel) {
    return sel.split(',').some((s) => s.trim() === this.what);
  }
  closest(sel) {
    return this.matches(sel) ? this : null;
  }
}
let listeners;
let frames;
let clock;
const fire = (type, o = {}) => {
  const e = { type, key: '', target: new Element(), metaKey: false, ctrlKey: false, altKey: false, ...o, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  for (const fn of [...(listeners.get(type) ?? [])]) fn(e);
  return e;
};
// (n frames, 16 ms apart on the test's clock: each hands out what was asked for before it)
const tick = (n = 1) => {
  for (let i = 0; i < n; i++) {
    clock += 16;
    const due = frames;
    frames = new Map();
    for (const fn of due.values()) fn(clock);
  }
};

beforeEach(() => {
  H.hooks = [];
  listeners = new Map();
  frames = new Map();
  clock = 1000;
  let next = 1;
  vi.stubGlobal('Element', Element);
  vi.stubGlobal('window', {
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
  });
  vi.stubGlobal('requestAnimationFrame', (fn) => {
    const id = next++;
    frames.set(id, fn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id) => frames.delete(id));
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
});
afterEach(() => {
  unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ship = { x: 0, y: 4, z: 0, heading: 0, speed: 0 };
// (the map's props: its box on the page, its view and frame, where() with the ship, and the scene's word)
function props(more = {}) {
  return {
    boxRef: { current: { getClientRects: () => [{ width: 800, height: 600 }] } },
    viewRef: { current: { range: 1000, yaw: 0 } },
    frameRef: { current: { r: 400 } },
    now: { ship },
    onMove: vi.fn(() => true),
    ...more,
  };
}

describe('the nav map’s helm, on the page', () => {
  it('drives the ship with W and the arrows, frame by frame, and puts it where it comes to rest', () => {
    const p = props();
    expect(run(p)).toMatchObject({ ship: null, driving: false, why: null });
    const down = fire('keydown', { key: 'w' });
    expect(down.preventDefault).toHaveBeenCalled(); // (the helm's: not the page's to scroll or the map's to zoom)
    tick(30);
    const under = run(p);
    expect(under.driving).toBe(true);
    expect(under.ship.z).toBeLessThan(-50); // (up is away from the eye: the nose's way, −z at a heading of 0)
    expect(Math.abs(under.ship.x)).toBeLessThan(1);
    expect(p.onMove).not.toHaveBeenCalled();
    fire('keyup', { key: 'w' });
    tick(Math.ceil((HELM.stop + HELM.settle) / 0.016) + 10);
    expect(p.onMove).toHaveBeenCalledTimes(1);
    const [pose, at] = p.onMove.mock.calls[0];
    expect(at).toBeNull();
    expect(pose).toMatchObject({ x: expect.any(Number), y: 4, heading: expect.any(Number) });
    expect(pose.z).toBeLessThan(under.ship.z);
    expect(frames.size).toBe(0); // (at rest: no frame asked for)
    // (the chart draws the helm's ship till where() has it there)
    const put = run(p);
    expect(put).toMatchObject({ driving: false, ship: { x: pose.x, z: pose.z, speed: 0 } });
    const there = run({ ...p, now: { ship: { ...ship, x: pose.x, z: pose.z } } });
    expect(there.ship).toBeNull();
  });

  it('leaves a key alone while typing, with a modifier, on a row of tabs or a slider, and when it can’t be driven', () => {
    const p = props();
    run(p);
    for (const e of [
      fire('keydown', { key: 'w', target: new Element('input') }),
      fire('keydown', { key: 'd', ctrlKey: true }),
      fire('keydown', { key: 'ArrowLeft', target: new Element('[role="tablist"]') }),
      fire('keydown', { key: 'ArrowUp', target: new Element('[role="slider"]') }),
      fire('keydown', { key: 'q' }),
    ]) {
      expect(e.preventDefault).not.toHaveBeenCalled();
    }
    expect(frames.size).toBe(0);
    // (W on a row of tabs is the helm's still: only an arrow is a tab's)
    expect(fire('keydown', { key: 'w', target: new Element('[role="tablist"]') }).preventDefault).toHaveBeenCalled();
    fire('keyup', { key: 'w' });
    unmount();
    H.hooks = [];
    for (const [now, why] of [
      [{ ship, foot: true }, 'foot'],
      [{ ship, crashed: true }, 'down'],
      [{ ship, interdicted: true }, 'jammed'],
      [{ ship, going: { drive: 'hyper' } }, 'jumping'],
      [{ ship: null }, 'none'],
    ]) {
      const out = run(props({ now }));
      expect(out.why, why).toBe(why);
      expect(fire('keydown', { key: 'w' }).preventDefault, why).not.toHaveBeenCalled();
      expect(out.sail([10, 10]), why).toBe(false);
    }
    expect(frames.size).toBe(0);
  });

  it('flies itself to a point clicked on the chart, and parks at a place’s berth when it stops beside one', () => {
    const berth = vi.fn((id) => (id === 'station' ? { x: 205, z: -2, heading: 1.2 } : null));
    const p = props({ places: () => [{ id: 'station', at: [200, 0, 0], reach: 3 }], berth });
    run(p);
    expect(run(p).sail([200, 0])).toBe(true);
    const off = run(p);
    expect(off.ship.goal).toEqual([200, 0]);
    expect(off.driving).toBe(true);
    tick(400);
    expect(berth).toHaveBeenCalledWith('station', [expect.any(Number), expect.any(Number)]);
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(p.onMove.mock.calls[0]).toEqual([{ x: 205, y: 4, z: -2, heading: 1.2 }, 'station']);
  });

  it('lets go when the scene won’t put the ship there, or the ship can no longer be driven', () => {
    const p = props({ onMove: vi.fn(() => false) });
    run(p);
    run(p).sail([100, 0]);
    tick(400);
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(run(p).ship).toBeNull(); // (where() has the ship, as it was)
    // (under way, and then jammed: the helm lets go, nothing put anywhere)
    const q = props();
    run(q);
    run(q).sail([300, 0]);
    tick(5);
    expect(run(q).driving).toBe(true);
    const held = run({ ...q, now: { ship, interdicted: true } });
    expect(held).toMatchObject({ ship: null, why: 'jammed', driving: false });
    expect(frames.size).toBe(0);
    expect(q.onMove).not.toHaveBeenCalled();
  });

  it('draws the helm’s ship after it’s put there only till where() agrees, or HOLD runs out', () => {
    const p = props();
    run(p);
    run(p).sail([50, 0]);
    tick(400);
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(run(p).ship).not.toBeNull();
    // (where() still has it where it was, a second and a half on: the helm's is let go all the same)
    clock += 1600;
    expect(run({ ...p, now: { ship: { ...ship } } }).ship).toBeNull();
  });

  it('puts the ship where it is when the map closes with it under way, and stops when the chart leaves the page', () => {
    const p = props();
    run(p);
    fire('keydown', { key: 'd' });
    tick(20);
    expect(run(p).driving).toBe(true);
    unmount(); // (the map closes)
    expect(p.onMove).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
    // (a chart with no rect, a phone's list over it: nothing to drive across, and the key is the list's)
    H.hooks = [];
    const hidden = props({ boxRef: { current: { getClientRects: () => [] } } });
    run(hidden);
    expect(fire('keydown', { key: 'w' }).preventDefault).not.toHaveBeenCalled();
    expect(run(hidden).sail([10, 0])).toBe(false);
  });
});
