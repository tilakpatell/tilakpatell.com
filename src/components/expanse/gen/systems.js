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
// planetsOf(sysId, sysSeed, at, star, culture) → the planets, laid by LAW: spread out from the star by its
//   light, each a whole reach (its moons' and rings') and 40 to 400 clear of the one inside it, of the kind
//   that forms where it goes round (tables.js's ZONES and HOSTS; one fit moves into another zone forms again
//   as that zone's) and well under its star; `slot` and `slotOut` (none on the first law's systems) are where
//   the first, closer law laid it and how far its body there reached, which its station's pole is measured by,
//   and systemAt keeps the system's claim by those slots (`claim`)
// LAW: { FIRST, NEAREST, SPAN, STEP, JITTER, MOST }, the law's numbers (below)
// reachesOf(planet) → [its whole extent, its last moon's reach], as moonsOf and ringBandOf would make them,
//   without making them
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

import { fullOf } from "../../../lib/space/starlight.js";
import { SEEDED_EXPANSE } from "../../../lib/space/worldTables.js";
import { inStep } from "./moonLanes";
import { STATION_SIZE } from "./stations";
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
  GIANT_OF_STAR,
  PLANET_SIZE_OF,
  PLANET_TYPES,
  STAR_CLASSES,
  ZONES,
  hazardWeights,
  kindsAt,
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

// how a system's planets go round since 2026-12-08, from the star out. The first goes round a share of the way to
// its star's full light (FIRST, of fullOf), never nearer than NEAREST of the star's own radii and its own reach.
// The system spans SPAN from its first to its last, the true systems' (Trappist-1's 5, Kepler-90's 14, the Sun's
// 77) pressed to about their square root as the sizes and the zones are, the Sun's harder; its steps share that
// span evenly, each a little longer or shorter (JITTER), never shorter or longer than STEP (the true neighbours'
// 1.4 to 3.4, pressed), so a system of many planets is packed close and one of two or three spread out. Each is
// never nearer than its whole reach and its neighbour's and the same 40 to 400 clear of the one inside it, and
// never nearer its star than its slot. A system wider than MOST has its steps shortened, all by one power, just
// enough; one wider than WIDE_MAX even close packed is drawn in towards its slots, as before.
export const LAW = Object.freeze({ FIRST: [0.45, 0.85], NEAREST: 3.6, SPAN: [2, 4.2], STEP: [1.2, 1.8], JITTER: 0.12, MOST: 4400 });

const pinned = (u) => () => u;
// (the reach the old law measured a claim by: the body, its ring and its last moon)
const lastOutOf = (p) => {
  const last = p.moonList?.at(-1);
  return Math.max(p.radius, p.ringBand ? p.ringBand.outer : 0, last ? last.orbit + last.radius : 0);
};
const zoneOf = (x) => ZONES.find((z) => x < z.inside) ?? ZONES[ZONES.length - 1];
// a body with its moons and ring band made, and its whole extent (its zone, null on the first law)
const dressed = (body, color, zone) => {
  const moonList = moonsOf(body);
  const ringBand = ringBandOf(body);
  return { body, color, zone, moonList, ringBand, out: extentOf({ radius: body.radius, moonList, ringBand }) };
};
// the most times a system's planets are formed again in the zones fit left them in
const REFORM = 3;

// the orbits of `laid` (each { slot, out, gap, step }) at s, from 0 (each as close as its reach allows) to 1 (the law's
// own steps): the first `first` out, each next `step` times the one inside it, both pressed by s
function orbitsAt(laid, first, floor, s) {
  const out = new Array(laid.length);
  let prev = 0;
  for (let j = 0; j < laid.length; j++) {
    const p = laid[j];
    let o = j ? Math.max(prev * Math.pow(p.step, s), prev + laid[j - 1].out + p.out + p.gap) : Math.max(floor, floor + (first - floor) * s);
    o = Math.max(o, p.slot);
    out[j] = o;
    prev = o;
  }
  return out;
}
const endOf = (laid, orbits) => laid.reduce((m, p, j) => Math.max(m, orbits[j] + p.out), 0);

export const planetsOf = (sysId, sysSeed, at, star, culture) => layPlanets(sysId, sysSeed, at, star, culture).planets;

// the planets, and the system's claim where the law laid them (none on the first law's systems, whose claim is
// their reach by their slots)
function layPlanets(sysId, sysSeed, at, star, culture) {
  const rng = rngOf(hash64(sysSeed, "planets"));
  const want = int(rng, 1, 7);
  // Two places are kept for each planet. `slot` is where the generator's first law laid it, its star's size
  // three times out and each next two of the bigger neighbour's radii and 40 to 400 on, with the body that law
  // drew (PLANET_TYPES): it says how many planets a system has (those inside ORBIT_MAX), and the system's claim
  // on the space round it is measured by it (systemClaim), so nothing placed by that claim moves: the system keeps
  // that claim, and a planet whose body at its slot could be in the way of its station's pole keeps its whole
  // extent there (`slotOut`, stations.js). Where it goes
  // round is the law's (LAW): spread out from its star by its light, its kind the kind that forms there (ZONES,
  // HOSTS), its size its kind's (PLANET_SIZE_OF) and under its star's. The systems the flight's roster flies keep
  // the first law whole, and so does the Core's own sector, E:0,0, whose systems stand among the hand-made places
  // and clear of the arrival's line of sight by the reach they had.
  const keep = ROSTER_SYSTEMS.has(String(sysId).toLowerCase()) || /^e:0,0:/i.test(String(sysId));
  const full = fullOf(star);
  const cap = Math.max(8, Math.floor(star.size * GIANT_OF_STAR));
  // (the law's own draws, from a stream of the system's own, so every planet's draws are made as they always were)
  const lay = keep ? null : rngOf(hash64(sysSeed, "orbits"));
  const first = lay ? full * Math.exp(range(lay, Math.log(LAW.FIRST[0]), Math.log(LAW.FIRST[1]))) : 0;
  // (the first law's slots first, which say how many planets there are; each planet's stream goes on from there)
  const drawn = [];
  let slot = star.size * 3,
    lastR = 0;
  for (let j = 0; j < want; j++) {
    const seed = planetSeed(sysSeed, j);
    const pr = rngOf(seed);
    // (every draw in the order it always was, so a planet's name and its place round its star are as they were)
    const uKind = pr();
    const uSize = pr();
    const was = weighted(pinned(uKind), PLANET_TYPES);
    const wasRadius = Math.round(range(pinned(uSize), ...was.radius));
    const gap = j ? range(pr, 40, 400) : 0;
    if (j) slot += 2 * Math.max(wasRadius, lastR) + gap;
    if (slot > ORBIT_MAX) break;
    lastR = wasRadius;
    drawn.push({ seed, pr, uKind, uSize, was, wasRadius, gap, slot });
  }
  // (the steps the system's span is shared by, each a little longer or shorter, drawn in order from the law's stream)
  const span = lay && drawn.length > 1 ? Math.exp(range(lay, Math.log(LAW.SPAN[0]), Math.log(LAW.SPAN[1]))) : 1;
  const even = Math.pow(span, 1 / Math.max(1, drawn.length - 1));
  const steps = drawn.map((_, j) => (lay && j ? clamp(even * Math.exp(range(lay, -LAW.JITTER, LAW.JITTER)), ...LAW.STEP) : 1));
  // the body that forms in a zone round this star: its kind the zone's, its size its kind's and under its star's
  const formedIn = (p, zone) => {
    const kind = weighted(pinned(p.uKind), kindsAt(zone.zone, star.class));
    const radius = Math.min(cap, Math.round(range(pinned(p.uSize), ...PLANET_SIZE_OF[kind.type])));
    const moons = zone.bare ? 0 : int(pinned(p.uMoons), ...kind.moons);
    const body = { id: p.old.id, name: p.old.name, type: kind.type, radius, moons, rings: !zone.bare && p.uRings < kind.rings, seed: p.old.seed };
    return dressed(body, pick(pinned(p.uColor), kind.colors), zone);
  };
  const laid = [];
  for (let j = 0; j < drawn.length; j++) {
    const { seed, pr, uKind, uSize, was, wasRadius, gap, slot } = drawn[j];
    const a = pr() * Math.PI * 2;
    const name = nameOf(pr, culture);
    const uColor = pr();
    const y = range(pr, -40, 40);
    const uMoons = pr();
    const uRings = pr();
    const id = `${sysId}:${j}`;
    const old = { id, name, type: was.type, radius: wasRadius, moons: int(pinned(uMoons), ...was.moons), rings: uRings < was.rings, seed };
    const step = steps[j];
    const inside = laid.at(-1);
    const p = { old, a, y, slot, gap, step, uKind, uSize, uColor, uMoons, uRings };
    if (keep) Object.assign(p, dressed(old, pick(pinned(uColor), was.colors), null));
    else {
      // (where the law would put it says what forms there, first: the orbit inside it and its step, its own reach aside)
      const there = Math.max(slot, j ? Math.max(inside.orbit * step, inside.orbit + inside.out + gap) : Math.max(first, star.size * LAW.NEAREST));
      Object.assign(p, formedIn(p, zoneOf(there / full)));
    }
    // (the law's orbit for it, at the system's own steps: fit draws in one too wide)
    p.orbit = keep ? slot : Math.max(slot, j ? Math.max(inside.orbit * step, inside.orbit + inside.out + p.out + gap) : Math.max(first, star.size * LAW.NEAREST + p.out));
    laid.push(p);
  }
  let orbits = keep ? laid.map((p) => p.slot) : fit(laid, first, star);
  // (a planet that fit drew in, or its own moons pushed out, into another zone forms as that zone's, and the system is
  // fitted again; never as a zone it was formed as before, so a planet on the line between two settles there, as a
  // true system's migrated giants have: three in a hundred are formed again, three in a thousand settle between)
  for (let pass = 0; !keep && pass < REFORM; pass++) {
    let moved = false;
    for (let j = 0; j < laid.length; j++) {
      const p = laid[j];
      const zone = zoneOf(orbits[j] / full);
      if (zone === p.zone || p.tried?.includes(zone)) continue;
      p.tried = [...(p.tried ?? []), p.zone];
      Object.assign(p, formedIn(p, zone));
      moved = true;
    }
    if (!moved) break;
    orbits = fit(laid, first, star);
  }
  const claim = keep ? undefined : claimOf(laid, star);
  const planets = laid.map((p, j) => {
    const round = orbits[j];
    const planet = {
      id: p.body.id,
      name: p.body.name,
      type: p.body.type,
      radius: p.body.radius,
      color: p.color,
      at: [at[0] + Math.cos(p.a) * round, at[1] + p.y, at[2] + Math.sin(p.a) * round],
      orbit: round,
      moons: p.body.moons,
      rings: p.body.rings,
      seed: p.body.seed,
      ...(keep ? {} : { slot: p.slot }),
      ...(p.slotOut === undefined ? {} : { slotOut: p.slotOut }),
    };
    MADE.set(planet, { moonList: p.moonList, ringBand: p.ringBand });
    return planet;
  });
  return { planets, claim };
}

// how far the first law's body could reach from its middle, at the most (moonsOf's and ringBandOf's bounds)
function reachBound(p) {
  const r = p.radius;
  return Math.max(r, p.rings ? 2.4 * r : 0, p.moons ? 4.4 * r + Math.max(3, 0.25 * r) : 0, GIANTS.has(p.type) ? OUTER.to * r + Math.max(3, 0.14 * r) : 0);
}
// the reaches of the first law's body at its slot, measured once: the same planet's where nothing about it changed
function reachesAt(p) {
  if (!p.reaches) p.reaches = p.body === p.old ? [p.out, lastOutOf({ radius: p.old.radius, moonList: p.moonList, ringBand: p.ringBand })] : reachesOf(p.old);
  return p.reaches;
}
// The system's claim, its reach by its planets' slots and the bodies the first law drew there (systemReach's
// measure, the last moon's), and each planet's whole extent there where a station's pole could meet it
// (stations.js's poleHeight: at most STATION_SIZE's 36 a side, three of them off). Only the planets that could
// set the claim, or meet the pole, are measured, each by its bound first: it comes out exactly as measuring all.
function claimOf(laid, star) {
  let claim = star.size * 3;
  for (const p of laid) claim = Math.max(claim, p.slot + p.old.radius);
  const by = laid.map((p) => [p.slot + reachBound(p.old), p]).sort((x, y) => y[0] - x[0]);
  for (const [most, p] of by) {
    if (most <= claim) break;
    claim = Math.max(claim, p.slot + reachesAt(p)[1]);
  }
  for (const p of laid) if (reachBound(p.old) + 3 * STATION_SIZE[1] > p.slot) p.slotOut = reachesAt(p)[0];
  return claim;
}

// the law's orbits for a system's laid planets, no wider than WIDE_MAX: its own steps where they fit, else every
// step shortened by one power, just enough (a few bisections), else close packed and drawn in towards the slots
function fit(laid, first, star) {
  const floor = star.size * LAW.NEAREST + (laid[0]?.out ?? 0);
  const at = (s) => orbitsAt(laid, first, floor, s);
  const whole = at(1);
  if (endOf(laid, whole) <= LAW.MOST) return whole;
  const close = at(0);
  if (endOf(laid, close) <= LAW.MOST) {
    let lo = 0,
      hi = 1;
    for (let n = 0; n < 12; n++) {
      const mid = (lo + hi) / 2;
      if (endOf(laid, at(mid)) <= LAW.MOST) lo = mid;
      else hi = mid;
    }
    return at(lo);
  }
  const end = endOf(laid, close);
  if (end <= WIDE_MAX) return close;
  const endSlot = laid.reduce((m, p) => Math.max(m, p.slot + p.out), 0);
  const k = Math.max(0, (WIDE_MAX - endSlot) / (end - endSlot));
  return close.map((o, j) => laid[j].slot + (o - laid[j].slot) * k);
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
    ...laidOf(sysId, sSeed, at, star, culture),
    faction,
    traffic: clamp(0.9 - 0.08 * d + range(sr, -0.15, 0.15), 0.05, 1),
    hazard: weighted(sr, hazardWeights(d), ([, w]) => w)[0],
  };
}
// (the planets, and the claim where the law laid them)
function laidOf(sysId, sSeed, at, star, culture) {
  const { planets, claim } = layPlanets(sysId, sSeed, at, star, culture);
  return claim === undefined ? { planets } : { planets, claim };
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

// how far a planet's moons and ring reach, as moonsOf and ringBandOf would make them, without making them:
// [extentOf's (the farthest any reaches), systemReach's (its ring's and its last moon's)], both at least its
// radius. Only the draws the reach needs, so the first law's body at a slot costs half what its moons would
export function reachesOf(planet) {
  const r = planet.radius;
  const ring = ringBandOf(planet);
  let most = Math.max(r, ring ? ring.outer : 0);
  let last = most;
  const lo = Math.max(1.8 * r, ring ? ring.outer : 0);
  const slot = (4.4 * r - lo) / (planet.moons || 1);
  for (let k = 0; k < planet.moons; k++) {
    const rng = rngOf(moonSeed(planet.seed, k));
    const orbit = lo + (k + range(rng, 0.2, 1)) * slot;
    rng(); // (its type)
    const reach = orbit + Math.max(3, range(rng, 0.08, 0.25) * r);
    most = Math.max(most, reach);
    last = Math.max(r, ring ? ring.outer : 0, reach);
  }
  if (GIANTS.has(planet.type) && !held(planet)) {
    const more = int(rngOf(hash64(planet.seed, "outer moons")), 0, OUTER.most);
    const span = (OUTER.to - OUTER.from) * r;
    for (let j = 0; j < more; j++) {
      const rng = rngOf(moonSeed(planet.seed, planet.moons + j));
      const orbit = OUTER.from * r + (j + range(rng, 0.25, 0.85)) * (span / more);
      rng();
      const reach = orbit + Math.max(3, range(rng, 0.05, 0.14) * r);
      most = Math.max(most, reach);
      last = Math.max(r, ring ? ring.outer : 0, reach);
    }
  }
  return [most, last];
}

// its outermost body's reach by a law of orbits: the planet's own (`orbit`), or the first law's (`slotReach`, its
// slot and the body that law drew)
function reachBy(system, reachOf) {
  let reach = system.star.size * 3;
  for (const p of system.planets) reach = Math.max(reach, reachOf(p));
  return reach;
}
export const systemReach = (system) => reachBy(system, (p) => p.orbit + lastOutOf(p));
// (by each planet's slot and the body the first law drew: the claim is what the reach was before the planets
// were spaced out and formed by their light, so nothing the generator places by it moved)
export const systemClaim = (system) => system.claim ?? reachBy(system, (p) => (p.slot ?? p.orbit) + lastOutOf(p));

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
