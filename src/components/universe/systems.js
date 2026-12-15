// The hand-made worlds' systems: which star each one belongs to, how far out
// from it, how much of its light it takes there, and how it turns. Pure
// numbers, tested in Node: planets.js spins each world by it, the scene
// lights each by it (lighting.js's worldShare through the key's share,
// lib/three/bodyLight.js), and deepspace.js lights the Wanderer by it.
//
// The owner's ask (2026-12-05): "Make it so planets spin and each planet
// including our custom planets is in a proper solar system etc. and planets
// that don't have a star see the light reflection off as they don't have a
// sun to illuminate him and different distances give different light amounts
// and speeds of orbit etc". So every hand-made world is in one of three
// states, said plainly here and nowhere else:
// - round a star: every one. The stations, Aurelia, Glacia and the Wanderer
//   round the home sun. Each named world has its own sun and takes one
//   orbit among the Expanse's planets (lib/space/families.js).
//   The Star Wars gate goes round Lodestar, the sun the Maelstrom's
//   glare came from; the Curve's worlds round the Curve's Sun, over the
//   Citadel. `star` is that star, `out` how far from it, `share` its light
//   there by the square of that.
// - none at all: nothing, since the owner's word of 2026-12-06 ("Make sure all
//   worlds have a sun (including custom ones) and they orbit"). The Wanderer,
//   a rogue till then, is the home sun's farthest world (deep.js's `star`
//   names it); a rogue of the generated Expanse (expanse/gen) keeps the light
//   of space, as a rogue has no star by what it is. A world with no star
//   would have `star` and `light` null and a share of 0: no day side.
//
// A world's year: orbitYear(out) is what its distance makes it by the
// generated worlds' own law (lib/space/year.js: Kepler's 3/2, orbits.js's
// revsFor). A fandom's is days, so the hand-made worlds keep a longer cycle
// (year.js's WORLD_CYCLE) and go round a whole number of times in that: a
// world that goes round has `year`, the seconds one turn takes as it is flown.
//
// Which go round (WORLDS_ORBIT on): every world with a star, level with the
// map, on the ring its laid place is on (layout.js's LAID, a wonder's own
// `at` as laid), where worldAt(id, t) says. The scene steps them by the shared
// clock (worldsNow.js moves each world's place in layout.js's POSITIONS, a
// wonder's in its own `at`, in its own array), so what holds a world's place
// holds where it is now. Till 2026-12-06 the worlds whose ring did not fit
// were held still (HELD, a why each); each was laid again so it fits (a star
// moved, a nebula, a neighbourhood, Glacia: decisions/2026-12-06-every-world-
// goes-round-a-sun.md), and HELD is empty. A world is held again only with a
// measured why, said there.
//
// The stations (the portfolio's six pages) go round the home sun too, by the
// owner's yes of 2026-12-05: all six on the one ring, 205 out (140 till the
// home system grew about its bigger sun, 2026-12-09), so the same law gives
// each the same whole turns a cycle and they turn as one, a rigid hexagon, a
// year of about 25.4 minutes (0.85 a second; 14.3 and a unit before). A station
// holds its face (no spin of its own), and so does the gate.
//
// WORLDS_ORBIT: the one switch. Off, every world stands where it was laid.
// STATIONS_ORBIT: the stations' own. Off, each keeps its place on the home
// ring (its `held` says so), and every other world is as it was.
// WORLD_IDS → every hand-made world's id: layout.js's BODIES, and the wonders that are worlds
// systemOf(id) → { id, at, kind: 'station' | 'planet' | 'moon' | 'giant' | 'rogue' (a world gone round by none),
//   star: id | null, light: id | null, out: n | null, share: 0 … WORLD_LIGHT.most,
//   year: seconds | null, spin: Spin | null, round: boolean, held: string | null,
//   ring: { centre: [x, y, z], r, revs } | null } | null
//   (at: where it was laid, a frozen copy, a wonder's too, whose own `at` moves; spin: lib/space/spin.js's, a station
//   and the gate hold their face;
//   ring: a world with a star's, level at its own height, whether it goes round it or not)
// SYSTEMS → [{ star, worlds: [id] }]: each star's worlds, nearest first
// MOVERS → the ids that go round, [] with WORLDS_ORBIT off
// systemLine(id) → 'In Ember’s system, 4,100 out from its star, a year of 1.6 days.', for its
//   card (the year only for a world that goes round); '' with no star, or a station held still
// yearWords(seconds) → 'a year of 1.6 days' | 'a year of 14 hours' | 'a year of 14 minutes'
// orbitYear(out) → seconds a turn round its star at `out`, by the generated worlds' law
// worldAt(id, t, out?) → [x, y, z]: where it is at t on the shared clock, going round its
//   star level with the map; where it was laid, for a world held or with no star
// ringAt(id, t, out?) → the same for any world with a star, held or not: where it would be
//   (for what measures a ring: the keep-outs and the tests)

import { BODIES, HOME_AT, LAID } from './layout';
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
export const STATIONS_ORBIT = true;

// Held still, each with its why (a row's `held`): none now. A ring that would not fit is one that leaves its
// neighbourhood's own sectors, sweeps something that stands still, or leaves its pocket (worldRings.test.js
// holds every ring that is flown clear). The stations' row is their switch's.
const STATION = 'A station keeps its place on the home ring: the owner’s ruling.';
// (Earth, the `travel` world, is home: the middle of the stations' ring and the map's origin. It goes round the
// Sun once a real year, which is no motion at all in a visit, and everything that measures from home would go
// with it: it is held.)
export const HELD = Object.freeze({ travel: 'It is home: the stations go round it, and its year is a real one.' });

// the point a star's worlds go round: a wonder's own place (a binary's is the point its two suns
// go round, not the sun that is the light), the home sun's the middle
const centreOf = (star) => WONDERS.find((w) => w.id === star)?.at ?? LIGHTS.find((l) => l.id === star).at;
// (a station goes round home, the middle of its ring, whatever lights it: layout.js's HOME_AT, where the home sun
// stands today)
// And so does a wonder that went round the home sun while it stood at home (Aurelia, Glacia, the Wanderer): they are
// custom worlds, on hold until each goes to its real host (realPlaces.js), and till then they keep the rings they
// were laid on, round home, so nothing they sweep or keep clear moves. Earth alone goes round the Sun, and is held.
const ringCentre = (kind, star, id) => (kind === 'station' || (star === 'sun' && id !== 'travel') ? HOME_AT : centreOf(star));

function rowOf(id) {
  const wonder = WORLD_WONDERS.find((w) => w.id === id) ?? null;
  const u = wonder ? null : byId(id);
  if (!wonder && !u) return null;
  // (a wonder's own `at` moves as it goes round: its row keeps where it was laid)
  const at = wonder ? Object.freeze([...wonder.at]) : LAID[id];
  // (a wonder that names its star is that star's world: the Wanderer, a rogue caught by the home sun; one that
  // named none and was a rogue would be lit by nothing)
  const named = wonder?.star ? LIGHTS.find((l) => l.id === wonder.star) : null;
  const rogue = wonder?.kind === 'rogue' && !named;
  const kind = wonder ? (rogue ? 'rogue' : wonder.kind === 'rogue' ? 'planet' : 'giant') : u.kind === 'core' ? 'station' : u.kind === 'moon' ? 'moon' : 'planet';
  const light = rogue ? null : (named ?? litBy(at, { stars: LIGHTS }));
  const star = light && !light.glow ? starId(light) : null;
  const out = light ? Math.hypot(at[0] - light.at[0], at[1] - light.at[1], at[2] - light.at[2]) : null;
  // (a station holds its face to the system; the gate is no world; a world with a trench
  // round its middle keeps it level, as its run is flown; the Curve's worlds are planets,
  // `moon` only in how universes.js files them)
  // (a caught rogue keeps the turn it had)
  const spin =
    kind === 'station' || u?.portal
      ? null
      : spinOf(id, { kind: kind === 'giant' ? 'gas' : wonder?.kind === 'rogue' ? 'rogue' : 'planet', ...(u?.trench ? { tilt: 0 } : {}) });
  let ring = null;
  if (star) {
    const c = ringCentre(kind, star, id);
    const r = Math.hypot(at[0] - c[0], at[2] - c[2]);
    ring = Object.freeze({ centre: Object.freeze([c[0], at[1], c[2]]), r, revs: worldRevs(r) });
  }
  const held = !star ? null : kind === 'station' ? (STATIONS_ORBIT ? null : STATION) : (HELD[id] ?? null);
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

// a year in words, to two figures: days from a day up, hours under it
const two = (n) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10));
export function yearWords(seconds) {
  const days = two(seconds / 86400);
  if (seconds >= 86400) return `a year of ${days} ${days === '1' ? 'day' : 'days'}`;
  const hours = two(seconds / 3600);
  if (seconds >= 3600) return `a year of ${hours} ${hours === '1' ? 'hour' : 'hours'}`;
  const minutes = two(seconds / 60);
  return `a year of ${minutes} ${minutes === '1' ? 'minute' : 'minutes'}`;
}

// its system in a sentence, for its card: whose it is and how far out, to the nearest hundred (ten,
// under a thousand: a station's 210), and its year once it has one ('' for a world with no star, and
// for a station held still: its card is its page's)
const starName = (id) => (id === 'sun' ? 'the Sun' : (WONDERS.find((w) => w.id === id)?.name ?? id));
const rounded = (d) => {
  const to = d < 1000 ? 10 : 100;
  return (Math.round(d / to) * to).toLocaleString('en-GB');
};
export function systemLine(id) {
  const row = ROWS.get(id);
  if (!row?.star || (row.kind === 'station' && !row.round)) return '';
  // (what goes round home goes round Earth: a station, and till it goes to its own host a wonder that went round the
  // home sun while it stood there. Its distance is its ring's, from Earth, not the Sun's)
  if (row.ring && row.ring.centre[0] === HOME_AT[0] && row.ring.centre[2] === HOME_AT[2] && id !== 'travel') return `Round Earth, ${rounded(row.ring.r)} out${row.round ? `, ${yearWords(row.year)}` : ''}.`;
  const out = rounded(row.out);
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
