// What lives out in the generated universe and passes you by, as rules: a
// migration (a herd of leviathans crossing your view, gargantuan-sized,
// the universe's wildlife whoever you fly with) and a bloom (a drift of
// glowing things round a middle ahead of you). Pure (no React, DOM or
// three.js); playHerds.js plays them.
//
// HERDS: the kinds of event the herds are (director.js's rows)
// MIGRATION = { n, scale, far, span, cross, angle, clear, gap, wide, sight,
//   enter, edge }: a herd of `n`, the lead `scale` long (a purrgil scaled
//   up: a gargantuan is 20 to 200 planets across, and a planet 54), its
//   way `far` of its scales off you at its nearest (so the lead is at least
//   `angle` degrees across there) and `span` times that long, crossed in
//   `cross` seconds; clear of anything solid by `clear` of its scales past
//   the widest of its members off the lead's line (never past `wide` of
//   them); members `gap` of its scales apart; its nearest `sight` degrees
//   off the nose (inside the camera's height); the lead `enter` degrees off
//   its nearest's bearing when it starts (just out of view); and each grows
//   onto its way and shrinks off it over `edge` of it, never popping
// migrationPath(ship, rand, solids = []) → { from, to, n, scale, speed, seed,
//   start, length, along, wide, deep, up, members, last } | null: a straight
//   crossing in 3D across the nose (lanes.js's noseFrame), from eight tries
//   round it (a big herd far off and a small one near, by turns), null with
//   no room; `start` the seconds into it when it starts (the lead `enter`
//   off), `along` its way, `up` the herd's top (toward the ship's own),
//   `wide` and `deep` the wedge's two ways across it, `members` each one's
//   place in it and `last` how far behind the lead the last is
// herdAt(path, s, i, out = { at, size, nod }, still = false) → out: member
//   i, s seconds into the crossing (from the lead at `from`), in a loose
//   wedge behind the lead with a slow bob (none `still`, for a visitor who
//   asks for less motion); size its length now (0 off its way), nod how far
//   its nose dips
// herdPast(path, s) → whether the last of them is beyond the far end
// BLOOM = { n, spread, ahead, drift, life, size, aside, inner, clear, bob,
//   pulse, swell, fade, light, gone }: `n` glowing things within `spread` of a
//   middle `ahead` along the nose, drifting at up to `drift` a second for
//   `life` seconds, each `size` across, pulsing every `pulse` seconds by
//   `swell` of its size, fading in and out over `fade`, each lighting at its
//   own moment in the bloom's first `light` seconds (not all in one frame);
//   the middle clear of anything solid by its spread and `clear`; let go once
//   you're `gone` off
// bloomPlan(ship, rand, solids = []) → { at, n, seed, up, jellies, life } |
//   null: from eight tries, further off the nose each time; null with no room
// jellyAt(plan, i, s, out = { at, size, glow }, still = false, sync = 0) → out: jelly i,
//   s seconds on, round the middle with its own slow drift and pulse (none
//   `still`), glow how lit it is (0 … 1: its light in and out, the size
//   with it); `sync` (0 … 1) pulls its pulse into step with the bloom's one
//   beat, BLOOM.beat (temper.js's: lantern jellies drawn to a ship's lights)
// lightOf(jelly) → the seconds into the bloom it starts to light, 0 … BLOOM.light

import { noseFrame } from '../lanes';

export const HERDS = Object.freeze(['migration', 'bloom']);
export const MIGRATION = Object.freeze({
  n: Object.freeze([10, 18]),
  scale: Object.freeze([300, 1200]),
  far: Object.freeze([8, 14]),
  span: 2.5,
  cross: Object.freeze([45, 70]),
  angle: 3,
  clear: 2,
  gap: 1.5,
  wide: 5,
  sight: Object.freeze([6, 12]),
  enter: 30,
  edge: 0.08,
});
export const BLOOM = Object.freeze({
  n: Object.freeze([40, 90]),
  spread: 160,
  ahead: Object.freeze([140, 280]),
  drift: 0.6,
  life: 60,
  size: Object.freeze([0.8, 2.4]),
  aside: 0.25,
  inner: 0.7,
  clear: 10,
  bob: 2,
  pulse: Object.freeze([3, 6]),
  swell: 0.25,
  fade: Object.freeze([3, 6]),
  light: 4,
  gone: Object.freeze([800, 1200]),
  beat: 4,
});

const TRIES = 8;
// the tries round the nose: above, below, then the diagonals, then the sides
// (a herd above or below crosses side to side, as a herd should)
const ROUND = Object.freeze([1, -1, 0.5, -0.5, 1.5, -1.5, 0, 2].map((k) => (k * Math.PI) / 2));
// the wedge's looseness (along its way, across it, in depth) and its bob, in scales
const LOOSE = Object.freeze({ along: 0.1, aside: 0.1, depth: 0.3 });
const BOB = Object.freeze({ rate: 0.35, amp: 0.15, nod: 0.08 });
const TILT = 0.45; // (how far the wedge leans off straight toward you, up: radians)
const SPREAD_ROW = Math.sqrt(3) / 2; // (rows a triangle's height apart)
const BLOOM_STEP = 0.35; // (how much further off the nose, in spreads, each try puts a bloom)
const FLAT = 0.6; // (a bloom's height, of its width)

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const between = (rand, [a, b]) => a + rand() * (b - a);
const posOf = (ship) => [ship.x, ship.y ?? 0, ship.z];
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const RAD = Math.PI / 180;

// how near the segment a–b comes to any solid's surface
function gapOf(a, b, solids) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = dot(d, d);
  let min = Infinity;
  for (const o of solids) {
    const k = l2 > 0 ? Math.min(1, Math.max(0, ((o.at[0] - a[0]) * d[0] + (o.at[1] - a[1]) * d[1] + (o.at[2] - a[2]) * d[2]) / l2)) : 0;
    min = Math.min(min, far([a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k], o.at) - o.r);
  }
  return min;
}

// ── a migration ──
// the herd's places: the lead, then rows of a triangle behind it (each row
// one more than the last, the last row centred), members `gap` apart
function wedge(n, scale, rand) {
  const out = [{ back: 0, aside: 0, depth: 0, size: scale, phase: rand() * Math.PI * 2 }];
  for (let row = 1, i = 1; i < n; row += 1) {
    const inRow = Math.min(row + 1, n - i);
    for (let j = 0; j < inRow; j++, i++) {
      const jitter = (k) => (rand() * 2 - 1) * k * scale;
      out.push({
        back: row * MIGRATION.gap * SPREAD_ROW * scale + jitter(LOOSE.along),
        aside: (j - (inRow - 1) / 2) * MIGRATION.gap * scale + jitter(LOOSE.aside),
        depth: jitter(LOOSE.depth),
        size: scale * (0.7 + 0.3 * rand()),
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return out;
}

export function migrationPath(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const p = posOf(ship);
  const turn = rand() < 0.5 ? 1 : -1;
  const first = rand() < 0.5 ? 0 : 1;
  const [lo, hi] = MIGRATION.scale;
  for (let k = 0; k < TRIES; k++) {
    const a = turn * ROUND[k];
    const n = [0, 1, 2].map((c) => r[c] * Math.cos(a) + u[c] * Math.sin(a));
    const sight = between(rand, MIGRATION.sight) * RAD;
    // (a big herd far off, then a small one near, by turns: what's in the
    // way of one is seldom in the way of the other)
    const half = (range) => ((k + first) % 2 ? [range[0], (range[0] + range[1]) / 2] : [(range[0] + range[1]) / 2, range[1]]);
    const scale = between(rand, half([lo, hi]));
    const near = between(rand, half(MIGRATION.far)) * scale;
    const bearing = [0, 1, 2].map((c) => f[c] * Math.cos(sight) + n[c] * Math.sin(sight));
    const closest = bearing.map((v, c) => p[c] + v * near);
    const way = rand() < 0.5 ? 1 : -1;
    const along = unit(cross(f, n)).map((v) => v * way);
    const length = MIGRATION.span * near;
    const from = closest.map((v, c) => v - (along[c] * length) / 2);
    const to = closest.map((v, c) => v + (along[c] * length) / 2);
    const count = Math.min(MIGRATION.n[1], Math.floor(between(rand, [MIGRATION.n[0], MIGRATION.n[1] + 1])));
    const members = wedge(count, scale, rand);
    // (every member clear: the lead's line by `clear` of its scales past the widest of them)
    const widest = Math.max(...members.map((m) => Math.hypot(m.aside, m.depth))) + BOB.amp * scale;
    if (solids.length && gapOf(from, to, solids) <= MIGRATION.clear * scale + widest) continue;
    const speed = length / between(rand, MIGRATION.cross);
    const toward = bearing.map((v) => -v);
    let up = unit(cross(along, toward));
    if (dot(up, u) < 0) up = up.map((v) => -v);
    const wide = unit(toward.map((v, c) => v * Math.cos(TILT) + up[c] * Math.sin(TILT)));
    const deep = unit(cross(along, wide));
    const start = (length / 2 - near * Math.tan(MIGRATION.enter * RAD)) / speed;
    const seed = Math.floor(rand() * 2 ** 31);
    return { from, to, n: count, scale, speed, seed, start, length, along, wide, deep, up, members, last: Math.max(...members.map((m) => m.back)) };
  }
  return null;
}

export function herdAt(path, s, i, out = { at: [0, 0, 0], size: 0, nod: 0 }, still = false) {
  const m = path.members[i];
  const { length: l, from, along, wide, deep, up } = path;
  const d = s * path.speed - m.back;
  const on = Math.min(l, Math.max(0, d));
  const w = s * BOB.rate + m.phase;
  const bob = still ? 0 : Math.sin(w) * BOB.amp * path.scale;
  for (let c = 0; c < 3; c++) out.at[c] = from[c] + along[c] * on + wide[c] * m.aside + deep[c] * m.depth + up[c] * bob;
  const e = MIGRATION.edge * l;
  out.size = d <= 0 || d >= l ? 0 : m.size * smooth(0, e, d) * (1 - smooth(l - e, l, d));
  out.nod = still ? 0 : Math.cos(w) * BOB.nod;
  return out;
}

export const herdPast = (path, s) => s * path.speed - path.last >= path.length;

// ── a bloom ──
export function bloomPlan(ship, rand, solids = []) {
  const { f, r, u } = noseFrame(ship);
  const p = posOf(ship);
  const { spread } = BLOOM;
  for (let k = 0; k < TRIES; k++) {
    const ahead = between(rand, BLOOM.ahead);
    const a = rand() * Math.PI * 2;
    const off = (rand() * BLOOM.aside + k * BLOOM_STEP) * spread;
    const at = [0, 1, 2].map((c) => p[c] + f[c] * ahead + (r[c] * Math.cos(a) + u[c] * Math.sin(a)) * off);
    if (solids.some((o) => far(at, o.at) <= o.r + spread + BLOOM.clear)) continue;
    const n = Math.min(BLOOM.n[1], Math.floor(between(rand, [BLOOM.n[0], BLOOM.n[1] + 1])));
    const jellies = [];
    for (let i = 0; i < n; i++) {
      // (a point in a flattened ball round the middle, and a slow drift its own way)
      let q;
      do q = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
      while (dot(q, q) > 1);
      const o = [0, 1, 2].map((c) => (r[c] * q[0] + u[c] * q[1] * FLAT + f[c] * q[2]) * BLOOM.inner * spread);
      let v;
      do v = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
      while (dot(v, v) > 1 || dot(v, v) < 1e-6);
      const pace = BLOOM.drift * (0.3 + 0.7 * rand());
      jellies.push({
        at: o.map((x, c) => at[c] + x),
        v: unit(v).map((x) => x * pace),
        size: between(rand, BLOOM.size),
        phase: rand() * Math.PI * 2,
        pulse: between(rand, BLOOM.pulse),
        hue: rand(),
        tilt: [(rand() * 2 - 1) * 0.5, rand() * Math.PI * 2, (rand() * 2 - 1) * 0.5],
      });
    }
    return { at, n, seed: Math.floor(rand() * 2 ** 31), up: u, jellies, life: BLOOM.life };
  }
  return null;
}

// (from its own phase, so the plan's dice are thrown as they always were)
export const lightOf = (j) => BLOOM.light * ((j.phase * 0.6180339887) % 1);

export function jellyAt(plan, i, s, out = { at: [0, 0, 0], size: 0, glow: 0 }, still = false, sync = 0) {
  const j = plan.jellies[i];
  const own = (s * Math.PI * 2) / j.pulse + j.phase;
  const w = sync > 0 ? own + ((s * Math.PI * 2) / BLOOM.beat - own) * Math.min(1, sync) : own;
  const bob = still ? 0 : Math.sin(w / 2) * BLOOM.bob;
  const t = still ? 0 : s;
  for (let c = 0; c < 3; c++) out.at[c] = j.at[c] + j.v[c] * t + plan.up[c] * bob;
  const on = lightOf(j);
  const fade = smooth(on, on + BLOOM.fade[0], s) * (1 - smooth(plan.life - BLOOM.fade[1], plan.life, s));
  out.size = j.size * (still ? 1 : 1 + BLOOM.swell * Math.sin(w)) * fade;
  out.glow = fade;
  return out;
}
