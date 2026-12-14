import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARTED, chartQuery, chartRow } from './generated';

// useCharted run by hand, as React would run it, with no DOM here (as
// online/useOnline.test.js runs useOnlineState): its hooks kept between
// runs, its effects run after each and again till its state settles. The
// interval is a fake timer's, and the clock the test's own.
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
    // (useCallback's twin, keeping what fn() gave)
    useMemo(fn, deps) {
      const s = slot(() => ({}));
      if (!same(s.deps, deps)) Object.assign(s, { v: fn(), deps });
      return s.v;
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

// (the hook by another name: run by hand below, not by React, which the hooks’ rules can’t tell)
const { useCharted: charted } = await import('./useCharted');

// runs it with these props till it settles: → what it hands the nav map
function run(opts) {
  for (let n = 0; n < 20; n++) {
    H.at = 0;
    H.effects = [];
    H.dirty = false;
    const out = charted(opts);
    if (H.dirty) continue;
    for (const fx of H.effects) fx();
    if (!H.dirty) return out;
  }
  throw new Error('it never settles');
}

let now = 0;
const clock = () => now;
const view = (x, range = 100000) => ({ focus: [x, 0, 0], range, yaw: 0, pitch: 0, follow: true });
const ship = { x: 0, y: 0, z: 0 };
const r1 = chartRow({ id: 'E:1,0:3', place: 'system', kind: 'star', name: 'Okonkwo', type: 'Yellow star system', at: [100, 0, 0], color: '#fff', reach: 80, cube: [1, 0, 0] });
const nothing = () => ({ rows: [], known: [] });

beforeEach(() => {
  H.hooks = [];
  now = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  for (const s of H.hooks) s?.undo?.();
  vi.useRealTimers();
});

describe('the nav map’s asks of the scene', () => {
  it('reports loading only for the current area preview and drops it on reset', () => {
    let previewing = true;
    const chart = vi.fn((q) => ({ rows: [], known: [], previewing: Boolean(q.preview) && previewing }));
    const opts = { chart, view: { ...view(120000), follow: false }, clock };
    expect(run({ ...opts, preview: 'E:1,0' }).previewing).toBe(true);
    expect(chart.mock.calls.at(-1)[0].preview).toBe('E:1,0');
    previewing = false;
    now = CHARTED.every;
    vi.advanceTimersByTime(250);
    expect(run({ ...opts, preview: 'E:1,0' }).previewing).toBe(false);
    expect(run(opts).previewing).toBe(false);
    expect(chart.mock.calls.at(-1)[0].preview).toBeUndefined();
  });
  it('asks for the view it has now, from the interval too, never one it had before', () => {
    const chart = vi.fn(nothing);
    run({ chart, view: view(0), ship, clock });
    run({ chart, view: view(90000), ship, clock }); // (a real move: another key)
    expect(chart.mock.calls.map(([q]) => q.key)).toEqual([chartQuery(view(0)).key, chartQuery(view(90000)).key]);
    now = CHARTED.every;
    vi.advanceTimersByTime(250);
    expect(chart).toHaveBeenCalledTimes(3);
    expect(chart.mock.calls[2][0].key).toBe(chartQuery(view(90000)).key);
  });
  it('asks for the same view no more than once a second', () => {
    const chart = vi.fn(nothing);
    run({ chart, view: view(0), ship, clock });
    now = 0.5;
    vi.advanceTimersByTime(500);
    expect(chart).toHaveBeenCalledTimes(1);
    now = CHARTED.every;
    vi.advanceTimersByTime(250);
    expect(chart).toHaveBeenCalledTimes(2);
  });
  it('keeps an answer only when the scene hands back another array', () => {
    const rows = [r1];
    const known = [];
    const a = run({ chart: () => ({ rows, known }), view: view(0), ship, clock });
    expect(a.rows).toBe(rows);
    now = CHARTED.every;
    vi.advanceTimersByTime(250); // (a new answer round the same two arrays)
    expect(H.dirty).toBe(false);
    const b = run({ chart: () => ({ rows, known }), view: view(0), ship, clock });
    expect(b.rows).toBe(rows);
    expect(b.marks).toBe(a.marks);
  });
  it('finds a light row by any spelling of its id, among the view’s and the known', () => {
    const k = chartRow({ ...r1, id: 'E:2,0:1', name: 'Vega' });
    const out = run({ chart: () => ({ rows: [r1], known: [k] }), view: view(0), ship, clock });
    expect([out.rowOf('e:1,0,0:3'), out.rowOf('E:2,0:1'), out.rowOf('marvel')]).toEqual([r1, k, null]);
    expect(out.more.map((d) => d.id)).toEqual(['E:1,0:3', 'E:2,0:1']);
    expect(out.marks.map((m) => m.id)).toEqual(['E:1,0:3']);
  });
  it('lists what the Maw has torn up last, finds it by id with how long till it re-forms, and marks none of it', () => {
    const t = { ...chartRow({ ...r1, id: 'E:3,0:7', name: 'Ledex' }), torn: { back: 7200 } };
    const out = run({ chart: () => ({ rows: [r1], known: [], torn: [t] }), view: view(0), ship, clock });
    expect(out.torn).toEqual([t]);
    expect(out.more.map((d) => d.id)).toEqual(['E:1,0:3', 'E:3,0:7']);
    expect(out.marks.map((m) => m.id)).toEqual(['E:1,0:3']);
    expect([out.tornOf('e:3,0,0:7'), out.tornOf('E:1,0:3')]).toEqual([{ back: 7200 }, null]);
    expect(out.rowOf('E:3,0:7')).toBe(t);
  });
  it('with no scene, asks nothing and has nothing', () => {
    const out = run({ chart: null, view: view(0), ship, clock });
    vi.advanceTimersByTime(1000);
    expect([out.rows, out.known, out.rim, out.marks, out.more, out.left]).toEqual([[], [], [], [], [], 0]);
  });
  it('lets go of an answer that isn’t one, the scene torn down or lost, and keeps the last', () => {
    let answer = { rows: [r1], known: [], left: 0 };
    const chart = vi.fn(() => answer);
    run({ chart, view: view(0), ship, clock });
    for (const bad of [null, undefined, { rows: 'x', known: [] }, { rows: [] }]) {
      answer = bad;
      now += CHARTED.every;
      vi.advanceTimersByTime(250);
      const out = run({ chart, view: view(0), ship, clock });
      expect(out.rows, String(bad)).toEqual([r1]);
    }
  });
  it('pins the nearest places you know past the range, and reads a rim that isn’t one as none', () => {
    const k = chartRow({ ...r1, id: 'E:40,-3:0', name: 'Vega', at: [4.8e6, 0, 0] }, { how: 'visited' });
    let answer = { rows: [r1], known: [k], rim: [k], left: 0 };
    const chart = vi.fn(() => answer);
    const out = run({ chart, view: view(0, 3e6), ship, clock });
    expect(out.marks.map((m) => [m.id, m.pinned === true])).toEqual([['E:1,0:3', false], ['E:40,-3:0', true]]);
    expect(out.rim).toEqual([k]);
    answer = { rows: [r1], known: [k], rim: 'x', left: 0 }; // (an older scene's answer, or a broken one)
    now += CHARTED.every;
    vi.advanceTimersByTime(250);
    const after = run({ chart, view: view(0, 3e6), ship, clock });
    expect([after.rim, after.marks.map((m) => m.id)]).toEqual([[], ['E:1,0:3']]);
  });
  it('asks with the search when the box holds a query, at once, and keeps how many it’s still looking for', () => {
    const chart = vi.fn(() => ({ rows: [], known: [], left: 3 }));
    run({ chart, view: view(0), ship, clock });
    const out = run({ chart, view: view(0), ship, search: true, clock });
    expect(chart.mock.calls.map(([q]) => q.search)).toEqual([false, true]);
    expect(chart.mock.calls[1][0].key).toBe(chartQuery(view(0), { search: true }).key);
    expect(out.left).toBe(3);
  });
});
