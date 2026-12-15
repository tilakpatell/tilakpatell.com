// Flying down into a planet's air to land, as plain numbers (no three.js),
// so it's tested in Node: scene.js asks it whether the ship is going in,
// footScene.js flies the way down it gives, and reentry.js draws the show
// from its timeline.
//
// Every fandom planet has air round it, out to AIR of its radius (the halo
// planets.js draws reaches exactly as far, so what glows round a planet is
// what you fly into). Come down through it at a normal speed and it takes
// the ship: a glide on round the planet to a spot ahead of where it went
// in, slowing to a stop over it, then a settle straight down onto the
// planet's landing. Come down through it too fast (boosting) and nothing
// takes the ship: it carries on into the ground and ship.js's step() calls
// it a crash, as it always has. The stations, the Star Wars gate and
// anything airless have no air, so nothing changes for them.
//
// The way down is in the planet's own frame, as foot.js has it: its middle
// at the origin, a point on the ground as a unit vector out from it (n),
// and a height above the ground (h).

import { facingAlong, rotate as about, vec } from './foot';
import { NOSE, fromAngles, rotate } from './orient';
import { PLANETS } from './ship';
import { byId } from './universes';

const { dot, cross, add, scale, len, unit } = vec;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 0 before a, 1 after b, easing in and out between
const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export const AIR = 1.2; // the air's top as a share of a planet's radius (planets.js's halo reaches exactly as far and will import this)

export const ENTRY = {
  fast: 10, // map units/s: any faster through the air is no landing; the ship carries on and crashes (SHIP.cruise 3.3, SHIP.boost 12)
  sink: 0.15, // map units/s toward the planet's middle, at least, to count as going in (skimming the top isn't)
  clear: 1.5, // map units over the air's top a ship takes off to (and waits at, while it's down), so it's well out of it
  arc: [0.22, 0.85], // radians round the planet from where it went in to the spot: least, most
  lean: 0.6, // radians, at most, the spot leans toward the day side
  day: 0.5, // dot(spot, light) it leans toward: no lean once it's that far into the day
  glide: 4.6, // seconds from the air's top to over the spot
  settle: 1.3, // seconds from over the spot down onto it
};

// the planets with air to fly into and a landing under it: not the
// stations, not the gate (flown into, it's a jump), nothing airless
export const LANDABLE = PLANETS.filter((p) => {
  const u = byId(p.id);
  return u.kind !== 'core' && !u.portal && !u.airless;
});

export const airTop = (p) => p.r * AIR;

const posOf = (s) => [s.x, s.y, s.z];

// Which way the ship is actually going, and how fast, in the map's axes:
// along its nose at its speed, with the climb step() reports (its nose's
// share and the lift that eases it back from the ceiling), or worked out
// the same way for a ship that hasn't been stepped yet.
export function velocityOf(s) {
  const f = rotate(fromAngles(s.heading, s.pitch || 0, s.bank || 0), NOSE);
  const v = s.speed || 0;
  const vy = typeof s.vy === 'number' ? s.vy : f[1] * v + (s.lift || 0);
  return [f[0] * v, vy, f[2] * v];
}

// Where the segment from a to b first meets a sphere (its middle c, radius R) from outside it: the point, or null
// (a already inside it, the segment short of it, wide of it, or going away from it)
export function crossing(a, b, c, R) {
  const off = add(a, c, -1);
  const c0 = dot(off, off) - R * R;
  if (c0 < 0) return null;
  const d = add(b, a, -1);
  const A = dot(d, d);
  if (A < 1e-12) return null;
  const B = dot(off, d);
  if (B >= 0) return null;
  const disc = B * B - A * c0;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / A;
  return t >= 0 && t <= 1 ? add(a, d, t) : null;
}

// Whether the ship is going into a planet's air this frame: the first one
// (of `planets`) it's inside the air of and coming down through. 'enter'
// is a landing; 'hot'
// is too fast for one, so nothing takes it and it carries on to crash (the
// HUD says so while it's in the air). With where it went in (n, out from
// the middle, and h, its height above the ground) and how (vel), for the
// way down. Null when it isn't going into any.
// With `prev`, the ship as it was a frame before: the segment flown from it, so air crossed between two frames (a
// small moon's, at the boost, or in a slow frame), or the ship stopped against the solid under it by the step, still
// goes in, where the segment met the air's top and at the speed it came in at (prev's)
export function entering(s, planets = LANDABLE, prev = null) {
  const pos = posOf(s);
  const from = prev ? posOf(prev) : null;
  for (const p of planets) {
    const hit = from ? crossing(from, pos, p.at, airTop(p)) : null;
    if (hit) {
      const n = unit(add(hit, p.at, -1));
      const vel = velocityOf(prev);
      const sink = -dot(vel, n);
      if (sink < ENTRY.sink) continue;
      const speed = len(vel);
      return { id: p.id, kind: speed > ENTRY.fast ? 'hot' : 'enter', speed, sink, n, h: airTop(p) - p.r, vel };
    }
    const off = add(pos, p.at, -1);
    const d = len(off);
    if (d >= airTop(p) || d < 1e-9) continue;
    const n = scale(off, 1 / d);
    const vel = velocityOf(s);
    // (skimming along the top, or climbing out, isn't going in)
    const sink = -dot(vel, n);
    if (sink < ENTRY.sink) continue;
    const speed = len(vel);
    return { id: p.id, kind: speed > ENTRY.fast ? 'hot' : 'enter', speed, sink, n, h: d - p.r, vel };
  }
  return null;
}

// What entering() will say should the ship hold its course into the air of
// `p` (one of LANDABLE), if it gets there within `within` seconds: the
// same, where its line first meets the air's top, and `t`, the seconds
// till then. Null if it's in the air already, isn't closing on it, passes
// it by, gets there later, or would only skim in (so scene.js can fetch
// the place it'll come down on before it's there: footScene.js's prefetchAt)
export function entryAhead(s, p, within = 2) {
  const off = add(posOf(s), p.at, -1);
  const top = airTop(p);
  const d = len(off);
  if (d < top) return null;
  const vel = velocityOf(s);
  // (where the line from the ship along vel meets the sphere of the air's
  // top: the nearer root of |off + vel·t| = top)
  const b = dot(off, vel);
  if (!(b < 0)) return null;
  const a = dot(vel, vel);
  const disc = b * b - a * (d * d - top * top);
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (!(t <= within)) return null;
  const n = unit(add(off, vel, t));
  const sink = -dot(vel, n);
  if (sink < ENTRY.sink) return null;
  const speed = len(vel);
  return { id: p.id, kind: speed > ENTRY.fast ? 'hot' : 'enter', speed, sink, n, h: top - p.r, vel, t };
}

// What the place the ship's coming down on is foreseen from (scene.js's
// look-ahead, footScene.js's prefetchAt), at `p` (one of LANDABLE):
// entryAhead's word while it's out of the air and heading in; once it's in
// and nothing's taken it yet (too fast for now, or skimming the top),
// entering()'s, or where it is and how it's going. Either way at the speed
// it must be down to before the air will take it (no more than
// ENTRY.fast): one too fast slows, as the HUD tells it to, and how far on
// it comes down goes by the speed it goes in at (entrySpot). Null out of
// the air and not into it within `within` seconds.
export function entryGuess(s, p, within = 2) {
  let e = entryAhead(s, p, within);
  const off = add(posOf(s), p.at, -1);
  const d = len(off);
  if (!e && d < airTop(p) && d > 1e-9) {
    const vel = velocityOf(s);
    e = entering(s, [p]) ?? { id: p.id, kind: 'skim', speed: len(vel), sink: -dot(vel, off) / d, n: scale(off, 1 / d), h: d - p.r, vel };
  }
  return e && { ...e, speed: Math.min(e.speed, ENTRY.fast) };
}

// Where an entry comes down: on ahead along the ship's ground track from
// where it went in (n), as far round as a ship slowing from `speed` to a
// stop over the glide would go (held to ENTRY.arc), so you land roughly
// where you were heading. Then, should that be on the night side of
// `light` (a unit direction toward the sun), leaned round toward the day,
// by no more than ENTRY.lean. { n: the spot, f: the way it's heading along
// the ground when it gets there }.
export function entrySpot({ n, track, light = null, speed, R }) {
  const arc = clamp((speed * ENTRY.glide * 0.5) / R, ENTRY.arc[0], ENTRY.arc[1]);
  // (straight down, any way along the ground will do)
  const ahead = facingAlong(n, track);
  let spot = unit(add(scale(n, Math.cos(arc)), ahead, Math.sin(arc)));
  if (light) {
    const lit = dot(spot, light);
    if (lit < ENTRY.day) {
      const lean = Math.min(ENTRY.lean, Math.acos(clamp(lit, -1, 1)) - Math.acos(ENTRY.day));
      // round the great circle toward the light (from right under the night
      // side, every way is toward it: on the way it was going)
      const k = cross(spot, light);
      const axis = len(k) > 1e-6 ? unit(k) : unit(cross(spot, facingAlong(spot, ahead)));
      spot = unit(about(spot, axis, lean));
    }
  }
  const k = cross(n, spot);
  const f = len(k) > 1e-6 ? unit(cross(unit(k), spot)) : facingAlong(spot, track);
  return { n: spot, f };
}

// The way down, in the planet's frame: from where it went in (nE, hE above
// the ground) to over the spot (nS, hH above it), then down to `rest` (the
// ship's middle above the ground, parked). Over the glide its ground point
// goes round the great circle from nE to nS, slowing to a stop over the
// spot (as fast at the start as the ship came in, when entrySpot's arc
// isn't held), and its height falls fast at first and levels off at the
// hover (in already lower than that, it stays at the height it came in
// at); then it settles straight down. It never goes back up, but for a
// ship that came in lower than `rest`, which rises to it: it always ends
// parked there, never under the ground. `track`, the ship's velocity, says
// which way round to go should the spot be right the other side of the
// planet. { T, at(t) → { n, h, p, settling, done } }, t in seconds from
// the air's top.
export function entryPath({ nE, hE, nS, hH, rest, R, track = null }) {
  const G = ENTRY.glide;
  const S = ENTRY.settle;
  const T = G + S;
  const from = unit(nE);
  const to = unit(nS);
  // (never up: the hover no higher than it came in; but never under
  // `rest`, so a ship that came in that low parks where it should rather
  // than with its hull in the ground)
  const hover = Math.max(rest, Math.min(hH, hE));
  const k = cross(from, to);
  const theta = Math.atan2(len(k), dot(from, to));
  let axis = k;
  if (len(axis) < 1e-6) {
    // the spot where it went in, or right the other side: round the way it was going, or any way
    axis = track ? cross(from, track) : [0, 0, 0];
    if (len(axis) < 1e-6) axis = cross(from, facingAlong(from, [0, 1, 0]));
  }
  axis = unit(axis);
  const point = (n, h, settling, done) => ({ n, h, p: scale(n, R + h), settling, done });
  const at = (t) => {
    t = clamp(t, 0, T);
    if (t <= G) {
      const g = t / G;
      const u = 1 - (1 - g) ** 2; // the ground covered, slowing to a stop over the spot
      return point(unit(about(from, axis, theta * u)), hover + (hE - hover) * (1 - g) ** 3, false, false);
    }
    return point([...to], hover + (rest - hover) * smooth(0, 1, (t - G) / S), true, t >= T);
  };
  return { T, at };
}

// The show's numbers, t seconds into an entry, each 0 … 1: the burn of
// hitting the air (the bow shock, the sparks, the rumble), the cloud deck
// rushing past and the white-out at its thickest, the sky coming up from
// black to the landing's own, the camera's shake, and whether it's out
// under the clouds yet (when the place's name comes up). All of it over
// the glide; by the settle it's clear sky.
export function fxAt(t) {
  const G = ENTRY.glide;
  const burn = smooth(0, 0.5, t) * (1 - smooth(0.38 * G, 0.6 * G, t));
  const cloud = smooth(0.45 * G, 0.62 * G, t) * (1 - smooth(0.62 * G, 0.8 * G, t));
  const white = 0.85 * smooth(0.52 * G, 0.62 * G, t) * (1 - smooth(0.62 * G, 0.74 * G, t));
  const sky = smooth(0.1 * G, 0.7 * G, t);
  return { burn, cloud, white, sky, shake: Math.min(1, burn * 0.6 + cloud * 0.25), title: t >= 0.75 * G };
}

// Diving into a planet from the map: a generated one (a rocky planet or moon
// out in the endless universe), or a fandom planet flown into on the way to
// its world. It plays the same show as footScene's entry, quicker: the glide
// alone, `quick` times as fast, so it's T seconds from the air's top to over
// the spot. At `hand` seconds, behind the cloud's white-out, the route goes:
// a generated planet's to the planet flight's page, which starts low over
// that spot, a fandom planet's into its world (the page's own way in, as E's
// is); the scene never sets the ship down itself. It never goes nearer
// the ground than `hover` of the radius, and if the page hasn't gone
// `giveUp` seconds after the hand-off (a frozen page, a lost event), the
// ship is put back over the air, flying on.
export const DIVE = {
  T: 2.4, // seconds, the air's top to over the spot (the spec's two to three)
  hand: 2.1, // seconds in: the route changes, behind the white-out (which peaks at 0.62 × ENTRY.glide / quick, 2.04 s)
  quick: 1.4, // times as fast as a fandom planet's show
  hover: 0.06, // of the radius: the lowest it goes
  giveUp: 4, // seconds after the hand-off before it flies on
  thicken: 0.3, // seconds past the hand-off the white-out takes to thicken from where it was to whole, under the page's fade
};

// The show's numbers t seconds into a dive: fxAt's, played `quick` times as
// fast, so the white-out is at its thickest just before the hand-off
export const diveFx = (t) => fxAt(t * DIVE.quick);

// The numbers the show plays t seconds into a dive: diveFx's to the hand-off,
// then held there (the route has gone, or goes this very frame, however late
// a slow frame reads it), the white-out thickening on to whole over
// DIVE.thicken under the page's fade. Held at its hand-off reading alone, a
// fifth of the scene showed through the fade's first frames, the ship
// stopped dead over the ground; read past it on a slow hand-off frame, the
// cloud cleared onto that ground for a frame.
export function diveHeldFx(t) {
  const fx = diveFx(Math.min(t, DIVE.hand));
  if (!(t > DIVE.hand)) return fx;
  return { ...fx, white: fx.white + (1 - fx.white) * smooth(DIVE.hand, DIVE.hand + DIVE.thicken, t) };
}

// The way down flown in one shot: a generated planet's dive whose ground is made behind it (the
// world it lands in, built while the map still draws: pages/Universe.jsx), so the ship is never
// put behind a loading card. Till the hand-off it's the dive's own show, in the planet's air (`air`,
// lib/space/descentAir.js: how hot, how much cloud, how rough; none of either where there is no air).
// From the hand-off it holds in the cloud for as long as the ground takes: the puffs still rushing
// by, space and the ground gone into the murk behind the ship (`murk`: veils the show stands behind
// it, reentry.js, so the ship is seen and what is past it is not), a thinner veil over the lens
// thinning and thickening as cloud does, the air still shaking it. Let go (`release`, the time the ground was ready), the view goes whole
// over DIVE.thicken, and the world under it changes behind that. With no air there is nothing to
// hold in: the ship stands off over the ground on its engines, and the view goes to their braking
// glare over the same DIVE.thicken as it is let go.
//   HOLD.white: how thick the veil over the lens is held; breathe and period: how far it thins and
//     thickens, and how often (s); murk: how much of what is behind the ship is gone; settle: s from
//     the hand-off to the hold; shake: the air's, held
export const HOLD = { white: 0.36, breathe: 0.09, period: 2.7, murk: 0.95, settle: 0.6, shake: 0.24 };

export function descentFx(t, { air = null, release = null } = {}) {
  const burnK = air ? air.burn : 1;
  const deck = air ? air.deck : 1;
  const gust = air ? air.gust : 0.5;
  // (a thin deck is still fallen through: a veil's worth at the least, where there is air at all)
  const thick = air?.airless ? 0 : 0.35 + 0.65 * deck;
  const base = diveFx(Math.min(t, DIVE.hand));
  const rough = 0.7 + 0.6 * gust;
  let burn = base.burn * burnK;
  let cloud = base.cloud * thick;
  let white = base.white * thick;
  // (the murk comes up with the cloud: by the deck's thickest, most of what is past the ship has gone)
  let murk = air && !air.airless ? HOLD.murk * base.cloud : 0;
  let shake = Math.min(1, (burn * 0.6 + cloud * 0.25) * rough);
  // (the hold runs from the hand-off till it is let go, and what it had come to then is kept under
  // the view going whole: let go at the hand-off itself, there is no hold, and it's the dive's show)
  const th = release != null ? Math.min(t, release) : t;
  if (th > DIVE.hand) {
    const k = smooth(DIVE.hand, DIVE.hand + HOLD.settle, th);
    const held = th - DIVE.hand;
    // (two slow waves out of step: cloud thinning and thickening, never a pulse)
    const wave = 0.6 * Math.sin((held * 2 * Math.PI) / HOLD.period) + 0.4 * Math.sin((held * 2 * Math.PI) / (HOLD.period * 0.37) + 1.3);
    cloud += (thick - cloud) * k;
    white += ((HOLD.white + HOLD.breathe * wave) * thick - white) * k;
    if (air && !air.airless) murk += (HOLD.murk - murk) * k;
    burn *= 1 - k;
    const gusting = 0.65 + 0.35 * Math.sin(held * 1.9 + 0.7) * Math.sin(held * 0.63);
    shake += (HOLD.shake * rough * gusting * (air?.airless ? 0.35 : 1) - shake) * k;
  }
  if (release != null && t > release) white += (1 - white) * smooth(release, release + DIVE.thicken, t);
  // (a body with no air of its own given, a fandom planet's, plays the show as it always was: no murk)
  return { ...base, burn, cloud, white, shake: Math.max(0, Math.min(1, shake)), ...(air ? { murk } : null) };
}

// Whether a descent let go at `release` has gone whole by t
export const descentWhole = (t, release) => release != null && t >= release + DIVE.thicken;

// The fandom planets whose world brings a ship come in too fast down itself, a crash inside the world
// (Hogwarts’ world/landing.js, Hobbiton’s shire/landing.js, Dot Matrix’s beach, dotmatrix/landing.js;
// cutscene/wayIn.js’s LIVE, its test keeping the two the same): flown into hot, the dive goes on all
// the same (landing/sceneLanding.js), out of hand (roughFx), and hands on into the world to crash
// there, not into the planet’s ball
export const LIVE_CRASH = new Set(['potter', 'middleearth', 'gaming']);

// The show come in too fast: diveHeldFx’s, its fire hotter and on longer, the air shaking it hard
export function roughFx(t) {
  return roughen(diveHeldFx(t), t);
}

// (a show's numbers at t, come in too fast: the one-shot way down's too, descentFx's. `k`: how much
// there is to burn in, the air's own burn, 1 where the show is the full one)
export function roughen(fx, t, k = 1) {
  const burn = Math.min(1, fx.burn * 1.35 + 0.25 * k * smooth(0, 0.3, t) * (1 - smooth(1.2, 1.8, t)));
  return { ...fx, burn, shake: Math.min(1, fx.shake * 1.8 + 0.35 * smooth(0, 0.4, t)) };
}

// Where a dive comes down to: on ahead along the track, as an entry's
// spot, with no lean to the day (the flight's sun is always up)
export const diveSpot = ({ n, track, speed, R }) => entrySpot({ n, track, speed, R, light: null });

// The way down, in the planet's frame, over the dive's T seconds: an
// entry's glide from where it went in (nE, hE above the ground) to over the
// spot (nS), levelling off at the hover, and held there at the end (never
// the settle: the flight sets it down). { T, at(t) }, as entryPath's.
export function divePath({ nE, hE, nS, R, track = null, minHover = 0 }) {
  // The Destroyer's bow must clear even a moon smaller than its hull.
  const hover = Math.max(DIVE.hover * R, minHover);
  const path = entryPath({ nE, hE, nS, hH: hover, rest: hover, R, track });
  return { T: DIVE.T, at: (t) => path.at((Math.min(t, DIVE.T) * ENTRY.glide) / DIVE.T) };
}

// Down into a body nothing comes down on (a giant: there's no ground under its
// clouds; a pocket universe's planet, which nothing lands on): its air takes
// the ship as a landing's does, but there's no spot to slow to. On round
// the way it was heading, as fast as it came, and down as fast as it was
// sinking, then steeper and steeper, into the cloud tops or the ground T
// seconds on, where the crash takes it (scene.js's startCrash). The show plays
// the burn and the cloud deck coming up at it, never the white-out: the crash
// is to be seen. `arc` (radians round the planet, least and most) is as far
// as a ship going `along` the ground would go over `reach` of the T.
export const CRUSH = { T: 1.8, arc: [0.02, 0.3], reach: 0.5, clear: 0.15 }; // (clear: the share of T, at its end, the burn and the deck thin over)

// The way down into it, in the planet's frame, as divePath's: from where it
// went in (nE, hE above the ground) round the great circle the way it was
// going (`track`) and down to the ground at T, held there after. It sets off
// as the ship was flying, so nothing jumps the frame the air takes it: round
// at the pace it was going along the ground, slowing as it turns down (the
// share of the way round covered goes c·g + (1 − c)·g², g the share of T,
// c ≤ 2 matching its pace there), and down at the pace it was sinking at, no
// faster than an even fall to the ground, then steeper (the height falls as
// hE × (1 − b·g − (1 − b)·g²), b ≤ 1 matching its sink): steepening to the end,
// and never under the ground. `speed` is the ship's, `track` its way.
// { T, at(t) → { n, h, p, done } }
export function crushPath({ nE, hE, R, track = null, speed = 0 }) {
  const from = unit(nE);
  const ahead = facingAlong(from, track ?? [0, 1, 0]);
  const way = track && len(track) > 1e-9 ? unit(track) : null;
  // its pace in, and along the ground
  const sink = way ? Math.max(0, -dot(way, from)) * speed : 0;
  const along = way ? len(add(way, scale(from, -dot(way, from)))) * speed : 0;
  const h0 = Math.max(0, hE);
  const theta = clamp((along * CRUSH.T * CRUSH.reach) / (R + h0), CRUSH.arc[0], CRUSH.arc[1]);
  const c = clamp((along * CRUSH.T) / ((R + h0) * theta), 0, 2);
  const b = h0 > 1e-9 ? clamp((sink * CRUSH.T) / h0, 0, 1) : 0;
  const axis = unit(cross(from, ahead));
  const at = (t) => {
    const g = clamp(t / CRUSH.T, 0, 1);
    const n = unit(about(from, axis, theta * (c * g + (1 - c) * g * g)));
    const h = h0 * Math.max(0, 1 - b * g - (1 - b) * g * g);
    return { n, h, p: scale(n, R + h), done: g >= 1 };
  };
  return { T: CRUSH.T, at };
}

// The show's numbers t seconds into it: the burn lit as it hits the air and
// held (it's not slowing), the cloud deck coming up at it over the second
// half, no white-out, the sky coming up from black, and the shake building
// to the end. The burn and the deck thin over the last of it (CRUSH.clear),
// the ship through them onto what it meets: the show goes as the crash takes
// over, and held whole to the end they went from the whole view in a frame,
// the crash's flash not come yet. All 0 … 1, as fxAt's.
export function crushFx(t) {
  const T = CRUSH.T;
  const through = 1 - smooth((1 - CRUSH.clear) * T, T, t);
  const lit = smooth(0, 0.35, t);
  const deck = smooth(0.4 * T, 0.85 * T, t);
  const sky = smooth(0.1 * T, 0.8 * T, t);
  // (the shake from the air as it was, building on to the crash's own: through the deck is not out of the air)
  return { burn: lit * through, cloud: deck * through, white: 0, sky, shake: Math.min(1, lit * 0.5 + deck * 0.3 + 0.3 * smooth(0, T, t)), title: false };
}

// The cloud deck a fandom planet's way down comes through, and the page's
// fade after it: the colour of its air (the halo that glows round it on the
// map, what you fly into), well toward white, as '#rrggbb'.
export const DECK_WHITE = 0.6; // the share of white
const hex = (c) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c ?? ''));
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
};
export function deckOf(id) {
  const u = byId(id);
  const rgb = hex(u?.air?.colour) ?? hex(u?.rim) ?? hex(u?.swatch) ?? [233, 238, 244];
  return `#${rgb.map((v) => Math.round(v + (255 - v) * DECK_WHITE).toString(16).padStart(2, '0')).join('')}`;
}
