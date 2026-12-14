// The Maw eats what it passes over (the owner, 2026-12-08: black holes moving
// and eating worlds, "the Maw roams too"). It roams out over the generated
// universe (deep.js's mawAt), and a generated star, planet or moon, a thing
// of the lattice or a list's, a rogue world or a gargantuan it has
// passed within EAT.tear of in the last EAT.wake seconds is torn up: gone,
// not drawn and not solid, as a world the planet powers have destroyed is
// (expanse/scene/near.js's and discs.js's `disturb`). Nothing is deleted:
// the generator still makes every row, and links still hold them
// (expanse/shared/links.test.js); once the Maw has gone on by EAT.wake, what
// it tore up is there again, re-formed. It is the same for every pilot, on
// the worlds' clock (worldsNow.js), as where it is drawn.
//
// Pure (no three.js), tested in Node.
//
// EAT = { tear, wake, step }: how near its path a body is torn up (its disk,
//   twelve shadows), for how long after it passes (a day), and how often
//   along the path it is sampled (each sample at most a few hundred units on)
// createMawEats({ at = mawAt, now = worldsTime }) → {
//   eaten([x, y, z]) → whether a body there is torn up now
//   wrap(disturb) → a `disturb` for the expanse: `disturb`'s answer, and GONE (2) besides for a world
//     the Maw has torn up, or whose star it has; star(system) `{ heat: 0, gone: true }` for a star it has;
//     eaten(at, row) for a thing, a rogue, a wonder or a gargantuan there (expanse.js's and discs.js's;
//     with its row, expanse.js's near things', its tearing is watched as a world's is).
//     Every other member of `disturb` is passed through (null: the Maw alone)
//   path() → [[x, y, z], …]: where it has been in the last EAT.wake, a sample every EAT.step, oldest
//     first, ending where it is now (a copy: the nav map draws its wake by it, chart/wake.js)
//   until([x, y, z]) → seconds on the worlds' clock till a body there is out of its wake and re-formed,
//     by the newest stretch of the path within EAT.tear of it; 0 for one it hasn't torn up
//   tears() → [{ id, at, r, torn, kind }]: the built worlds, the near stars and the near things its tear
//     has reached (torn) or its wake has left (not) since last asked, as `wrap`'s place, star and eaten
//     saw them (kind 'world', 'star' or 'thing'; r a world's radius, a star's size, a thing's reach; a
//     star's `name` too, its system's, when it has one): one
//     array, emptied by the next call. A first sight says nothing (one built already torn up was torn
//     before you came); one not seen for a minute is forgotten (universe/cataclysm/play.js's tear plays it)
// }

import { mawAt as roamAt } from './deep';
import { worldsTime } from './worldsNow';

export const EAT = Object.freeze({ tear: 2160, wake: 86400, step: 600 });
const GONE = 2;
const CELL = EAT.tear / 2;
const FORGET = 60; // (seconds on the worlds' clock a world unseen is remembered: it's out of the near systems) // (the index's cell: a point near the path asks the segments within a tear and a half of it)

export function createMawEats({ at = roamAt, now = worldsTime } = {}) {
  let key = null;
  let first = 0; // (the step of the path's first sample: pts[i] was where it was at (first + i) * EAT.step)
  const pts = []; // ([x, y, z], oldest first, ending where it is now)
  const here = [0, 0, 0];
  let reach = 0; // (how far from where it is now the path ever goes, plus its tear)
  const sample = (t) => {
    const k = Math.floor(t / EAT.step);
    const fresh = key !== k;
    at(t, here);
    if (fresh) {
      key = k;
      pts.length = 0;
      first = Math.floor((t - EAT.wake) / EAT.step) + 1;
      for (let s = first; s <= k; s++) pts.push(at(s * EAT.step, [0, 0, 0]));
      pts.push([0, 0, 0]);
      index();
    }
    const last = pts[pts.length - 1];
    last[0] = here[0];
    last[1] = here[1];
    last[2] = here[2];
    reach = 0;
    for (const p of pts) reach = Math.max(reach, Math.hypot(p[0] - here[0], p[1] - here[1], p[2] - here[2]));
    reach += EAT.tear;
  };
  // (the path's segments but its last, which ends where it is now, by the cells (CELL) their
  // tear's box covers: so a point asks only the few near it, and one far from the path none, as a
  // sky full of discs asks every frame. A cell's key is a hash: two cells on one list ask more, never less)
  const cells = new Map();
  const cellKey = (ix, iy, iz) => (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(iz, 83492791)) | 0;
  const index = () => {
    cells.clear();
    const T = EAT.tear;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const lo = [0, 1, 2].map((j) => Math.floor((Math.min(a[j], b[j]) - T) / CELL));
      const hi = [0, 1, 2].map((j) => Math.floor((Math.max(a[j], b[j]) + T) / CELL));
      for (let ix = lo[0]; ix <= hi[0]; ix++)
        for (let iy = lo[1]; iy <= hi[1]; iy++)
          for (let iz = lo[2]; iz <= hi[2]; iz++) {
            const c = cellKey(ix, iy, iz);
            const list = cells.get(c);
            if (!list) cells.set(c, [i]);
            else if (list[list.length - 1] !== i) list.push(i);
          }
    }
  };
  let sampledAt = NaN;
  const ready = () => {
    const t = now();
    if (t !== sampledAt) sample(t), (sampledAt = t);
    return t;
  };
  // (how far `p` is from the segment a … b, squared)
  const segment2 = (p, a, b) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = p[0] - a[0];
    const vy = p[1] - a[1];
    const vz = p[2] - a[2];
    const uu = ux * ux + uy * uy + uz * uz;
    const k = uu > 0 ? Math.max(0, Math.min(1, (vx * ux + vy * uy + vz * uz) / uu)) : 0;
    const dx = vx - ux * k;
    const dy = vy - uy * k;
    const dz = vz - uz * k;
    return dx * dx + dy * dy + dz * dz;
  };
  const eaten = (p) => {
    if (!p) return false;
    ready();
    const dx = p[0] - here[0];
    const dy = p[1] - here[1];
    const dz = p[2] - here[2];
    if (dx * dx + dy * dy + dz * dz > reach * reach) return false;
    const r2 = EAT.tear * EAT.tear;
    const n = pts.length;
    if (n === 1) return segment2(p, pts[0], pts[0]) <= r2;
    if (segment2(p, pts[n - 2], pts[n - 1]) <= r2) return true;
    const list = cells.get(cellKey(Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL)));
    if (list) for (const i of list) if (segment2(p, pts[i - 1], pts[i]) <= r2) return true;
    return false;
  };
  const path = () => {
    ready();
    return pts.map((p) => [p[0], p[1], p[2]]);
  };
  const until = (p) => {
    if (!eaten(p)) return 0;
    const t = ready();
    const r2 = EAT.tear * EAT.tear;
    const n = pts.length;
    // (the newest stretch that has it, which goes out of the wake by its start: pts[i - 1] was passed at
    // (first + i - 1) * step; a lone sample is where it is now)
    if (n === 1) return EAT.wake;
    for (let i = n - 1; i >= 1; i--) {
      if (segment2(p, pts[i - 1], pts[i]) <= r2) return Math.max(0, (first + i - 1) * EAT.step + EAT.wake - t);
    }
    return 0;
  };
  const starOf = (system) => system?.at ?? null;
  // (each built world's torn state as place last saw it, by id: { torn, seen }; and what changed since tears())
  const seenTorn = new Map();
  const changed = [];
  const out2 = [];
  let forgetAt = -Infinity;
  const note = (row, pos, torn, r = row?.radius ?? 1, kind = 'world', name = null) => {
    const id = row?.id;
    if (id == null || !pos) return;
    const t = now();
    const was = seenTorn.get(id);
    if (!was) seenTorn.set(id, { torn, seen: t });
    else {
      if (was.torn !== torn) changed.push(name ? { id, at: [pos[0], pos[1], pos[2]], r, torn, kind, name } : { id, at: [pos[0], pos[1], pos[2]], r, torn, kind });
      was.torn = torn;
      was.seen = t;
    }
    if (t - forgetAt > FORGET) {
      forgetAt = t;
      for (const [k, v] of seenTorn) if (t - v.seen > FORGET) seenTorn.delete(k);
    }
  };
  const tears = () => {
    out2.length = 0;
    for (const e of changed) out2.push(e);
    changed.length = 0;
    return out2;
  };
  const wrap = (disturb = null) => {
    const out = Object.create(disturb ?? null);
    out.place = (row, planet, system, pos, t) => {
      const was = disturb?.place ? disturb.place(row, planet, system, pos, t) : 0;
      // (gone by the planet powers: not the Maw's, and its tearing is not watched)
      if (was === GONE) return was;
      const torn = eaten(pos) || eaten(starOf(system));
      note(row, pos, torn);
      return torn ? GONE : was;
    };
    out.star = (system) => {
      const was = disturb?.star ? disturb.star(system) : null;
      if (was?.gone) return was;
      const torn = eaten(starOf(system));
      note(system, starOf(system), torn, system?.star?.size ?? 1, 'star', system?.name ?? null);
      return torn ? { heat: 0, gone: true } : was;
    };
    out.eaten = (at, row = null) => {
      if (disturb?.eaten?.(at)) return true;
      const torn = eaten(at);
      if (row) note(row, at, torn, row.reach ?? row.size ?? 1, 'thing');
      return torn;
    };
    return out;
  };
  return { eaten, wrap, tears, path, until };
}
