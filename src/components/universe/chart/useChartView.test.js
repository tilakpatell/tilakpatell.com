import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAMES, createView, panBy, track, zoomBy } from './projection';
import { ZOOM_STEP, gestureStep, wheelFactor } from './input';

// useChartView run by hand, as React would run it, with no DOM here (as
// useCharted.test.js runs useCharted): its hooks kept between runs, its
// effects run after each. A glide's frames are the test's own (lib/shownLoop
// stood in for), so a press can come after a glide's last frame and before
// the render it asks for, as on a busy page at a frame or two a second.
const H = vi.hoisted(() => ({ hooks: [], at: 0, effects: [], dirty: false, loops: [], reduced: false, on: {} }));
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
vi.mock('../../../lib/shownLoop', () => ({
  shownLoop: (el, frame) => {
    const loop = { frame, live: true, stop: () => (loop.live = false) };
    H.loops.push(loop);
    return loop;
  },
}));
vi.mock('../../../lib/hooks', async (load) => ({ ...(await load()), prefersReducedMotion: () => H.reduced }));

// (the hook by another name: run by hand below, not by React, which the hooks’ rules can’t tell)
const { useChartView: chartView } = await import('./useChartView');

const el = {
  addEventListener: (type, fn) => (H.on[type] = fn),
  removeEventListener: (type, fn) => H.on[type] === fn && delete H.on[type],
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }),
};
const box = { current: el };
const open = createView({ range: 120000 });

// renders it till it settles: → what it hands the chart
function run(opts = {}) {
  for (let n = 0; n < 20; n++) {
    const out = once(opts);
    if (!H.dirty) return out;
  }
  throw new Error('it never settles');
}
// one render and its effects, and not the render they ask for (a busy page's wait between the two)
function once(opts = {}) {
  H.at = 0;
  H.effects = [];
  H.dirty = false;
  const out = chartView(box, { open, frame: FRAMES.nav, ...opts });
  if (H.dirty) return out;
  for (const fx of H.effects) fx();
  return out;
}
// a glide's last frame, and no render after it
const land = () => {
  for (const loop of H.loops) if (loop.live) loop.frame(performance.now() + 10000);
};

beforeEach(() => {
  H.hooks = [];
  H.loops = [];
  H.reduced = false;
  H.on = {};
  vi.stubGlobal('Element', class Element {}); // (no DOM here: nothing pressed is one of the chart's own buttons)
});
afterEach(() => {
  for (const s of H.hooks) s?.undo?.();
  vi.unstubAllGlobals();
});

describe('the chart’s zoom by its keys and buttons', () => {
  it('glides there, a step a press', () => {
    const out = run();
    out.zoomOut();
    land();
    expect(run().view.range).toBeCloseTo(open.range * ZOOM_STEP, 6);
  });
  // (lane 6b's Task 11: ten presses of − with no wait landed as one, each read from the view the render had)
  it('takes every press, though a glide has landed and the page hasn’t drawn it yet', () => {
    const out = run();
    out.zoomOut();
    land();
    out.zoomOut();
    land();
    expect(run().view.range).toBeCloseTo(open.range * ZOOM_STEP ** 2, 6);
  });
  it('comes back where it was for − then +, a glide landed between them', () => {
    const out = run();
    out.zoomOut();
    land();
    out.zoomIn();
    land();
    expect(run().view.range).toBeCloseTo(open.range, 6);
  });
  it('takes every press under reduced motion too, where there is no glide', () => {
    H.reduced = true;
    const out = run();
    out.zoomOut();
    out.zoomOut();
    expect(H.loops).toEqual([]);
    expect(run().view.range).toBeCloseTo(open.range * ZOOM_STEP ** 2, 6);
  });
});

// (the review of lane 6b's follow-up: the hands' steps went to the next render alone, so a key pressed
// before it glided from the view before them, and the glide's frames wrote over them)
describe('the chart’s hands, then a key before the render', () => {
  const pointer = (id, x, y) => ({ pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, shiftKey: false, target: null, currentTarget: {} });
  const near = (got, want) => {
    expect(got.range).toBeCloseTo(want.range, 6);
    got.focus.forEach((f, i) => expect(f).toBeCloseTo(want.focus[i], 6));
    expect([got.yaw, got.pitch, got.follow]).toEqual([want.yaw, want.pitch, want.follow]);
  };
  it('steps on from a wheel’s step', () => {
    const out = run();
    H.on.wheel({ deltaY: 100, deltaMode: 0, target: null, preventDefault: () => {} });
    out.zoomOut();
    land();
    near(run().view, zoomBy(zoomBy(open, wheelFactor(100, 0)), 1 / ZOOM_STEP));
  });
  it('steps on from a drag’s', () => {
    const out = run();
    out.handlers.onPointerDown(pointer(1, 500, 500));
    out.handlers.onPointerMove(pointer(1, 600, 500));
    out.zoomOut();
    land();
    near(run().view, zoomBy(panBy(open, [(0.1 * FRAMES.nav.w) / FRAMES.nav.r, 0]), 1 / ZOOM_STEP));
  });
  it('steps on from a pinch’s', () => {
    const out = run();
    out.handlers.onPointerDown(pointer(1, 400, 500));
    out.handlers.onPointerDown(pointer(2, 600, 500));
    out.handlers.onPointerMove(pointer(2, 700, 500));
    out.zoomOut();
    land();
    const pinched = gestureStep(open, { zoom: 1.5, u: 0.5, w: 0.5, turn: 0, tilt: 0 }, FRAMES.nav);
    expect(pinched.range).toBeCloseTo(open.range / 1.5, 6);
    near(run().view, zoomBy(pinched, 1 / ZOOM_STEP));
  });
  it('steps on from the ship’s move, with the chart following it', () => {
    const follow = createView({ range: 120000, follow: true });
    run({ open: follow, ship: { x: 0, y: 0, z: 0 } });
    const out = once({ open: follow, ship: { x: 5000, y: 200, z: -3000 } });
    out.zoomOut();
    land();
    near(run({ open: follow, ship: { x: 5000, y: 200, z: -3000 } }).view, zoomBy(track(follow, { x: 5000, y: 200, z: -3000 }), 1 / ZOOM_STEP));
  });
  it('steps on from a view set from outside', () => {
    const out = run();
    out.setView((v) => ({ ...v, range: 50000 }));
    out.zoomOut();
    land();
    expect(run().view.range).toBeCloseTo(50000 * ZOOM_STEP, 6);
  });
});
