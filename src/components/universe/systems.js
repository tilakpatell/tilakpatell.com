// The hand-made worlds' systems: which star each one belongs to, how far out
// from it, how much of its light it takes there, and how it turns. Pure
// numbers, tested in Node: planets.js spins each world by it, the scene
// lights each by it (lighting.js's worldShare through the key's share,
// lib/three/keySun.js), and deepspace.js lights the Wanderer by it.
//
// The owner's ask (2026-12-05): "Make it so planets spin and each planet
// including our custom planets is in a proper solar system etc. and planets
// that don't have a star see the light reflection off as they don't have a
// sun to illuminate him and different distances give different light amounts
// and speeds of orbit etc". So every hand-made world is in one of three
// states, said plainly here and nowhere else:
// - round a star: the stations, Aurelia and Glacia round the home sun; the
//   Heroes' worlds round Ember, Earthside's round Halcyon, Games by the
//   Twins; Middle-earth and the Wizarding World round Vesper, Music round
//   Chorus, Rick and Morty's world round Schism (the three suns drawn on
//   2026-12-05 where a glow with nothing at its source lit them before);
//   the Curve's worlds round the Curve's Sun. `star` is that star, `out`
//   how far from it, `share` its light there by the square of that. Lit by
//   a star is not the same as going round it: see HELD below.
// - in a glow, no star: the Star Wars gate alone, in the Maelstrom's glare.
//   It is a gate and no world: it does not turn, and a sun beside the
//   vortex it sits in would read as a second thing to fly to. `star` is
//   null and `light` the glow: lit as it was, never more than the old light.
// - none at all: the Wanderer, a rogue. `star` and `light` are null and its
//   share is 0: no day side, the light of space alone.
//
// A world's year: orbitYear(out) is what its distance makes it by the
// generated worlds' own law (lib/space/year.js: Kepler's 3/2, orbits.js's
// revsFor). A fandom's is days, so the hand-made worlds keep a longer cycle
// (year.js's WORLD_CYCLE) and go round a whole number of times in that: a
// world that goes round has `year`, the seconds one turn takes as it is flown.
//
// Which go round (WORLDS_ORBIT on): a fandom's world round its neighbourhood's
// star, level with the map, on the ring its laid place is on (layout.js's
// LAID), where worldAt(id, t) says. The scene steps them by the shared clock
// (worldsNow.js moves each world's place in layout.js's POSITIONS, in its own
// array), so what holds a world's place holds where it is now. Which are held
// still, and why, is HELD, said here and nowhere else: the gate by the
// owner's ruling (it has no star); the rest because a ring there would not fit
// (each row's `held` is its why, null for a world that goes round or has no
// star to go round).
//
// WORLDS_ORBIT: the one switch. Off, every world stands where it was laid.
// WORLD_IDS → every hand-made world's id: layout.js's BODIES, and the wonders that are worlds
// systemOf(id) → { id, at, kind: 'station' | 'planet' | 'moon' | 'giant' | 'rogue',
//   star: id | null, light: id | null, out: n | null, share: 0 … WORLD_LIGHT.most,
//   year: seconds | null, spin: Spin | null, round: boolean, held: string | null,
//   ring: { centre: [x, y, z], r, revs } | null } | null
//   (at: where it was laid, a copy; spin: lib/space/spin.js's, a station holds its face;
//   ring: a world with a star's, level at its own height, whether it goes round it or not)
// SYSTEMS → [{ star, worlds: [id] }]: each star's worlds, nearest first
// MOVERS → the ids that go round, [] with WORLDS_ORBIT off
// STATIONS_ORBIT: the stations' own. They share one ring (layout.js's RING), so they have one year
//   and turn as one, a hexagon that keeps its shape: about fourteen minutes, a unit a second.
// systemLine(id) → 'In Ember’s system, 4,100 out from its star, a year of 1.6 days.', for its
//   card (the year only for a world that goes round); '' with no star, or a station held still
// yearWords(seconds) → 'a year of 1.6 days' | 'a year of 14 hours' | 'a year of 14 minutes'
// orbitYear(out) → seconds a turn round its star at `out`, by the generated worlds' law
// worldAt(id, t, out?) → [x, y, z]: where it is at t on the shared clock, going round its
//   star level with the map; where it was laid, for a world held or with no star
// ringAt(id, t, out?) → the same for any world with a star, held or not: where it would be
//   (for what measures a ring: the keep-outs and the tests)
// roundWith(id, { x, y, z, heading }, t0, t1) → the same spot gone round with that world from t0 to t1:
//   turned about the world's star by as far as the world went, its heading with it, its height kept
//   (a park worked out beside a world keeps its side of it, its clearance of the sun and of the worlds
//   beside it, and its nose on the world). The same object for a world that does not go round, or no time

import { BODIES, LAID } from './layout';
import { WONDERS } from './deep';
import { byId } from './universes';
import { LIGHTS, litBy, worldShare } from './lighting';
import { spinOf } from '../../lib/space/spin';
import { worldRevs, worldTurn, worldYear, yearAt } from '../../lib/space/year';

const GIANTS = new Set(['gas-giant', 'ice-giant']);
const WORLD_WONDERS = WONDERS.filter((w) => GIANTS.has(w.kind) || w.kind === 'rogue');
export const WORLD_IDS = Object.freeze([...BODIES, ...WORLD_WONDERS.map((w) => w.id)]);

// (a binary's second sun is its first's system)
const starId = (light) => light.id.replace(/-2$/, '');
export const orbitYear = yearAt;

export const WORLDS_ORBIT = true;
// The stations' own switch (2026-12-05, the owner's “Yes they should orbit the world”): on, the six go
// round the home sun on the ring they share, as one; off, each is held where it was laid and says so.
export const STATIONS_ORBIT = true;

// Held still, each with its why (a row's `held`). A ring that would not fit is one that crosses
// its sector's face, sweeps something that stands still, or leaves its pocket: measured on
// 2026-12-05 from each world's laid place (systems.test.js holds every ring that is flown clear).
const STATION = 'A station keeps its place on the home ring: its switch is off.';
const POCKET = 'The pocket’s worlds keep their spiral round the Citadel: the Curve’s Sun is off to one side of it, so seven of the ten rings would leave the pocket and one would sweep the Citadel.';
const GIANT = 'A giant of the home system is a wonder: nothing carries a wonder yet, and its year would be nineteen days.';
export const HELD = Object.freeze({
  aurelia: GIANT,
  glacia: GIANT,
  rickmorty: 'The portal into the Curve stands beside it: going round, it would leave the portal behind and come back through it.',
  transformers: 'Its ring crosses its sector’s face: Ember is 6,000 from it and Cybertron 7,400 out.',
  middleearth: 'Its ring runs through the Veil’s gas.',
  potter: 'Its ring skims the Veil’s gas, 800 from its middle.',
  music: 'Its ring runs through the Cradle’s gas and crosses its sector’s face.',
  gaming: 'Its ring crosses its sector’s face: the Twins are 1,200 from it.',
});

// the point a star's worlds go round: a wonder's own place (a binary's is the point its two suns
// go round, not the sun that is the light), the home sun's the middle
const centreOf = (star) => WONDERS.find((w) => w.id === star)?.at ?? LIGHTS.find((l) => l.id === star).at;

function rowOf(id) {
  const wonder = WORLD_WONDERS.find((w) => w.id === id) ?? null;
  const u = wonder ? null : byId(id);
  if (!wonder && !u) return null;
  const at = wonder ? wonder.at : LAID[id];
  const kind = wonder ? (wonder.kind === 'rogue' ? 'rogue' : 'giant') : u.kind === 'core' ? 'station' : u.kind === 'moon' ? 'moon' : 'planet';
  // a rogue has no star, whoever's reach it drifts through
  const light = kind === 'rogue' ? null : litBy(at, { stars: LIGHTS });
  const star = light && !light.glow ? starId(light) : null;
  const out = light ? Math.hypot(at[0] - light.at[0], at[1] - light.at[1], at[2] - light.at[2]) : null;
  // (a station holds its face to the system; the gate is no world; a world with a trench
  // round its middle keeps it level, as its run is flown; the Curve's worlds are planets,
  // `moon` only in how universes.js files them)
  const spin =
    kind === 'station' || u?.portal
      ? null
      : spinOf(id, { kind: kind === 'giant' ? 'gas' : kind === 'rogue' ? 'rogue' : 'planet', ...(u?.trench ? { tilt: 0 } : {}) });
  let ring = null;
  if (star) {
    const c = centreOf(star);
    const r = Math.hypot(at[0] - c[0], at[2] - c[2]);
    ring = Object.freeze({ centre: Object.freeze([c[0], at[1], c[2]]), r, revs: worldRevs(r) });
  }
  const held = !star ? null : kind === 'station' ? (STATIONS_ORBIT ? null : STATION) : kind === 'moon' ? POCKET : (HELD[id] ?? null);
  const round = WORLDS_ORBIT && Boolean(star) && !held;
  return Object.freeze({ id, at, kind, star, light: light?.id ?? null, out, share: worldShare(at, light), year: star ? (round ? worldYear(ring.r) : orbitYear(out)) : null, spin, round, held, ring });
}

const ROWS = new Map(WORLD_IDS.map((id) => [id, rowOf(id)]));
export const systemOf = (id) => ROWS.get(id) ?? null;

export const SYSTEMS = Object.freeze(
  [...new Set([...ROWS.values()].map((r) => r.star).filter(Boolean))].map((star) =>
    Object.freeze({
      star,
      worlds: Object.freeze(
        [...ROWS.values()]
          .filter((r) => r.star === star)
          .sort((a, b) => a.out - b.out)
          .map((r) => r.id),
      ),
    }),
  ),
);

export const MOVERS = Object.freeze([...ROWS.values()].filter((r) => r.round).map((r) => r.id));

// a year in words, to two figures: days from a day up, hours under it, minutes under an hour
const two = (n) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10));
export function yearWords(seconds) {
  const days = two(seconds / 86400);
  if (seconds >= 86400) return `a year of ${days} ${days === '1' ? 'day' : 'days'}`;
  const minutes = two(seconds / 60);
  if (seconds < 3600) return `a year of ${minutes} ${minutes === '1' ? 'minute' : 'minutes'}`;
  const hours = two(seconds / 3600);
  return `a year of ${hours} ${hours === '1' ? 'hour' : 'hours'}`;
}

// its system in a sentence, for its card: whose it is and how far out,
// and its year once it has one ('' for a world with no star, and for a station that is held: its card
// is its page's; one that goes round says its ring and its year after its page's line, nav.js)
const starName = (id) => (id === 'sun' ? 'the home sun' : (WONDERS.find((w) => w.id === id)?.name ?? id));
export function systemLine(id) {
  const row = ROWS.get(id);
  if (!row?.star || (row.kind === 'station' && !row.round)) return '';
  // (to the nearest hundred; a station's ring is under a thousand out, so to the nearest ten)
  const step = row.out < 1000 ? 10 : 100;
  const out = (Math.round(row.out / step) * step).toLocaleString('en-GB');
  const name = starName(row.star);
  return `In ${name}${name.endsWith('s') ? '’' : '’s'} system, ${out} out from its star${row.round ? `, ${yearWords(row.year)}` : ''}.`;
}

const put = (out, at) => {
  out[0] = at[0];
  out[1] = at[1];
  out[2] = at[2];
  return out;
};

export function ringAt(id, t, out = [0, 0, 0]) {
  const row = ROWS.get(id);
  if (!row) return null;
  const { ring, at } = row;
  if (!ring) return put(out, at);
  const dx = at[0] - ring.centre[0];
  const dz = at[2] - ring.centre[2];
  const a = worldTurn(ring.r, t);
  const c = Math.cos(a);
  const k = Math.sin(a);
  out[0] = ring.centre[0] + dx * c - dz * k;
  out[1] = at[1];
  out[2] = ring.centre[2] + dx * k + dz * c;
  return out;
}

export function worldAt(id, t, out = [0, 0, 0]) {
  const row = ROWS.get(id);
  if (!row) return null;
  return row.round ? ringAt(id, t, out) : put(out, row.at);
}

export function roundWith(id, p, t0, t1) {
  const row = ROWS.get(id);
  if (!row?.round || t0 === t1) return p;
  const { centre, r } = row.ring;
  const a = worldTurn(r, t1) - worldTurn(r, t0);
  const c = Math.cos(a);
  const k = Math.sin(a);
  const dx = p.x - centre[0];
  const dz = p.z - centre[2];
  // (a heading grows turning left, and the worlds go round from +x toward +z: the nose turns back by as much)
  return { ...p, x: centre[0] + dx * c - dz * k, z: centre[2] + dx * k + dz * c, ...(typeof p.heading === 'number' ? { heading: p.heading - a } : {}) };
}
