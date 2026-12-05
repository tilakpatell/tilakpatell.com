// One star system, made from its seed alone, so the sector generator (and a
// later one that stacks sectors in 3D) builds every system the same way: the
// star, who holds it, its planets; then the moons, ring bands and reach that
// the flight and the map need. Moons and rings have streams of their own, so
// a planet's own stream is never touched. Pure (no three.js).
//
// cultureOf(rng, d) → 'core' | 'rim' | 'drift', by distance d from the middle
// localFactions(rng, id, d) → [{ id: '<sector id>:f<k>', name }]
// systemAt(sSeed, { id, i, at, d, band, local }) → a system (sector.js's
//   shape); id is the sector's, at is the system's place, height included
// starOf(sSeed, d) → { class, color, size }: the star systemAt gives that seed, and nothing else
//   made (the sky's far stars are systems read this way: space.js's leadSystems)
// planetsOf(sysId, sysSeed, at, star, culture) → the planets, each a whole reach (its moons' and rings')
//   and 40 to 400 clear of the one inside it; `slot`, where it differs from `orbit`, is the orbit the
//   old, closer law gave it, which the system's claim is measured by
// moonsOf(planet) → [{ id: '<planet id>:k', k, name, type: 'rocky' | 'icy',
//   seed, radius, orbit, phase, revs, tilt, mined? }]: its `moons` moons within 4.4 r, and a
//   giant's 0 to OUTER.most outer ones past them (out to 6.4 r); a moon one in ten (MINED) mined out;
//   moons whose orbits leave no room for a park between them turn in step (moonLanes.js's inStep), but the roster's;
//   the roster's thirteen seeded planets (lib/space/worldTables.js) keep theirs as they were
// ringBandOf(planet) → { inner, outer } | null
// systemReach(system) → how far from its star anything in it reaches
// systemClaim(system) → the system's claim on the space round its star: its reach by its planets'
//   slots, which the generator places everything round a system by (its stations, fields and comets,
//   the lattice's things, the sector's lists, its gargantuan, a system beside a hand-made place), so
//   none of it moved when the planets were spaced out
// addBodies(sector) → a copy whose systems have reach and claim and whose planets have
//   centre, revs, moonList and ringBand; nothing it had changes

import { SEEDED_EXPANSE } from "../../../lib/space/worldTables.js";
import { inStep } from "./moonLanes";
import { extentOf } from "./extent";
import { designation, nameOf } from "./names";
import { revsFor } from "./orbits";
import {
  hash64,
  int,
  moonSeed,
  pick,
  planetSeed,
  range,
  rngOf,
  weighted,
} from "./seed";
import {
  FACTION_KINDS,
  PLANET_TYPES,
  STAR_CLASSES,
  hazardWeights,
} from "./tables";

const ORBIT_MAX = 2600;
// the widest a system's reach may be, its planets spaced out (expanse/scene/expanse.js's MOST_REACH is this
// and near.js's AHEAD of the biggest body there is)
export const WIDE_MAX = 6500;
const ICY = { ice: 0.8, gas: 0.5, ringed: 0.6 };
const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
const GIANTS = new Set(["gas", "ringed"]);
// a giant's outer moons: up to `most` more, between `from` and `to` of its radius
export const OUTER = Object.freeze({ most: 3, from: 4.4, to: 6.4 });
// one moon in ten was mined out by someone long gone: rigs, scars and debris (its own stream)
export const MINED = 0.1;
const minedOf = (seed) => (rngOf(hash64(seed, "mined"))() < MINED ? { mined: true } : {});
// (the thirteen planets the flight's roster flies keep their moons as they were: none added, none mined)
const ROSTER = new Set(SEEDED_EXPANSE.map(([id]) => id));
const held = (planet) => ROSTER.has(String(planet.id).toLowerCase());
// (and the systems those planets are in, whose planets go round where they always did)
const ROSTER_SYSTEMS = new Set(SEEDED_EXPANSE.map(([id]) => id.slice(0, id.lastIndexOf(":"))));

// planetsOf makes each planet's moons and ring to lay it by its whole reach, and keeps them here
// for addBodies, which a sector's planets go to next (space.js's built, sector.js): it hands them on
// once and forgets them, rather than making them again (twice over, a sector cost a fifth more)
const MADE = new WeakMap();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function cultureOf(rng, d) {
  if (d <= 2) return "core";
  if (d <= 6) return rng() < 0.15 * (d - 2) - 0.1 ? "drift" : "rim";
  return rng() < 0.15 ? "rim" : "drift";
}

export function localFactions(rng, id, d) {
  return Array.from({ length: int(rng, 1, 2) }, (_, k) => {
    const name = `${nameOf(rng, cultureOf(rng, d))} ${pick(rng, FACTION_KINDS)}`;
    return { id: `${id}:f${k}`, name };
  });
}

export function planetsOf(sysId, sysSeed, at, star, culture) {
  const rng = rngOf(hash64(sysSeed, "planets"));
  const want = int(rng, 1, 7);
  const laid = [];
  // Two orbits are kept for each planet. `orbit` is laid by the law the generator always had, two of
  // the bigger neighbour's radii and 40 to 400 on: it says how many planets a system has (those inside
  // ORBIT_MAX) and is the planet's `slot`, which the system's claim on the space round it is measured
  // by (systemClaim), so nothing placed by that claim moves. `wide` is where the planet goes round:
  // each a whole reach, its moons' and rings', and the same 40 to 400, clear of the one inside it, so
  // no planet passes through a neighbour's moons. The systems the flight's roster flies keep the old law,
  // and so does the Core's own sector, E:0,0, whose systems stand among the hand-made places and clear of
  // the arrival's line of sight by the reach they had.
  const keep = ROSTER_SYSTEMS.has(String(sysId).toLowerCase()) || /^e:0,0:/i.test(String(sysId));
  let orbit = star.size * 3,
    lastR = 0;
  let wide = orbit,
    lastOut = 0;
  for (let j = 0; j < want; j++) {
    const seed = planetSeed(sysSeed, j);
    const pr = rngOf(seed);
    const kind = weighted(pr, PLANET_TYPES);
    const radius = Math.round(range(pr, ...kind.radius));
    const gap = j ? range(pr, 40, 400) : 0;
    if (j) orbit += 2 * Math.max(radius, lastR) + gap;
    if (orbit > ORBIT_MAX) break;
    // (every draw in the order it always was, so a planet's name, colour, moons and rings are as they were)
    const a = pr() * Math.PI * 2;
    const name = nameOf(pr, culture);
    const color = pick(pr, kind.colors);
    const y = range(pr, -40, 40);
    const moons = int(pr, ...kind.moons);
    const rings = pr() < kind.rings;
    const body = { id: `${sysId}:${j}`, name, type: kind.type, radius, moons, rings, seed };
    const moonList = moonsOf(body);
    const ringBand = ringBandOf(body);
    const out = extentOf({ radius, moonList, ringBand });
    // (never closer than the old law set two bare planets: a small one beside a big one stood two of the big one's radii off)
    if (j) wide += Math.max(lastOut + out, 2 * Math.max(radius, lastR)) + gap;
    laid.push({ id: body.id, name, type: kind.type, radius, color, a, y, moons, rings, seed, slot: orbit, wide: keep ? orbit : wide, out, moonList, ringBand });
    lastR = radius;
    lastOut = out;
  }
  // (no system wider than WIDE_MAX, which the scene builds by: one of many giants, each with its moons out
  // to six of its radii, would be. Its planets are drawn in towards their slots by one share, just enough)
  const end = laid.reduce((m, p) => Math.max(m, p.wide + p.out), 0);
  const endSlot = laid.reduce((m, p) => Math.max(m, p.slot + p.out), 0);
  const k = end > WIDE_MAX ? Math.max(0, (WIDE_MAX - endSlot) / (end - endSlot)) : 1;
  return laid.map(({ a, y, slot, wide: w, moonList, ringBand, ...p }) => {
    const round = slot + (w - slot) * k;
    const planet = {
      id: p.id,
      name: p.name,
      type: p.type,
      radius: p.radius,
      color: p.color,
      at: [at[0] + Math.cos(a) * round, at[1] + y, at[2] + Math.sin(a) * round],
      orbit: round,
      moons: p.moons,
      rings: p.rings,
      seed: p.seed,
      ...(round === slot ? {} : { slot }),
    };
    MADE.set(planet, { moonList, ringBand });
    return planet;
  });
}

// (a system's first draws: its culture, then its star; systemAt goes on from here)
function headOf(sr, d) {
  const culture = cultureOf(sr, d);
  const cls = weighted(sr, STAR_CLASSES);
  const star = {
    class: cls.class,
    color: cls.color,
    size: Math.round(range(sr, ...cls.size)),
  };
  return { culture, star };
}

export const starOf = (sSeed, d) => headOf(rngOf(sSeed), d).star;

export function systemAt(sSeed, { id, i, at, d, band, local }) {
  const sr = rngOf(sSeed);
  const { culture, star } = headOf(sr, d);
  const f = weighted(sr, band);
  const faction =
    f.id === "generated" ? pick(sr, local) : { id: f.id, name: f.name };
  const sysId = `${id}:${i}`;
  return {
    id: sysId,
    i,
    name: nameOf(sr, culture),
    designation: designation(sr),
    at,
    seed: sSeed,
    culture,
    star,
    planets: planetsOf(sysId, sSeed, at, star, culture),
    faction,
    traffic: clamp(0.9 - 0.08 * d + range(sr, -0.15, 0.15), 0.05, 1),
    hazard: weighted(sr, hazardWeights(d), ([, w]) => w)[0],
  };
}

// its own stream, so the planet's is the same whether or not it has rings
export function ringBandOf(planet) {
  if (!planet.rings) return null;
  const rng = rngOf(hash64(planet.seed, "rings"));
  const r = planet.radius;
  const inner = range(rng, 1.3, 1.6) * r;
  const outer = inner + range(rng, 0.2 * r, 2.4 * r - inner);
  return { inner, outer };
}

// the moons share the span between the rings (or 1.8 r) and 4.4 r, one slot
// each, so their orbits can only rise
export function moonsOf(planet) {
  const r = planet.radius;
  const ring = ringBandOf(planet);
  const lo = Math.max(1.8 * r, ring ? ring.outer : 0);
  const slot = (4.4 * r - lo) / (planet.moons || 1);
  const moons = [];
  for (let k = 0; k < planet.moons; k++) {
    const seed = moonSeed(planet.seed, k);
    const rng = rngOf(seed);
    const orbit = lo + (k + range(rng, 0.2, 1)) * slot;
    moons.push({
      id: `${planet.id}:${k}`,
      k,
      name: `${planet.name} ${NUMERALS[k]}`,
      type: rng() < (ICY[planet.type] ?? 0.15) ? "icy" : "rocky",
      seed,
      radius: Math.max(3, range(rng, 0.08, 0.25) * r),
      orbit,
      phase: rng() * Math.PI * 2,
      revs: revsFor(orbit),
      tilt: range(rng, -0.35, 0.35),
      ...(held(planet) ? {} : minedOf(seed)),
    });
  }
  // (a giant's outer moons, from a stream of their own, so the moons before them are as they were:
  // 0 to 3 more, each a slot of the span past 4.4 r out to 6.4 r)
  if (GIANTS.has(planet.type) && !held(planet)) {
    const orng = rngOf(hash64(planet.seed, "outer moons"));
    const more = int(orng, 0, OUTER.most);
    const span = (OUTER.to - OUTER.from) * r;
    for (let j = 0; j < more; j++) {
      const k = planet.moons + j;
      const seed = moonSeed(planet.seed, k);
      const rng = rngOf(seed);
      const orbit = OUTER.from * r + (j + range(rng, 0.25, 0.85)) * (span / more);
      moons.push({
        id: `${planet.id}:${k}`,
        k,
        name: `${planet.name} ${NUMERALS[k] ?? k + 1}`,
        type: rng() < (ICY[planet.type] ?? 0.15) ? "icy" : "rocky",
        seed,
        radius: Math.max(3, range(rng, 0.05, 0.14) * r),
        orbit,
        phase: rng() * Math.PI * 2,
        revs: revsFor(orbit),
        tilt: range(rng, -0.5, 0.5),
        ...minedOf(seed),
      });
    }
  }
  // (moons too close to pass each other keep step: moonLanes.js. Their orbits, and so the planet's
  // extent and everything placed by it, are as they were; the roster's thirteen keep their moons whole)
  return held(planet) ? moons : inStep(moons);
}

// its outermost body's reach by a law of orbits: the planet's own (`orbit`), or the old law's (`slot`)
function reachBy(system, orbitOf) {
  let reach = system.star.size * 3;
  for (const p of system.planets) {
    const last = p.moonList?.at(-1);
    const out = Math.max(
      p.radius,
      p.ringBand ? p.ringBand.outer : 0,
      last ? last.orbit + last.radius : 0,
    );
    reach = Math.max(reach, orbitOf(p) + out);
  }
  return reach;
}
export const systemReach = (system) => reachBy(system, (p) => p.orbit);
// (by each planet's slot, the old law's orbit: the claim is what the reach was before the planets were
// spaced out, so nothing the generator places by it moved)
export const systemClaim = (system) => reachBy(system, (p) => p.slot ?? p.orbit);

export function addBodies(sector) {
  return {
    ...sector,
    systems: sector.systems.map((s) => {
      const planets = s.planets.map((p) => {
        const made = MADE.get(p);
        MADE.delete(p);
        return {
          ...p,
          centre: s.at,
          revs: revsFor(p.orbit),
          moonList: made ? made.moonList : moonsOf(p),
          ringBand: made ? made.ringBand : ringBandOf(p),
        };
      });
      const withBodies = { ...s, planets };
      return { ...withBodies, reach: systemReach(withBodies), claim: systemClaim(withBodies) };
    }),
  };
}
