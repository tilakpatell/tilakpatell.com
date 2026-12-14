// The bookkeeping for the flight's quadtree leaves, as chunkGrid.js keeps it
// for square cells: which leaves to ask for (in the Map's order, coarse to
// fine, up to `inFlight` at once), which to cancel (flying, no longer
// wanted), which to drop, and a generation so a late answer is refused.
//
// What it adds: a leaf no longer wanted is never dropped while a wanted leaf
// over the same ground is still on its way, and a wanted leaf is not shown
// while a stale one still covers its ground. So when a leaf splits the parent
// stays drawn until all four children are in and they swap in one frame (no
// hole), and the two never draw the same ground at once (no double, the
// depth fight the spec's decision 2 refuses). A stale leaf over no wanted
// ground goes after `keep` updates. A leaf that keeps failing is `block`ed:
// never asked again until a reset, and since it never comes in, the coarser
// leaf over its ground stays drawn instead of a hole.
//
// With `cover` (a depth), ground nothing has ever covered is covered coarse
// first. On arrival, or after a jump, a wanted leaf whose square no loaded
// leaf has drawn would be a hole until it came, with nothing stale to keep
// drawn over it; so where a whole square at the cover depth has nothing
// loaded under or over it, and a wanted leaf finer than it is in it, that
// square's own leaf is asked first, ahead of the wanted ones. When it comes it
// is loaded but not wanted (`covers` of them flying at most, the one over the
// ship first, after `first`: the wanted leaves under the ship, asked ahead of all): a stale parent by the rules above, drawn until
// every wanted leaf under it is in, then dropped. One no longer needed (its
// wanted leaves all in first) is cancelled, or refused when it comes.
//
// Pure: keys are quadtree.js's 'd:ix:iz'; the caller makes and frees meshes.
//
//   createLeafStream({ inFlight, keep, cover, covers }) → { update(leaves: Map, { first }?) → { ask,
//     drop, cancel }, began(key, gen), done(key, gen) → boolean,
//     failed(key, gen), block(key), shows(key) → boolean, holes() → wanted
//     keys with no shown leaf over their ground, reset() → { drop, cancel },
//     loaded: Set, flying: Map<key, gen>, blocked: Set, covering: Set, ahead: Set, gen }

const parse = (key) => key.split(':').map(Number);

// two leaves' squares share ground when the finer one's ancestor at the
// coarser depth is the coarser one
const overlaps = ([d1, x1, z1], [d2, x2, z2]) => {
  if (d1 > d2) return overlaps([d2, x2, z2], [d1, x1, z1]);
  const f = 2 ** (d2 - d1);
  return Math.floor(x2 / f) === x1 && Math.floor(z2 / f) === z1;
};

// a key's ancestor at depth d (itself at or above it)
const ancestorOf = ([d0, x, z], d) => {
  if (d0 <= d) return null;
  const f = 2 ** (d0 - d);
  return `${d}:${Math.floor(x / f)}:${Math.floor(z / f)}`;
};

export function createLeafStream({ inFlight = 6, keep = 2, cover = null, covers = 2 } = {}) {
  let wanted = new Map();
  const misses = new Map(); // a stale leaf over no wanted ground → updates so
  const cells = new Map(); // key → parsed, for the keys it has seen
  const cell = (key) => {
    let c = cells.get(key);
    if (!c) cells.set(key, (c = parse(key)));
    return c;
  };
  // the loaded leaves no longer wanted, as of the last update (done only
  // ever loads a wanted one, so it holds until the next)
  let stale = [];
  // a cover is needed while a wanted leaf finer than it, under it, is not in
  const coverNeeded = (key) => {
    const c = cell(key);
    for (const w of wanted.keys()) {
      const cw = cell(w);
      if (cw[0] > c[0] && overlaps(c, cw) && !s.loaded.has(w)) return true;
    }
    return false;
  };
  // whether any leaf is in under or over a square (a cover over it would hide it until all its siblings came)
  const drawnUnder = (key) => {
    const c = cell(key);
    for (const l of s.loaded) if (l !== key && overlaps(c, cell(l))) return true;
    return false;
  };
  let firstKeys = [];
  // the cover-depth squares to ask for: a wanted leaf finer than the cover depth is out in each,
  // and nothing loaded, flying or blocked under or over it
  const coversWanted = () => {
    const out = [];
    const seen = new Set();
    // (the finest wanted leaves first: they lie round the ship, so the cover over it is asked first)
    for (const w of [...wanted.keys()].reverse()) {
      if (s.loaded.has(w)) continue;
      const cw = cell(w);
      // (the cover depth's square, or where that would lie over the ship's own ground, asked first, the
      // finest square over this leaf that doesn't: a cover over it would hide it when it came)
      let key = null;
      for (let d = cover; d < cw[0]; d++) {
        const k = ancestorOf(cw, d);
        if (!firstKeys.some((f) => overlaps(cell(k), cell(f)))) {
          key = k;
          break;
        }
      }
      // (none: every square over it lies over the ship's own ground, so the leaf itself comes early)
      if (!key) {
        if (!s.flying.has(w) && !s.blocked.has(w) && !seen.has(w)) out.push(w);
        seen.add(w);
        continue;
      }
      if (seen.has(key)) continue;
      seen.add(key);
      if (s.loaded.has(key) || s.flying.has(key) || s.blocked.has(key)) continue;
      if (!drawnUnder(key)) out.push(key);
    }
    return out;
  };

  const s = {
    loaded: new Set(),
    flying: new Map(),
    blocked: new Set(),
    // the covers asked for and not yet in
    covering: new Set(),
    // what the cover pass asked for (the covers, and a leaf no cover could stand over): ahead in a pool
    ahead: new Set(),
    gen: 0,

    update(leaves, { first = null } = {}) {
      wanted = leaves;
      firstKeys = first ?? [];
      const cancel = [];
      for (const key of s.flying.keys()) if (!wanted.has(key) && !s.covering.has(key)) cancel.push(key);
      // (a cover still wanted while a wanted leaf under it is out; else cancelled)
      for (const key of s.covering) if (!coverNeeded(key)) cancel.push(key);
      for (const key of cancel) {
        s.flying.delete(key);
        s.covering.delete(key);
        s.ahead.delete(key);
      }

      const drop = [];
      for (const key of [...s.loaded].filter((k) => !wanted.has(k))) {
        const c = cell(key);
        let over = 0;
        let waiting = false;
        for (const w of wanted.keys()) {
          if (!overlaps(c, cell(w))) continue;
          over++;
          if (!s.loaded.has(w)) {
            waiting = true;
            break;
          }
        }
        if (waiting) {
          misses.delete(key);
          continue;
        }
        const n = over ? keep : (misses.get(key) ?? 0) + 1;
        if (n >= keep) {
          drop.push(key);
          misses.delete(key);
          s.loaded.delete(key);
        } else misses.set(key, n);
      }

      stale = [...s.loaded].filter((k) => !wanted.has(k));
      const ask = [];
      const room = Math.max(0, inFlight - s.flying.size);
      // (`first`: the ground under the ship, asked ahead of everything, so neither the covers nor the far
      // ground keep the player waiting on what they stand over)
      const asking = (key) => wanted.has(key) && !s.loaded.has(key) && !s.flying.has(key) && !s.blocked.has(key) && !ask.includes(key);
      for (const key of first ?? []) {
        if (ask.length >= room) break;
        if (asking(key)) ask.push(key);
      }
      // the covers first, where a cover-depth square has nothing loaded under or over it
      // (at most `covers` of them flying at once, so a slot is always left for the fine ground)
      if (cover !== null && room > 0) {
        const free = Math.min(room, ask.length + covers - s.covering.size);
        for (const key of coversWanted()) {
          if (ask.length >= free) break;
          ask.push(key);
          s.ahead.add(key);
        }
      }
      if (room > ask.length) {
        for (const key of wanted.keys()) {
          if (!asking(key)) continue;
          ask.push(key);
          if (ask.length >= room) break;
        }
      }
      // keys of leaves long gone needn't stay parsed
      if (cells.size > 4096) cells.clear();
      return { ask, drop, cancel };
    },

    began(key, gen = s.gen) {
      s.flying.set(key, gen);
      // (one not wanted is a cover: update asks for none other)
      if (!wanted.has(key)) s.covering.add(key);
    },

    done(key, gen) {
      s.ahead.delete(key);
      const ours = s.flying.get(key) === gen;
      if (ours) s.flying.delete(key);
      // (a cover: loaded, not wanted, while a wanted leaf under it is still out)
      if (s.covering.delete(key)) {
        if (!ours || gen !== s.gen || !coverNeeded(key) || drawnUnder(key)) return false;
        s.loaded.add(key);
        stale = [...stale, key];
        return true;
      }
      if (!ours || gen !== s.gen || !wanted.has(key)) return false;
      s.loaded.add(key);
      return true;
    },

    failed(key, gen) {
      if (gen === undefined || s.flying.get(key) === gen) {
        s.flying.delete(key);
        s.covering.delete(key);
        s.ahead.delete(key);
      }
    },

    block(key) {
      s.blocked.add(key);
      s.flying.delete(key);
      s.covering.delete(key);
    },

    // a loaded leaf is drawn unless it is wanted and a stale leaf still
    // covers its ground (that one is drawn until this one's siblings are in)
    shows(key) {
      if (!s.loaded.has(key)) return false;
      if (!wanted.has(key)) return true;
      const c = cell(key);
      for (const k of stale) if (overlaps(c, cell(k))) return false;
      return true;
    },

    // the wanted leaves no shown leaf draws the ground of: holes, until they come
    holes() {
      const shown = [...s.loaded].filter((k) => s.shows(k)).map(cell);
      return [...wanted.keys()].filter((w) => {
        const c = cell(w);
        return !shown.some((h) => overlaps(c, h));
      });
    },

    reset() {
      const drop = [...s.loaded];
      const cancel = [...s.flying.keys()];
      s.loaded.clear();
      s.flying.clear();
      s.covering.clear();
      s.ahead.clear();
      misses.clear();
      s.blocked.clear();
      stale = [];
      s.gen++;
      return { drop, cancel };
    },
  };
  return s;
}
