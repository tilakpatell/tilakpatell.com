// The jump to a far place, felt the same on both flight maps (the universe
// map and the galaxy's systems) whatever the ship: how fast it was already
// going into it, how long it lasts for how far it goes, and what it looks
// like from where you sit. Pure: no three.js. The scenes fly it
// (universe/jumpRun.js, galaxy/scene.js's jumpFrame) and the page's overlay
// plays the flash and the tunnel (components/Hyperspace.jsx), joining at
// its flash once the scene has played the launch.
//
// Going in. The jump used to start the same from a standstill and from
// super speed: the ship eased off to cruise to come round, and the overlay
// began with its slow drift of stars over whatever the ship was doing. Now
// a ship already near the line keeps its way while it comes round
// (`alignInput`), and the launch is the scene's own, shorter the faster the
// ship is going (`paceOf`, `launchTime`): a standing ship gathers itself, a
// ship at super speed is most of the way there.
//
// The launch, from where you sit (`launchAt`). From behind (the chase
// camera) the camera lets the ship go: it surges up the line, drawing out
// long and thin into a streak, gone, and the flash. From the seat (the
// cockpit) the camera goes with it: the lens opens, the stars draw out
// round you and the ride shakes, and the flash.
//
// Its length (`lengthOf`). The tunnel holds for how far the jump goes, by
// the log of the distance (each doubling counts alike): a hop between two
// worlds of a system is the tunnel's own breath and a little more, the far side of the map
// seconds more. The overlay says where to and how long, a bar running the
// length of it.
//
// Coming out (`dropAt`): the ship comes in drawn long and snaps to its
// size, most of the snap early, as a ship drops out of hyperspace. Out of
// a crew's door (`glideAt`: Rick's portal, Blue Sky), it comes out of the
// far mouth with the way it went in and coasts to rest where it parks:
// parked dead still as the mouth opened, it had stopped in the goo.
//
// The line it goes up (`clearLine`). A jump meets no rock, so a ship that
// came round dead onto its place launched straight at whatever stood
// between: the Sun on the line, and it streaked into the Sun's disc. Now the
// line comes off any ball in the way (a star, a world, a moon) by its disc
// and a margin, the short way round, and the ship comes round onto that: it
// goes past the limb, and comes out at its place all the same. What's past
// where it's going (the world it parks short of) is left alone.
//
//   paceOf({ speed, cruise, boost, top }) → 0…1
//   alignInput({ speed, cruise, boost, aligned }) → { throttle, boost }
//   lengthOf(distance, { near, far, least, most }) → seconds past the tunnel's own
//   clearLine(from, dir, bodies, { far, nose }) → dir, or a unit line clear of every ball ({ at, r }) this side of `far`
//   launchTime(pace) → seconds
//   launchAt(t, duration, { pace, first }) → { k, go, speed, stretch, thin, hold, fov, shake }
//     go and speed in ship lengths (and a second): the scene scales them by its own ship
//   dropAt(t) → { k, stretch, thin, fov, done }
//   glideAt(t) → { k, back, fov, done }: back in ship lengths short of its park

import { levelsAt } from './speedFeel';

// the launch: its seconds from a standstill (`most`) and at the top of super
// speed (`least`); how far up the line it goes (ship lengths: a dot from the
// chase camera); how long and how thin it's drawn at the flash; the lens it
// opens by (degrees) and the shake, from the seat and from behind
export const LAUNCH = { most: 0.95, least: 0.4, reach: 260, stretch: 9, thin: 0.55, fov: { first: 20, behind: 6 }, shake: { first: 0.35, behind: 0.1 }, hold: 0.25 };
// coming out: its seconds, how long and thin it's drawn as it appears, and the lens it closes from
export const DROP = { time: 0.6, stretch: 6, thin: 0.45, fov: 12 };
// out of a crew's door: its seconds, how many lengths short of its park it
// comes out (from behind, still well clear of the camera's 1.1), the lens it closes from
export const GLIDE = { time: 0.9, back: 2.2, fov: 5 };
// the length: the distances (the universe map's units) a jump is a breath at
// and longest at, and the seconds past the tunnel's own at each. Measured
// over the map's 29 places: 140 to 800,000 apart, half of them over 260,000.
// Never a blink: on the owner's GPU (2026-12-16) a jump's tunnel was caught in
// one frame of a strip drawn every 400 ms, then a hard cut to the arrival; the
// films' hyperspace lasts seconds. So even a hop holds its tunnel `least`
// seconds past the tunnel's own 650 ms (2 s in all), the far side of the map
// 3.4 more, and the place it comes out at has that long to load under it.
export const LENGTH = { near: 1500, far: 800000, least: 1.4, most: 3.4 };
// pointing this near the line (the dot of the nose and the way), a fast ship keeps its way coming round
export const KEEP = 0.9;

// the line clear of a ball: this many of its radii from its middle (a star is
// drawn wider than the ball it is hit as, and its glare stands past that: at
// 1.5 the nose sat on the Sun's glow), this many radians on past that, and the ways round
// one that are tried (the short way first, then round the clock from it)
export const CLEAR = { margin: 2.2, least: 0.03, ways: 12 };

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (k) => k * k * (3 - 2 * k);
const num = (v) => (Number.isFinite(v) ? v : 0);

// how fast it's going in: the boost a third of it, super speed the rest (speedFeel's levels)
export function paceOf({ speed = 0, cruise = 1, boost = 2, top = boost * 2 } = {}) {
  const { rush, warp } = levelsAt({ speed: num(speed), cruise, boost, top });
  return clamp01(rush * 0.35 + warp * 0.65);
}

// coming round onto the line: a slow ship eased up a little (as it always
// was); a fast one near the line keeps its way, boosting if it was over
// cruise by a fifth; a fast one well off it eases off so it can come round
export function alignInput({ speed = 0, cruise = 1, aligned = 1 } = {}) {
  const v = num(speed);
  if (v <= cruise) return { throttle: 0.35, boost: false };
  if (num(aligned) >= KEEP) return { throttle: 1, boost: v > cruise * 1.2 };
  return { throttle: 0, boost: false };
}

export function lengthOf(distance, { near = LENGTH.near, far = LENGTH.far, least = LENGTH.least, most = LENGTH.most } = {}) {
  if (!Number.isFinite(distance) || distance <= near) return least;
  const k = clamp01(Math.log(distance / near) / Math.log(far / near));
  return least + (most - least) * k;
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// `v` with its part along the unit `n` taken off, as a unit vector; null when nothing is left
const across = (v, n) => {
  const k = dot3(v, n);
  const p = [v[0] - n[0] * k, v[1] - n[1] * k, v[2] - n[2] * k];
  const l = Math.hypot(p[0], p[1], p[2]);
  return l > 1e-6 ? [p[0] / l, p[1] / l, p[2] / l] : null;
};

// the balls a ship at `from` would see standing this side of `far`: each the
// unit way to its middle, how far, and half the angle to keep off it
function discs(from, bodies, far) {
  const out = [];
  if (!Array.isArray(bodies)) return out;
  for (const b of bodies) {
    const at = b?.at;
    const r = b?.r;
    if (!at || !(r > 0)) continue;
    const c = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
    const d = Math.hypot(c[0], c[1], c[2]);
    if (!Number.isFinite(d) || d <= r || d - r >= far) continue; // (inside it, or past where it's going)
    out.push({ to: [c[0] / d, c[1] / d, c[2] / d], d, half: Math.min(Math.PI / 2, Math.asin(Math.min(1, (r * CLEAR.margin) / d)) + CLEAR.least) });
  }
  return out;
}
// the first disc the line stands in (a hair inside its edge does not count: a line set on it stays)
const blockedBy = (dir, list) => list.find((o) => dot3(o.to, dir) > Math.cos(o.half - 1e-7)) ?? null;

export function clearLine(from, dir, bodies, { far = Infinity, nose = null } = {}) {
  const list = discs(from, bodies, far);
  if (!blockedBy(dir, list)) return dir;
  // round each disc in the way, on its edge: the short way first (the side
  // the line leans to; dead on, the side the nose leans to, or over it),
  // then round the clock from there; of those clear of everything, the one
  // that turns the line least
  let best = null;
  let bestDot = -Infinity;
  for (const o of list) {
    if (dot3(o.to, dir) <= Math.cos(o.half)) continue;
    const u = across(dir, o.to) ?? (nose && across(nose, o.to)) ?? across([0, 1, 0], o.to) ?? across([1, 0, 0], o.to);
    const w = cross3(o.to, u);
    const c = Math.cos(o.half);
    const s = Math.sin(o.half);
    for (let i = 0; i < CLEAR.ways; i++) {
      const a = (i / CLEAR.ways) * Math.PI * 2;
      const ca = Math.cos(a) * s;
      const sa = Math.sin(a) * s;
      const cand = [o.to[0] * c + u[0] * ca + w[0] * sa, o.to[1] * c + u[1] * ca + w[1] * sa, o.to[2] * c + u[2] * ca + w[2] * sa];
      const near = dot3(cand, dir);
      if (near > bestDot && !blockedBy(cand, list)) (best = cand), (bestDot = near);
    }
  }
  return best ?? dir; // (walled in on every side: as it was)
}

export const launchTime = (pace) => LAUNCH.most - (LAUNCH.most - LAUNCH.least) * clamp01(num(pace));

// where it's got to, t s into a launch of `duration` s. A standing ship goes
// as the cube of the time (slow, then away); a fast one carries its speed in
// from the first frame, gathering more
export function launchAt(t, duration, { pace = 0, first = false } = {}) {
  const k = duration > 0 ? clamp01(num(t) / duration) : 1;
  const p = clamp01(num(pace));
  const go = LAUNCH.reach * ((p * (k + k * k)) / 2 + (1 - p) * k * k * k);
  const speed = duration > 0 ? (LAUNCH.reach / duration) * ((p * (1 + 2 * k)) / 2 + (1 - p) * 3 * k * k) : 0;
  const late = k * k;
  return {
    k,
    go,
    speed,
    stretch: 1 + (LAUNCH.stretch - 1) * k ** 2.5,
    thin: 1 - LAUNCH.thin * late,
    hold: ease(clamp01(k / LAUNCH.hold)),
    fov: (first ? LAUNCH.fov.first : LAUNCH.fov.behind) * late,
    shake: (first ? LAUNCH.shake.first : LAUNCH.shake.behind) * late,
  };
}

export function dropAt(t) {
  const k = clamp01(num(t) / DROP.time);
  const left = (1 - k) ** 3; // (what's left of the stretch: most of the snap is early)
  return { k, stretch: 1 + (DROP.stretch - 1) * left, thin: 1 - DROP.thin * left, fov: DROP.fov * left, done: k >= 1 };
}

// out of a crew's door, t s after its mouth starts to open: on at the way
// it went in, easing to rest (a cubic: its speed at the mouth three times
// the mean, none at its park)
export function glideAt(t) {
  const k = clamp01(num(t) / GLIDE.time);
  const left = (1 - k) ** 3;
  return { k, back: GLIDE.back * left, fov: GLIDE.fov * left, done: k >= 1 };
}
