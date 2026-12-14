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
// drawn over it. Ask first for the ship's own leaves, then for temporary
// parents above any finer squares still partly bare. At most `covers` of
// these parents fly at once. They stay visible until their children arrive
// and take over together. An answer the children beat can be discarded.
//
// Pure: keys are quadtree.js's 'd:ix:iz'; the caller makes and frees meshes.
//
//   createLeafStream({ inFlight, keep, cover, covers }) → { update(leaves: Map, { first }?) → { ask,
//     drop, cancel }, began(key, gen), done(key, gen) → boolean,
//     failed(key, gen), block(key), shows(key) → boolean, holes() → wanted
//     keys with any ground still bare, reset() → { drop, cancel },
//     loaded: Set, flying: Map<key, gen>, blocked: Set, covering: Set, ahead: Set, gen }

const parse = (key) => key.split(':').map(Number);

// A key's ancestor at the shallower depth d.
const ancestorOf = ([d0, x, z], d) => {
  const f = 2 ** (d0 - d);
  return `${d}:${Math.floor(x / f)}:${Math.floor(z / f)}`;
};

export function createLeafStream({ inFlight = 6, keep = 2, cover = null, covers = 2 } = {}) {
  let wanted = new Map();
  const misses = new Map(); // a stale leaf over no wanted ground → updates so
  // The same ancestors serve every update and every visibility check.
  // Indexing the six levels avoids scanning the entire horizon per leaf.
  const paths = new Map();
  const parents = (key) => {
    let path = paths.get(key);
    if (!path) {
      const c = parse(key);
      path = Array.from({ length: c[0] }, (_, d) => ancestorOf(c, d));
      paths.set(key, path);
    }
    return path;
  };
  const stale = new Set();
  const nearParents = new Set();
  const area = new Map();
  const underStale = (key) => stale.size > 0 && parents(key).some((p) => stale.has(p));
  // Only the outermost fallback draws. Its contribution to each larger
  // square is exact, down to a single quarter of a missing parent.
  const indexStale = () => {
    area.clear();
    for (const key of stale) {
      if (underStale(key)) continue;
      const path = parents(key);
      let fraction = 1;
      for (let d = path.length - 1; d >= 0; d--) {
        fraction *= 0.25;
        area.set(path[d], (area.get(path[d]) ?? 0) + fraction);
      }
    }
  };
  // Wanted leaves never overlap, so any other ground over a wanted leaf
  // is either a stale ancestor or the old, finer ground being merged.
  const bare = (w) => !underStale(w) && (area.has(w) ? area.get(w) < 1 : !s.loaded.has(w));
  // A moving ship may now need its own ground under a pending cover.
  // Never hide it behind an answer from an earlier view.
  const coverNeeded = (key) => {
    if (nearParents.has(key)) return false;
    for (const w of wanted.keys()) if (parents(w).includes(key) && bare(w)) return true;
    return false;
  };
  // Ask once for each square with a gap in its finer ground.
  const coversWanted = () => {
    const out = [];
    const seen = new Set();
    // (the finest wanted leaves first: they lie round the ship, so the cover over it is asked first)
    for (const w of [...wanted.keys()].reverse()) {
      if (s.loaded.has(w)) continue;
      const path = parents(w);
      // (the cover depth's square, or where that would lie over the ship's own ground, asked first, the
      // finest square over this leaf that doesn't: a cover over it would hide it when it came)
      let key = null;
      for (let d = cover; d < path.length; d++) {
        if (!nearParents.has(path[d])) {
          key = path[d];
          break;
        }
      }
      // (none: every square over it lies over the ship's own ground, so the leaf itself comes early)
      if (!key) {
        if (!s.flying.has(w) && !s.blocked.has(w) && !seen.has(w)) out.push(w);
        seen.add(w);
        continue;
      }
      if (seen.has(key) || !bare(w)) continue;
      seen.add(key);
      if (s.loaded.has(key) || s.flying.has(key) || s.blocked.has(key)) continue;
      out.push(key);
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
      nearParents.clear();
      for (const key of first ?? []) for (const p of parents(key)) nearParents.add(p);
      const drop = [];
      stale.clear();
      for (const key of s.loaded) {
        if (!wanted.has(key)) stale.add(key);
        else misses.delete(key);
      }
      const branches = new Set(), waiting = new Set();
      if (stale.size) {
        for (const w of wanted.keys()) {
          const missing = !s.loaded.has(w);
          for (const p of parents(w)) {
            branches.add(p);
            if (missing) waiting.add(p);
          }
        }
      }
      for (const key of stale) {
        const larger = parents(key).find((p) => wanted.has(p));
        if (waiting.has(key) || (larger && !s.loaded.has(larger))) {
          misses.delete(key);
          continue;
        }
        const n = larger || branches.has(key) ? keep : (misses.get(key) ?? 0) + 1;
        if (n >= keep) {
          drop.push(key);
          misses.delete(key);
          s.loaded.delete(key);
          stale.delete(key);
        } else misses.set(key, n);
      }
      indexStale();
      const cancel = [];
      for (const key of s.flying.keys()) if (!wanted.has(key) && !s.covering.has(key)) cancel.push(key);
      for (const key of s.covering) {
        // A cover carries the same grid as a regular leaf at its depth.
        // If the view now wants this very square, keep the worker's job.
        if (wanted.has(key)) s.covering.delete(key);
        else if (!coverNeeded(key)) cancel.push(key);
      }
      for (const key of cancel) {
        s.flying.delete(key);
        s.covering.delete(key);
        s.ahead.delete(key);
      }
      const ask = [];
      const room = Math.max(0, inFlight - s.flying.size);
      // (`first`: the ground under the ship, asked ahead of everything, so neither the covers nor the far
      // ground keep the player waiting on what they stand over)
      const asking = (key) => wanted.has(key) && !s.loaded.has(key) && !s.flying.has(key) && !s.blocked.has(key) && !ask.includes(key);
      for (const key of first ?? []) {
        if (ask.length >= room) break;
        if (asking(key)) ask.push(key);
      }
      // the covers first, where a cover-depth square is still partly bare
      // (at most `covers` of them flying at once, so a slot is always left for the fine ground)
      if (cover !== null && room > ask.length && covers > s.covering.size) {
        const free = Math.min(room, ask.length + covers - s.covering.size);
        for (const key of coversWanted()) {
          if (ask.length >= free) break;
          if (ask.includes(key)) continue;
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
      if (paths.size > 4096) paths.clear();
      return { ask, drop, cancel };
    },

    began(key, gen = s.gen) {
      s.flying.set(key, gen);
      // (one not wanted is a cover: update asks for none other)
      if (!wanted.has(key)) s.covering.add(key);
    },

    done(key, gen) {
      if (s.flying.get(key) !== gen || gen !== s.gen) return false;
      s.ahead.delete(key);
      s.flying.delete(key);
      // (a cover: loaded, not wanted, while a wanted leaf under it is still out)
      if (s.covering.delete(key)) {
        if (!coverNeeded(key)) return false;
        s.loaded.add(key);
        stale.add(key);
        indexStale();
        return true;
      }
      if (!wanted.has(key)) return false;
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
      s.ahead.delete(key);
    },

    // A second split can turn a waiting child stale before its siblings
    // arrive. Only the outermost fallback may draw that ground.
    shows(key) {
      return s.loaded.has(key) && !underStale(key) && !area.has(key);
    },

    // A partial merge still leaves a gap until the whole square is in.
    holes() {
      return [...wanted.keys()].filter(bare);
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
      stale.clear();
      nearParents.clear();
      area.clear();
      s.gen++;
      return { drop, cancel };
    },
  };
  return s;
}
