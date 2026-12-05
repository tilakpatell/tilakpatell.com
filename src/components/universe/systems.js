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
//   how far from it, `share` its light there by the square of that.
// - in a glow, no star: the Star Wars gate alone, in the Maelstrom's glare.
//   It is a gate and no world: it does not turn, and a sun beside the
//   vortex it sits in would read as a second thing to fly to. `star` is
//   null and `light` the glow: lit as it was, never more than the old light.
// - none at all: the Wanderer, a rogue. `star` and `light` are null and its
//   share is 0: no day side, the light of space alone.
//
// A world's year: orbitYear(out) is what its distance would make it, by the
// generated worlds' own law (lib/space/year.js: Kepler's 3/2, orbits.js's revsFor).
// The hand-made worlds do not go round yet: everything that points at one
// (the nav, the lanes, the parks, saves, the wars) reads where it is from
// layout.js's POSITIONS, which stands still. worldAt(id, t) is where each
// would be, ready for the day they do (HANDOFF-universe.md, Left).
//
// WORLD_IDS → every hand-made world's id: layout.js's BODIES, and the wonders that are worlds
// systemOf(id) → { id, at, kind: 'station' | 'planet' | 'moon' | 'giant' | 'rogue',
//   star: id | null, light: id | null, out: n | null, share: 0 … WORLD_LIGHT.most,
//   year: seconds | null, spin: Spin | null } | null (spin: lib/space/spin.js's; a station holds its face)
// SYSTEMS → [{ star, worlds: [id] }]: each star's worlds, nearest first
// systemLine(id) → 'In Ember’s system, 4,100 out from its star.', for its card; '' with no star, or a station
// orbitYear(out) → seconds a turn round its star at `out`, by the generated worlds' law
// worldAt(id, t) → [x, y, z]: where it would be at t on the shared clock, going round its
//   star level with the map; where it is, for a world with no star

import { BODIES, POSITIONS } from './layout';
import { WONDERS } from './deep';
import { byId } from './universes';
import { LIGHTS, litBy, worldShare } from './lighting';
import { spinOf } from '../../lib/space/spin';
import { YEAR_CYCLE, revsAt, yearAt } from '../../lib/space/year';

const GIANTS = new Set(['gas-giant', 'ice-giant']);
const WORLD_WONDERS = WONDERS.filter((w) => GIANTS.has(w.kind) || w.kind === 'rogue');
export const WORLD_IDS = Object.freeze([...BODIES, ...WORLD_WONDERS.map((w) => w.id)]);

// (a binary's second sun is its first's system)
const starId = (light) => light.id.replace(/-2$/, '');
export const orbitYear = yearAt;

function rowOf(id) {
  const wonder = WORLD_WONDERS.find((w) => w.id === id) ?? null;
  const u = wonder ? null : byId(id);
  if (!wonder && !u) return null;
  const at = wonder ? wonder.at : POSITIONS[id];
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
  return Object.freeze({ id, at, kind, star, light: light?.id ?? null, out, share: worldShare(at, light), year: star ? orbitYear(out) : null, spin });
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

// its system in a sentence, for its card: whose it is and how far out, to the nearest hundred
// ('' for a world with no star, and for a station: its card is its page's)
const starName = (id) => (id === 'sun' ? 'the home sun' : (WONDERS.find((w) => w.id === id)?.name ?? id));
export function systemLine(id) {
  const row = ROWS.get(id);
  if (!row?.star || row.kind === 'station') return '';
  const out = (Math.round(row.out / 100) * 100).toLocaleString('en-GB');
  const name = starName(row.star);
  return `In ${name}${name.endsWith('s') ? '’' : '’s'} system, ${out} out from its star.`;
}

const TAU = 2 * Math.PI;
export function worldAt(id, t) {
  const row = ROWS.get(id);
  if (!row) return null;
  if (!row.star) return row.at;
  const s = LIGHTS.find((l) => l.id === row.star);
  const dx = row.at[0] - s.at[0];
  const dz = row.at[2] - s.at[2];
  const f = t / YEAR_CYCLE;
  const a = TAU * revsAt(Math.hypot(dx, dz)) * (f - Math.floor(f));
  const c = Math.cos(a);
  const k = Math.sin(a);
  return [s.at[0] + dx * c - dz * k, row.at[1], s.at[2] + dx * k + dz * c];
}
