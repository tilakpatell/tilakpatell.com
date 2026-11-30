import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAMES, createView } from './projection';
import { ZOOM_STEP } from './input';

// useChartView run by hand, as React would run it, with no DOM here (as
// useCharted.test.js runs useCharted): its hooks kept between runs, its
// effects run after each. A glide's frames are the test's own (lib/shownLoop
// stood in for), so a press can come after a glide's last frame and before
// the render it asks for, as on a busy page at a frame or two a second.
const H = vi.hoisted(() => ({ hooks: [], at: 0, effects: [], dirty: false, loops: [], reduced: false }));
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

const el = { addEventListener: () => {}, removeEventListener: () => {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }) };
const box = { current: el };
const open = createView({ range: 120000 });

// renders it till it settles: → what it hands the chart
function run() {
  for (let n = 0; n < 20; n++) {
    H.at = 0;
    H.effects = [];
    H.dirty = false;
    const out = chartView(box, { open, frame: FRAMES.nav });
    if (H.dirty) continue;
    for (const fx of H.effects) fx();
    if (!H.dirty) return out;
  }
  throw new Error('it never settles');
}
// a glide's last frame, and no render after it
const land = () => {
  for (const loop of H.loops) if (loop.live) loop.frame(performance.now() + 10000);
};

beforeEach(() => {
  H.hooks = [];
  H.loops = [];
  H.reduced = false;
});
afterEach(() => {
  for (const s of H.hooks) s?.undo?.();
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
