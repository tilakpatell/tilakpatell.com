// The rift as numbers: how it opens, holds and closes, whether a ship flew
// into it this frame, and how it draws a ship near it toward its mouth.
// Pure, tested in Node; setpieces.js (and its twin) draw by riftPhase, and
// scene.js flies by riftCrossed and riftDrift.
//
// It opens as a tear does: a seam of light runs out along its length, splits
// with a flash, and the tear yawns open past its size a little and settles.
// It closes the other way: the tear narrows to its seam, the seam shrinks to
// a point and goes out with a spark.
//
// RIFT_TIME → { open, close } seconds; seam and flash, shares of the opening
// riftPhase(age, life) → { seam (0 … 1: how much of its length the seam has run), width (0 … ~1.06: how far
//   the tear is open), flash (0 … 1), open (0 … 1: whether it takes a ship, at 0.9 and up) }
// riftCrossed(from, to, at, reach) → whether the ship's path this frame, [x, y, z] to [x, y, z], came within
//   `reach` of the mouth (`from` null, or a leap longer than RIFT_SWEEP: where it is now, alone)
// RIFT_PULL → { reach (in its radii), most (map units a second at its lip) }
// riftDrift(ship, at, r, open, dt) → [dx, dy, dz]: the way the pull moves a ship ({ x, y, z }) in dt
//
// And as a black hole takes what's near it: everything else (rocks, a moonlet,
// other ships) is drawn in on a whirlpool, faster the nearer it comes, and is
// swallowed at its middle, or, a ship or a moonlet, torn apart at its lip, its
// pieces drawn in after it. The ship you fly has riftDrift's gentle pull: the
// boost gets away; nothing else does.
// RIFT_WELL → { reach (in radii), speed (in, at the reach, units a second), most (in, at most), power (how
//   much faster nearer), swirl (round for each unit in), grip ([at the reach, at the middle]: a share of the
//   flow taken a second), gulp (in radii: swallowed this near the middle), lip (in radii: torn this near),
//   torn (the chance a ship is torn apart, not swallowed whole), ship (the speed one is dragged in at) }
// riftFlow(p, at, axis, r, open) → [vx, vy, vz]: the whirlpool's velocity at p ([x, y, z]), round `axis`
//   (a unit vector: the way the mouth faces, toward you), or null past its reach or with it shut
// riftFall(v, p, at, axis, r, open, dt, heavy = 1) → [vx, vy, vz]: a thing's velocity eased toward the flow
//   (`heavy` takes it slower: a moonlet), or v as it was past the reach
// riftStretch(speed) → 0 … 3: how far a thing falling at `speed` is drawn out along its fall
// riftFate(rand) → 'torn' or 'whole'
// RIFT_GULP → { flash (how much of the opening's flash a swallow lights), fade (how fast it goes, a second) }
// riftFeed(at, eye, r, rand) → { rocks: [{ at, vel, size }], moon: { at, vel, size }, ship: [a, b, c] }:
//   what the rift brings with it to take, round its mouth across your view of it from `eye`: a swirl of
//   rocks, a moonlet farther out, and a ship's way (a curve, [x, y, z] × 3) from the reach's edge to the mouth

export const RIFT_TIME = Object.freeze({ open: 1.5, close: 0.8, seam: 0.35, flash: 0.4 });
// (the farthest a ship flies in a frame: at the pulse drive's 300 a second, a slow frame's worth. Past it, the
// ship was put somewhere, not flown there)
export const RIFT_SWEEP = 200;
// (gentle: at its lip it moves a ship slower than the cruise, so the boost always gets away)
export const RIFT_PULL = Object.freeze({ reach: 4, most: 2.4 });

const SHUT = Object.freeze({ seam: 0, width: 0, flash: 0, open: 0 });
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOut = (t) => 1 - (1 - t) ** 3;
// (past 1 and back: the tear's yawn)
const OVER = 1.1;
const yawn = (t) => 1 + (OVER + 1) * (t - 1) ** 3 + OVER * (t - 1) ** 2;
const bump = (x, at, half) => Math.max(0, 1 - Math.abs(x - at) / half) ** 2;

export function riftPhase(age, life) {
  if (!(age >= 0) || !(age <= life)) return SHUT;
  const T = RIFT_TIME;
  if (age < T.open) {
    const k = age / T.open;
    const seam = easeOut(clamp01(k / T.seam));
    const w = clamp01((k - T.seam) / (1 - T.seam));
    const width = w > 0 ? yawn(w) : 0;
    return { seam, width, flash: bump(k, T.flash, 0.1), open: Math.min(1, width) };
  }
  if (age < life - T.close) return { seam: 1, width: 1, flash: 0, open: 1 };
  const c = (life - age) / T.close; // (1 as it starts to close, 0 shut)
  const width = smooth(0.45, 1, c);
  return { seam: smooth(0, 0.45, c), width, flash: bump(c, 0.05, 0.05) * 0.6, open: width };
}

export function riftCrossed(from, to, at, reach) {
  const px = to[0] - at[0];
  const py = to[1] - at[1];
  const pz = to[2] - at[2];
  const dx = from ? to[0] - from[0] : 0;
  const dy = from ? to[1] - from[1] : 0;
  const dz = from ? to[2] - from[2] : 0;
  const len2 = dx * dx + dy * dy + dz * dz;
  if (!from || len2 > RIFT_SWEEP * RIFT_SWEEP || len2 < 1e-12) return px * px + py * py + pz * pz < reach * reach;
  // (the nearest the path came: from `from` toward `to`, as a share of the way)
  const s = clamp01(-((from[0] - at[0]) * dx + (from[1] - at[1]) * dy + (from[2] - at[2]) * dz) / len2);
  const qx = from[0] - at[0] + dx * s;
  const qy = from[1] - at[1] + dy * s;
  const qz = from[2] - at[2] + dz * s;
  return qx * qx + qy * qy + qz * qz < reach * reach;
}

const STILL = Object.freeze([0, 0, 0]);
export function riftDrift(ship, at, r, open, dt) {
  const dx = at[0] - ship.x;
  const dy = at[1] - ship.y;
  const dz = at[2] - ship.z;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const reach = RIFT_PULL.reach * r;
  if (!(open > 0) || !(dt > 0) || d >= reach || d < 1e-9) return STILL;
  const k = 1 - d / reach;
  const step = Math.min(RIFT_PULL.most * open * k * k * dt, d);
  return [(dx / d) * step, (dy / d) * step, (dz / d) * step];
}

export const RIFT_WELL = Object.freeze({ reach: 8, speed: 5, most: 38, power: 0.8, swirl: 1.4, grip: Object.freeze([0.6, 5]), gulp: 0.25, lip: 1.4, torn: 0.5, ship: 12 });

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};

export function riftFlow(p, at, axis, r, open) {
  const W = RIFT_WELL;
  const to = [at[0] - p[0], at[1] - p[1], at[2] - p[2]];
  const d = Math.hypot(to[0], to[1], to[2]);
  const reach = W.reach * r;
  if (!(open > 0) || d >= reach || d < 1e-9) return null;
  const inward = Math.min(W.most, W.speed * (reach / d) ** W.power) * open;
  const n = [to[0] / d, to[1] / d, to[2] / d];
  // (round the way the mouth faces: none for a thing straight in front of it)
  // (and less round inside its lip: the last of the fall is straight in, not a ring round the middle)
  const t = cross(axis, n);
  const round = inward * W.swirl * smooth(0, W.lip * r, d);
  return [n[0] * inward + t[0] * round, n[1] * inward + t[1] * round, n[2] * inward + t[2] * round];
}

// (in, round and across, at q: the frame a thing's fall is eased in)
const frameAt = (q, at, axis) => {
  const n = unit([at[0] - q[0], at[1] - q[1], at[2] - q[2]]);
  let t = unit(cross(axis, n));
  if (!(t[0] || t[1] || t[2])) t = unit(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]));
  return [n, t, cross(n, t)];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function riftFall(v, p, at, axis, r, open, dt, heavy = 1) {
  const f = riftFlow(p, at, axis, r, open);
  if (!f || !(dt > 0)) return v;
  const W = RIFT_WELL;
  const d = Math.hypot(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
  const k = 1 - d / (W.reach * r);
  const take = Math.min(1, ((W.grip[0] + (W.grip[1] - W.grip[0]) * k) * dt) / Math.max(1, heavy));
  // (its velocity read in the frame it had where it was a moment ago and carried round to where it is: eased
  // in the world's frame, a thing whirled round the middle slides outward, and rings it for ever)
  const was = frameAt([p[0] - v[0] * dt, p[1] - v[1] * dt, p[2] - v[2] * dt], at, axis);
  const now = frameAt(p, at, axis);
  const out = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const c = dot(v, was[i]);
    const e = c + (dot(f, now[i]) - c) * take;
    for (let j = 0; j < 3; j++) out[j] += now[i][j] * e;
  }
  return out;
}

// (drawn out from a cruise's 12 a second, three times its length at most)
export const riftStretch = (speed) => Math.min(3, Math.max(0, speed / 12 - 1));

export const riftFate = (rand) => (rand() < RIFT_WELL.torn ? 'torn' : 'whole');
export const RIFT_GULP = Object.freeze({ flash: 0.8, fade: 2.5 });

const FEED = Object.freeze({ rocks: 14, out: Object.freeze([0.35, 0.7]), size: Object.freeze([0.25, 0.7]), moon: Object.freeze({ out: 0.75, size: 2.2 }), deep: 0.25, cross: 4 });
export function riftFeed(at, eye, r, rand) {
  const reach = RIFT_WELL.reach * r;
  // (across your view of it: two ways square to the line from you to it)
  const axis = unit([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]);
  const side = unit(Math.abs(axis[1]) < 0.9 ? cross(axis, [0, 1, 0]) : cross(axis, [1, 0, 0]));
  const up = cross(side, axis);
  const round = (a, out, deep) => [0, 1, 2].map((k) => at[k] + (side[k] * Math.cos(a) + up[k] * Math.sin(a)) * out + axis[k] * deep);
  const between = ([a, b]) => a + rand() * (b - a);
  const rocks = [];
  for (let i = 0; i < FEED.rocks; i++) {
    const a = ((i + rand() * 0.6) / FEED.rocks) * Math.PI * 2;
    const p = round(a, between(FEED.out) * reach, (rand() * 2 - 1) * FEED.deep * reach);
    // (moving across the mouth already, the whirlpool's way: it falls in on a curve)
    const along = cross(axis, unit([at[0] - p[0], at[1] - p[1], at[2] - p[2]]));
    const s = FEED.cross * (0.5 + rand());
    rocks.push({ at: p, vel: along.map((v) => v * s), size: between(FEED.size) });
  }
  const ma = rand() * Math.PI * 2;
  const moon = { at: round(ma, FEED.moon.out * reach, 0), vel: [0, 0, 0], size: FEED.moon.size };
  const sa = ma + Math.PI * (0.6 + rand() * 0.8);
  const a = round(sa, reach * 0.95, FEED.deep * reach * 0.5);
  const b = round(sa + 0.9, reach * 0.55, FEED.deep * reach * 0.3);
  return { rocks, moon, ship: [a, b, [...at]] };
}
