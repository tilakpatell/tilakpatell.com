import { describe, expect, it } from 'vitest';
import { createLeafStream } from './stream';
import { keyOf, leafOf, leavesFor } from './quadtree';

const want = (...keys) => new Map(keys.map((k) => [k, leafOf(...k.split(':').map(Number))]));
const far = (i) => keyOf(6, 1000 + i * 3, 1000);
const kids = (d, ix, iz) => [0, 1].flatMap((dz) => [0, 1].map((dx) => keyOf(d + 1, ix * 2 + dx, iz * 2 + dz)));

// ask, begin and answer every leaf it wants, in order
const settle = (s, leaves) => {
  for (let i = 0; i < 20; i++) {
    const { ask } = s.update(leaves);
    if (!ask.length) return;
    for (const k of ask) s.began(k, s.gen);
    for (const k of ask) s.done(k, s.gen);
  }
};

describe('createLeafStream', () => {
  it('asks in the Map’s order, up to inFlight', () => {
    const s = createLeafStream({ inFlight: 3 });
    const keys = [0, 1, 2, 3, 4].map(far);
    expect(s.update(want(...keys)).ask).toEqual(keys.slice(0, 3));
  });

  it('asks nothing new while they fly', () => {
    const s = createLeafStream({ inFlight: 3 });
    const leaves = want(far(0), far(1));
    for (const k of s.update(leaves).ask) s.began(k, s.gen);
    expect(s.update(leaves).ask).toEqual([]);
  });

  it('loads what comes back in time', () => {
    const s = createLeafStream();
    const leaves = want(far(0));
    s.update(leaves);
    s.began(far(0), s.gen);
    expect(s.done(far(0), s.gen)).toBe(true);
    expect(s.loaded.has(far(0))).toBe(true);
    expect(s.flying.size).toBe(0);
  });

  it('refuses an older generation', () => {
    const s = createLeafStream();
    s.update(want(far(0)));
    s.began(far(0), s.gen);
    const old = s.gen;
    s.reset();
    expect(s.done(far(0), old)).toBe(false);
    expect(s.loaded.size).toBe(0);
  });

  it('drops a leaf wanted by nothing on the keep-th update, not before', () => {
    const s = createLeafStream({ keep: 2 });
    settle(s, want(far(0)));
    const elsewhere = want(far(9));
    expect(s.update(elsewhere).drop).toEqual([]);
    expect(s.update(elsewhere).drop).toEqual([far(0)]);
    expect(s.loaded.has(far(0))).toBe(false);
  });

  it('cancels a flying leaf no longer wanted, and refuses its answer', () => {
    const s = createLeafStream();
    s.update(want(far(0)));
    s.began(far(0), s.gen);
    expect(s.update(want(far(1))).cancel).toEqual([far(0)]);
    expect(s.done(far(0), s.gen)).toBe(false);
    expect(s.loaded.has(far(0))).toBe(false);
  });

  it('lets a failed leaf be asked again', () => {
    const s = createLeafStream();
    const leaves = want(far(0));
    s.update(leaves);
    s.began(far(0), s.gen);
    s.failed(far(0), s.gen);
    expect(s.update(leaves).ask).toEqual([far(0)]);
  });

  it('resets: a new gen, nothing loaded or flying', () => {
    const s = createLeafStream();
    settle(s, want(far(0), far(1)));
    s.update(want(far(2)));
    s.began(far(2), s.gen);
    const gen = s.gen;
    const out = s.reset();
    expect(s.gen).toBe(gen + 1);
    expect(s.loaded.size).toBe(0);
    expect(s.flying.size).toBe(0);
    expect(out.drop.sort()).toEqual([far(0), far(1)].sort());
    expect(out.cancel).toEqual([far(2)]);
  });

  describe('a split, with no hole and no double', () => {
    const parent = keyOf(4, 2, 3);
    const children = kids(4, 2, 3);

    it('keeps the parent drawn until all four children are in, then swaps', () => {
      const s = createLeafStream({ keep: 2, inFlight: 6 });
      settle(s, want(parent));
      const split = want(...children);
      const { ask } = s.update(split);
      expect(ask).toEqual(children);
      for (const k of ask) s.began(k, s.gen);
      for (const k of children.slice(0, 3)) s.done(k, s.gen);
      // three in: the parent still covers them, they wait unseen
      for (let i = 0; i < 4; i++) expect(s.update(split).drop).toEqual([]);
      expect(s.shows(parent)).toBe(true);
      for (const k of children.slice(0, 3)) expect(s.shows(k)).toBe(false);
      s.done(children[3], s.gen);
      expect(s.update(split).drop).toEqual([parent]);
      for (const k of children) expect(s.shows(k)).toBe(true);
    });

    it('keeps the children drawn until the parent is in, on a merge', () => {
      const s = createLeafStream({ keep: 2 });
      settle(s, want(...children));
      const merged = want(parent);
      const { ask } = s.update(merged);
      expect(ask).toEqual([parent]);
      s.began(parent, s.gen);
      for (let i = 0; i < 4; i++) expect(s.update(merged).drop).toEqual([]);
      s.done(parent, s.gen);
      expect(s.shows(parent)).toBe(false);
      expect(s.update(merged).drop.sort()).toEqual([...children].sort());
      expect(s.shows(parent)).toBe(true);
    });

    it('counts a partly loaded square as a hole when turning back to the coarser view', () => {
      const s = createLeafStream();
      settle(s, want(...children.slice(0, 3)));
      s.update(want(parent));
      expect(s.holes()).toEqual([parent]);
      settle(s, want(parent));
      expect(s.holes()).toEqual([]);
      expect([...s.loaded]).toEqual([parent]);
    });

    it('keeps just the parent visible on a second split before the first one finishes', () => {
      const s = createLeafStream({ inFlight: 8 });
      settle(s, want(parent));
      const [child, ...others] = children;
      for (const k of s.update(want(...children)).ask) s.began(k);
      s.done(child, s.gen);
      const finer = want(...kids(5, 4, 6), ...others);
      for (const k of s.update(finer).ask) s.began(k);
      const shown = () => [...s.loaded].filter(k => s.shows(k));
      expect(shown()).toEqual([parent]);
      for (const k of finer.keys()) {
        s.done(k, s.gen);
        expect(shown()).toEqual([parent]);
        s.update(finer);
        expect(s.holes()).toEqual([]);
      }
      expect(shown().sort()).toEqual([...finer.keys()].sort());
    });
  });

  describe('a leaf that keeps failing', () => {
    const parent = keyOf(4, 2, 3);
    const children = kids(4, 2, 3);

    it('is not asked again until a reset, and its parent stays drawn over it', () => {
      const s = createLeafStream({ keep: 1, inFlight: 6 });
      settle(s, want(parent));
      const split = want(...children);
      for (const k of s.update(split).ask) s.began(k, s.gen);
      for (const k of children.slice(0, 3)) s.done(k, s.gen);
      s.failed(children[3], s.gen);
      s.block(children[3]);
      for (let i = 0; i < 5; i++) {
        const { ask, drop } = s.update(split);
        expect(ask).toEqual([]);
        expect(drop).toEqual([]);
      }
      // the parent, never a hole: its children wait unseen
      expect(s.shows(parent)).toBe(true);
      for (const k of children.slice(0, 3)) expect(s.shows(k)).toBe(false);
      s.reset();
      expect(s.blocked.size).toBe(0);
      expect(s.update(split).ask).toContain(children[3]);
    });
  });
});

describe('ground no leaf has covered yet, covered coarse first', () => {
  const COVER = 3;
  const view = leavesFor(100, 100);
  const parse = (k) => k.split(':').map(Number);
  // (two keys' squares share ground)
  const share = (a, b) => {
    const [[d1, x1, z1], [d2, x2, z2]] = parse(a)[0] <= parse(b)[0] ? [parse(a), parse(b)] : [parse(b), parse(a)];
    const f = 2 ** (d2 - d1);
    return Math.floor(x2 / f) === x1 && Math.floor(z2 / f) === z1;
  };
  // answer every ask whose depth passes `take`, in the order asked, until none is left
  const answer = (s, take) => {
    for (let i = 0; i < 200; i++) {
      const { ask } = s.update(view);
      const go = ask.filter((k) => take(parse(k)[0]));
      for (const k of ask) s.began(k, s.gen);
      for (const k of ask) if (!go.includes(k)) s.failed(k, s.gen);
      for (const k of go) s.done(k, s.gen);
      if (!go.length) return;
    }
  };

  it('asks each square only once even when the ship’s ground comes through the cover pass', () => {
    const s = createLeafStream({ inFlight: 6, cover: COVER });
    const first = kids(COVER, -2, 1);
    const { ask } = s.update(want(...first, far(1), far(2)), { first });
    expect(ask.slice(0, first.length)).toEqual(first);
    expect(new Set(ask).size).toBe(6);
    expect(first.some(k => s.ahead.has(k))).toBe(false);
  });

  it('fills a missing quarter even if three children beat the cover and the fourth fails', () => {
    const s = createLeafStream({ cover: COVER });
    const parent = keyOf(COVER, -2, 1);
    const children = kids(COVER, -2, 1);
    const leaves = want(...children);
    for (const key of s.update(leaves).ask) s.began(key);
    for (const key of children.slice(0, 3)) s.done(key, s.gen);
    s.block(children[3]);
    expect(s.holes()).toEqual([children[3]]);
    expect(s.update(leaves).cancel).toEqual([]);
    expect(s.done(parent, s.gen)).toBe(true);
    expect([...s.loaded].filter(k => s.shows(k))).toEqual([parent]);
    expect(s.holes()).toEqual([]);
  });

  it('keeps a pending cover when the ship moves far enough to want that exact square', () => {
    const s = createLeafStream({ cover: COVER, inFlight: 1 });
    const parent = keyOf(COVER, 1, -2);
    expect(s.update(want(...kids(COVER, 1, -2))).ask).toEqual([parent]);
    s.began(parent);
    expect(s.covering.has(parent)).toBe(true);
    expect(s.update(want(parent))).toEqual({ ask: [], cancel: [], drop: [] });
    expect(s.covering.has(parent)).toBe(false);
    expect(s.done(parent, s.gen)).toBe(true);
    expect(s.shows(parent)).toBe(true);
    expect(s.holes()).toEqual([]);
  });

  it('refuses a late cover without disturbing its replacement, then cancels it over a new landing', () => {
    const s = createLeafStream({ cover: COVER });
    const children = kids(COVER, 1, -2);
    const leaves = want(...children);
    const [parent] = s.update(leaves).ask;
    const old = s.gen;
    s.began(parent);
    s.reset();
    for (const key of s.update(leaves).ask) s.began(key);
    expect(s.done(parent, old)).toBe(false);
    expect(s.covering.has(parent)).toBe(true);
    expect(s.ahead.has(parent)).toBe(true);
    expect(s.update(leaves, { first: [children[0]] }).cancel).toEqual([parent]);
    expect(s.done(parent, s.gen)).toBe(false);
    expect(s.done(children[0], s.gen)).toBe(true);
    expect(s.shows(children[0])).toBe(true);
  });

  it('asks the cover depth’s squares first on arrival, a handful for the whole view', () => {
    const s = createLeafStream({ inFlight: 64, cover: COVER });
    const { ask } = s.update(view);
    const covers = ask.filter((k) => parse(k)[0] === COVER && !view.has(k));
    expect(covers.length).toBeGreaterThan(0);
    expect(covers.length).toBeLessThanOrEqual(16);
    // (the covers lead: none of the wanted leaves finer than them is asked before them)
    const firstFine = ask.findIndex((k) => parse(k)[0] > COVER);
    expect(firstFine === -1 || ask.slice(firstFine).every((k) => !covers.includes(k))).toBe(true);
    // and with no cover, nothing but the wanted leaves
    expect(createLeafStream({ inFlight: 64 }).update(view).ask.every((k) => view.has(k))).toBe(true);
  });

  it('leaves no square of the view a hole once the coarse level is in, before any finer leaf is', () => {
    const s = createLeafStream({ inFlight: 64, cover: COVER });
    expect(s.holes().length).toBe(0); // (nothing wanted yet)
    s.update(view);
    expect(s.holes().length).toBe(view.size);
    // only the coarse level comes: the covers and the wanted leaves no finer than them
    answer(s, (d) => d <= COVER);
    expect([...s.loaded].every((k) => parse(k)[0] <= COVER)).toBe(true);
    expect(s.holes()).toEqual([]);
    // without the covers, the same coarse level leaves the fine ground round the ship a hole
    const bare = createLeafStream({ inFlight: 64 });
    answer(bare, (d) => d <= COVER);
    expect(bare.holes().length).toBeGreaterThan(0);
    expect(bare.holes().every((k) => parse(k)[0] > COVER)).toBe(true);
  });

  it('draws a cover as a stale parent: never with a leaf under it, gone once they are all in', () => {
    const s = createLeafStream({ inFlight: 64, cover: COVER });
    answer(s, (d) => d <= COVER);
    const covers = [...s.loaded].filter((k) => !view.has(k));
    expect(covers.length).toBeGreaterThan(0);
    // the fine leaves come one at a time: at every step no shown leaf shares ground with another, and no hole
    for (let i = 0; i < 400 && s.loaded.size < view.size + covers.length; i++) {
      const { ask, drop } = s.update(view);
      for (const k of drop) expect(s.loaded.has(k)).toBe(false);
      const shown = [...s.loaded].filter((k) => s.shows(k));
      for (let a = 0; a < shown.length; a++) for (let b = a + 1; b < shown.length; b++) expect(share(shown[a], shown[b]), `${shown[a]} ${shown[b]}`).toBe(false);
      expect(s.holes()).toEqual([]);
      const next = ask.find((k) => view.has(k));
      for (const k of ask) s.began(k, s.gen);
      for (const k of ask) if (k !== next) s.failed(k, s.gen);
      if (!next) break;
      s.done(next, s.gen);
    }
    // all in: the covers dropped, every wanted leaf shown
    s.update(view);
    s.update(view);
    expect(covers.every((k) => !s.loaded.has(k))).toBe(true);
    expect([...view.keys()].every((k) => s.shows(k))).toBe(true);
  });

  it('asks no cover where ground is already in, and refuses one its leaves beat', () => {
    const s = createLeafStream({ inFlight: 64 });
    settle(s, view);
    // now with covers on, over ground all in: nothing more to ask
    const c = createLeafStream({ inFlight: 64, cover: COVER });
    const first = c.update(view).ask;
    const cover = first.find((k) => !view.has(k));
    for (const k of first) c.began(k, c.gen);
    // the fine leaves under that cover all come first: the cover is cancelled, or refused if it comes
    for (const k of first) if (k !== cover && view.has(k)) c.done(k, c.gen);
    for (let i = 0; i < 50; i++) {
      const { ask } = c.update(view);
      for (const k of ask) c.began(k, c.gen);
      for (const k of ask) if (view.has(k)) c.done(k, c.gen);
      if (!ask.length) break;
    }
    expect(c.done(cover, c.gen)).toBe(false);
    expect(c.loaded.has(cover)).toBe(false);
    expect(c.update(view).ask).toEqual([]);
  });
});
