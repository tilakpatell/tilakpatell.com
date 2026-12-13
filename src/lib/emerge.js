// The way out of a great portal, told to the page it opens on. A crossing
// (hyperspace3d/crossing.js’s four: into the galaxy, the galaxy’s gate home,
// into the Curve, Rick’s portal home) is one cutscene across two pages: the
// overlay rides it while the next page is made under its cover, and that
// page plays its end, the ship coming out of its portal nose first with the
// camera swinging round behind it. The page must not begin before the
// overlay opens onto it, nor wait once it has.
//
// So the overlay says, as a crossing starts, which it is (expectEmerge); the
// page, placing its ship under the cover, takes it (takeEmerge: once, so a
// later visit isn’t mistaken for it) and holds its ship at its portal until
// the overlay says its way out has begun (emerge). A word that never comes
// (an overlay that failed or was stopped says it as it goes; one that
// didn’t) is given anyway `most` ms after the crossing began or, where the
// overlay says when it last drew (`lastFrame`: hyperspace3d/scene.js does for
// every crossing), after its last drawn frame. Pure: no three.js and no React, the overlay and the
// pages meet here as they do in lib/jumpShip.js.
//
// expectEmerge(name, { most, lastFrame }) → undo     (the overlay, as a crossing starts)
// takeEmerge(names) → { name, onOut(fn) → unhear, tell(where) } | null
//   (the page: `names` the crossings it can be come into by, one or a list;
//   onOut calls fn as the way out begins, at once if it already has; tell
//   says where its ship will come out, for an overlay that flies there first)
// emerge()                                (the overlay: its way out has begun)
// emergeWhere(name) → what the page told, while that crossing is the one
//   under way, or null (for an overlay that flies to where the ship comes
//   out; none asks now that the gate drops out of hyperspace onto the page)

export const EMERGE_MOST = 30000; // ms to release an abandoned crossing

let pending = null;

const out = (p) => {
  if (!p || p.out) return;
  p.out = true;
  clearTimeout(p.timer);
  const fns = [...p.fns];
  p.fns.clear();
  for (const fn of fns) {
    try {
      fn();
    } catch (err) {
      if (import.meta.env?.DEV) console.error('[emerge]', err);
    }
  }
};

export function expectEmerge(name, { most = EMERGE_MOST, lastFrame } = {}) {
  if (pending) out(pending); // (one before it, never heard out: let its page go)
  const p = { name, out: false, taken: false, fns: new Set(), timer: 0, where: null };
  // Check the most recent draw only when the timeout fires. A smooth ride arms one timer.
  const check = () => {
    const drawn = lastFrame?.();
    const remaining = Number.isFinite(drawn) ? most - (performance.now() - drawn) : 0;
    if (remaining > 0) p.timer = setTimeout(check, remaining);
    else out(p);
  };
  p.timer = setTimeout(check, most);
  pending = p;
  return () => {
    out(p);
    if (pending === p) pending = null;
  };
}

export function takeEmerge(names) {
  const p = pending;
  const list = Array.isArray(names) ? names : [names];
  if (!p || p.taken || !list.includes(p.name)) return null;
  p.taken = true;
  return {
    name: p.name,
    onOut(fn) {
      if (typeof fn !== 'function') return () => {};
      if (p.out) {
        fn();
        return () => {};
      }
      p.fns.add(fn);
      return () => p.fns.delete(fn);
    },
    tell(where) {
      p.where = where ?? null;
    },
  };
}

export function emergeWhere(name) {
  return pending && pending.name === name ? pending.where : null;
}

export function emerge() {
  out(pending);
}
