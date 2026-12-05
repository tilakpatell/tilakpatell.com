// Ambient population: how everyone who isn't anyone comes and goes, and
// what they do when something happens near them. After the open worlds'
// population systems (the research: docs/research/2026-12-05-ambient-
// population-and-spawning.md): GTA V fills the world round the camera, not
// round the player, makes nothing and removes nothing where it can be seen,
// keeps a list of "shocking events" (a shot, a blast, a crash), each with a
// kind, a place, a reach and a life, that the people near react to by their
// own temperament (a driver's ability and aggressiveness, 0 to 1) and that
// keeps new arrivals away from it while it lasts; and thins out a model
// that's already about. Assassin's Creed Unity's crowd recycles a figure
// out of sight rather than make one in it. Pure, plain numbers, no three.js.
//
//   seen(at, radius, view) → the pixels across that a ball at `at` is drawn,
//     0 out of the view (a cone round the frustum's corners, so a little
//     generous: it errs on the side of seen), Infinity with the eye inside it
//     view: { at: {x,y,z}, dir: {x,y,z} (unit), tan (of half the vertical
//     field of view), aspect, px (the view's height in pixels) }
//   unseen(at, radius, view, { px = 2 }) → whether something there could
//     appear or vanish unremarked: out of view, or drawn under `px`; with no
//     view, always
//   hideAlong(from, dir, [lo, hi], radius, view, { px }) → the least distance
//     in lo…hi along the ray from `from` (dir: unit) at which a ball is
//     unseen: where something should start its way in from; null when
//     nowhere in reach is; lo with no view
//   SHOCK: the kinds, each { reach, last, hold, fear, gawk, block, leaves? }
//   createShocks({ most }) → { add(kind, at, { t, size }), step(t),
//     fear(at, t, out?) → { fear, gawk, from, kind } (the strongest felt at
//     `at`: 0…1 each), blocked(at, t) → bool, list }
//   temperament(rand) → { nerve, curiosity, skill } (0…1 each)
//   react(temper, felt, { civil }) → { mode: 'flee' | 'gawk' | 'hold', run, slow }
//   dodge(off, at, from, run, dt, { reach, solids, ease, most }) → off (an
//     offset from its way, eased toward `reach` × `run` away from `from` and
//     back to nothing once `run` is 0, never moving more than `most` a
//     second, kept out of `solids`: [{ at, r }])
//   varied(list, weightOf, about, rand, { fade }) → one of `list`, by
//     weight, each thinned by `fade` for every one of it already `about`

import { clamp } from './vec';

const ax = (p, i) => (Array.isArray(p) ? p[i] : i === 0 ? p.x : i === 1 ? p.y : p.z);

export function seen(at, radius, view) {
  const dx = at.x - view.at.x;
  const dy = at.y - view.at.y;
  const dz = at.z - view.at.z;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 <= radius * radius) return Infinity;
  const z = dx * view.dir.x + dy * view.dir.y + dz * view.dir.z; // (how far ahead of the eye)
  if (z <= -radius) return 0;
  // (the cone round the frustum's corners, widened by the ball's own angle)
  const wide = view.tan * Math.hypot(1, view.aspect);
  const side = Math.sqrt(Math.max(0, d2 - z * z));
  if (side > z * wide + radius * Math.hypot(1, wide)) return 0;
  return z <= radius ? Infinity : (radius * view.px) / (z * view.tan);
}

const NO_OPTS = {};
export function unseen(at, radius, view, { px = 2 } = NO_OPTS) {
  return !view || seen(at, radius, view) < px;
}

// (a scan in steps, then halved down to the edge between the last point
// seen and the first not: a ray needn't leave the view only once)
const P = { x: 0, y: 0, z: 0 };
export function hideAlong(from, dir, [lo, hi], radius, view, { px = 2, steps = 16 } = NO_OPTS) {
  if (!view) return lo;
  const hidden = (d) => {
    P.x = from.x + dir.x * d;
    P.y = from.y + dir.y * d;
    P.z = from.z + dir.z * d;
    return unseen(P, radius, view, { px });
  };
  if (hidden(lo)) return lo;
  const step = (hi - lo) / steps;
  for (let i = 1; i <= steps; i++) {
    const d = lo + step * i;
    if (!hidden(d)) continue;
    let a = d - step;
    let b = d;
    for (let k = 0; k < 8; k++) {
      const m = (a + b) / 2;
      if (hidden(m)) b = m;
      else a = m;
    }
    return b;
  }
  return null;
}

// What happens, and how it is felt. reach: how far off it's felt (map
// units, at size 1); last: seconds it's felt for, held at full over the
// first `hold` of that and fading over the rest; fear: how frightening at
// its heart; gawk: how much it draws a look; block: how near it nobody new
// arrives while it lasts; leaves: what it leaves behind when it goes off.
// (GTA V's shocking events have the same shape: a kind, a priority, a
// visual and an audio range, a lifetime, and an area round it blocked to
// new arrivals.)
export const SHOCK = Object.freeze({
  shots: Object.freeze({ reach: 45, last: 3, hold: 0.4, fear: 0.6, gawk: 0, block: 30 }),
  blast: Object.freeze({ reach: 70, last: 8, hold: 0.4, fear: 1, gawk: 0, block: 50, leaves: 'wreck' }),
  wreck: Object.freeze({ reach: 40, last: 20, hold: 0.5, fear: 0, gawk: 1, block: 0 }),
});
const MERGE = 0.3; // (a new one of a kind this near an old one, of its reach, is the old one kept fresh)

// a blast's size widens it: a fighter's is the least, a capital ship's three times a freighter's
const widen = (size) => (size == null ? 1 : clamp(Math.sqrt(size), 0.7, 3));

export function createShocks({ most = 16 } = NO_OPTS) {
  const list = [];
  const left = (s, t) => {
    const age = t - s.t;
    const kind = SHOCK[s.kind];
    if (age < 0 || age > kind.last) return 0;
    const held = kind.last * kind.hold;
    return age <= held ? 1 : 1 - (age - held) / (kind.last - held);
  };
  const put = (kind, at, t, wide) => {
    const k = SHOCK[kind];
    for (const s of list) {
      if (s.kind !== kind || t - s.t > k.last) continue;
      const d = Math.hypot(s.at.x - at.x, s.at.y - at.y, s.at.z - at.z);
      if (d > k.reach * s.wide * MERGE) continue;
      Object.assign(s.at, at);
      s.t = t;
      s.wide = Math.max(s.wide, wide);
      return;
    }
    list.push({ kind, at: { ...at }, t, wide });
    while (list.length > most) list.shift();
  };
  return {
    list,
    add(kind, at, { t = 0, size } = NO_OPTS) {
      if (!SHOCK[kind]) return;
      const p = { x: ax(at, 0), y: ax(at, 1), z: ax(at, 2) };
      const wide = widen(size);
      put(kind, p, t, wide);
      if (SHOCK[kind].leaves) put(SHOCK[kind].leaves, p, t, wide);
    },
    // (those that are over, out of the list)
    step(t) {
      for (let i = list.length - 1; i >= 0; i--) if (t - list[i].t > SHOCK[list[i].kind].last) list.splice(i, 1);
    },
    fear(at, t, out = { fear: 0, gawk: 0, from: null, kind: null }) {
      out.fear = 0;
      out.gawk = 0;
      out.from = null;
      out.kind = null;
      let top = 0;
      for (const s of list) {
        const kind = SHOCK[s.kind];
        const reach = kind.reach * s.wide;
        const d = Math.hypot(at.x - s.at.x, at.y - s.at.y, at.z - s.at.z);
        if (d >= reach) continue;
        const k = (1 - d / reach) * left(s, t);
        if (k <= 0) continue;
        const fear = kind.fear * k;
        const gawk = kind.gawk * k;
        if (fear > out.fear) out.fear = fear;
        if (gawk > out.gawk) out.gawk = gawk;
        // (from the one felt most, fear before a look)
        const felt = fear * 2 + gawk;
        if (felt > top) {
          top = felt;
          out.from = s.at;
          out.kind = s.kind;
        }
      }
      return out;
    },
    blocked(at, t) {
      for (const s of list) {
        const kind = SHOCK[s.kind];
        if (!kind.block || t - s.t > kind.last || t < s.t) continue;
        const r = kind.block * s.wide;
        if ((at.x - s.at.x) ** 2 + (at.y - s.at.y) ** 2 + (at.z - s.at.z) ** 2 < r * r) return true;
      }
      return false;
    },
  };
}

// A pilot's (or a driver's, or a passer-by's) nature: nerve, mostly
// middling (two draws averaged) so the very brave and the very timid are
// few; curiosity and skill as they come (skill never quite nothing)
export function temperament(rand) {
  const nerve = (rand() + rand()) / 2;
  const curiosity = rand();
  const skill = 0.4 + 0.6 * rand();
  return { nerve, curiosity, skill };
}

const HOLD = Object.freeze({ mode: 'hold', run: 0, slow: 0 });
const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
// What a temperament does with what it feels. The armed hold their course
// (the law and the fighters have their own brains for a fight); a civilian
// runs once the fear is past what its nerve takes (from 0.15 for the most
// timid to 0.75 for the bravest, so a blast close by sends everyone), and
// otherwise, if it's curious enough, slows to look at what's there to see
export function react(temper, felt, { civil = true } = NO_OPTS) {
  if (!civil || !felt) return HOLD;
  const bar = 0.15 + 0.6 * temper.nerve;
  if (felt.fear > bar) return { mode: 'flee', run: smooth(bar, bar + 0.25, felt.fear), slow: 0 };
  if (felt.gawk > 0 && temper.curiosity > 0.4) return { mode: 'gawk', run: 0, slow: 0.5 * felt.gawk * ((temper.curiosity - 0.4) / 0.6) };
  return HOLD;
}

const UP = { x: 0, y: 1, z: 0 };
export function dodge(off, at, from, run, dt, { reach = 20, solids = null, ease = 1.5, most = Infinity } = NO_OPTS) {
  const h = Math.min(dt, 0.1); // (a long frame mustn't jump it through a planet)
  const k = 1 - Math.exp(-ease * h);
  let tx = 0;
  let ty = 0;
  let tz = 0;
  if (run > 0 && from) {
    let ux = at.x - from.x;
    let uy = at.y - from.y;
    let uz = at.z - from.z;
    const l = Math.hypot(ux, uy, uz);
    if (l < 1e-6) ({ x: ux, y: uy, z: uz } = UP);
    else {
      ux /= l;
      uy /= l;
      uz /= l;
    }
    const r = reach * Math.min(1, run);
    tx = ux * r;
    ty = uy * r;
    tz = uz * r;
  }
  let sx = (tx - off.x) * k;
  let sy = (ty - off.y) * k;
  let sz = (tz - off.z) * k;
  const step = Math.hypot(sx, sy, sz);
  if (step > most * h) {
    const c = (most * h) / step;
    sx *= c;
    sy *= c;
    sz *= c;
  }
  off.x += sx;
  off.y += sy;
  off.z += sz;
  // (and never into anything solid: back out to its surface, a unit off, on the side it's on)
  for (const o of solids ?? []) {
    const cx = ax(o.at, 0);
    const cy = ax(o.at, 1);
    const cz = ax(o.at, 2);
    const R = o.r + 1;
    const qx = at.x + off.x - cx;
    const qy = at.y + off.y - cy;
    const qz = at.z + off.z - cz;
    const d = Math.hypot(qx, qy, qz);
    if (d >= R || d < 1e-9) continue;
    off.x += (qx / d) * (R - d);
    off.y += (qy / d) * (R - d);
    off.z += (qz / d) * (R - d);
  }
  return off;
}

export function varied(list, weightOf, about, rand, { fade = 0.5 } = NO_OPTS) {
  if (!list.length) return null;
  let total = 0;
  for (const k of list) total += weightOf(k) * fade ** (about[k] ?? 0);
  let r = rand() * total;
  for (const k of list) if ((r -= weightOf(k) * fade ** (about[k] ?? 0)) <= 0) return k;
  return list[list.length - 1];
}
