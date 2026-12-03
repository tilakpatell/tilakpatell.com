import { beforeEach, describe, expect, it, vi } from 'vitest';

// useWide run by hand, as React would run it, with no DOM here (as
// useCharted.test.js runs useCharted): its hooks kept between runs, its
// effects run after each and again till its state settles.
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
    useEffect(fn, deps) {
      const s = slot(() => ({}));
      if (same(s.deps, deps)) return;
      H.effects.push(() => {
        s.deps = deps;
        fn();
      });
    },
  };
});

// (the hook by another name: run by hand below, not by React, which the hooks’ rules can’t tell)
const { useWide: wideOf } = await import('./useWide');

// renders it with these props till it settles: → [wide, setWide]
function run(props) {
  for (let n = 0; n < 20; n++) {
    H.at = 0;
    H.effects = [];
    H.dirty = false;
    const out = wideOf(props);
    if (H.dirty) continue;
    for (const fx of H.effects) fx();
    if (!H.dirty) return out;
  }
  throw new Error('it never settles');
}
// the side panel put away, as the chart's tool does, and the render after
function putAway(props) {
  run(props)[1](true);
  return run(props)[0];
}

const SHUT = { pick: null, query: '', kind: 'all', mode: 'chart' };

beforeEach(() => {
  H.hooks = [];
});

// (NavMap.jsx's `wide`: the search's list, its count, "still finding" and "Nothing by that name" speak only
// in the side panel, and a place you know off the chart's ask lights nothing on it)
describe('the side panel put away', () => {
  it('opens with the panel, and stays put away till something that speaks there comes', () => {
    expect(run(SHUT)[0]).toBe(false);
    expect(putAway(SHUT)).toBe(true);
    expect(run(SHUT)[0]).toBe(true);
  });
  it('brings the panel back for a search, a kind chosen, the list shown or a pick', () => {
    for (const change of [{ query: 'ledex' }, { kind: 'world' }, { mode: 'list' }, { pick: 'E:1,0:0' }]) {
      H.hooks = [];
      expect(putAway(SHUT), JSON.stringify(change)).toBe(true);
      expect(run({ ...SHUT, ...change })[0], JSON.stringify(change)).toBe(false);
    }
  });
  it('can be put away again during a search, and comes back when the search changes', () => {
    const one = { ...SHUT, query: 'le' };
    expect(run(one)[0]).toBe(false);
    expect(putAway(one)).toBe(true);
    expect(run(one)[0]).toBe(true);
    expect(run({ ...one, query: 'led' })[0]).toBe(false);
    expect(putAway(SHUT)).toBe(true); // (a search cleared brings nothing back)
  });
});
