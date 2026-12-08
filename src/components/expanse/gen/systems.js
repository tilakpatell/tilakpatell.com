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
// LAW: how a system's planets are laid out, by its star's sizes (planetsOf; its numbers below)
// planetsOf(sysId, sysSeed, at, star, culture) → the planets, each of the kind that forms where it goes
//   round (starlight.js), the first LAW.first of its star's sizes out and each next further by a step,
//   and never closer than its whole reach (its moons' and rings') and its neighbour's and 40 to 400 clear
//   of the one inside it. Outside the kept systems, each also has `slot`, the orbit the old law gave it,
//   `slotReach`, how far the old law's planet reached past it, and, where that planet could come near a
//   station's pole, `slotExtent`, its whole extent: the system's claim and its station go by those
// moonsOf(planet) → [{ id: '<planet id>:k', k, name, type: 'rocky' | 'icy',
//   seed, radius, orbit, phase, revs, tilt, mined? }]: its `moons` moons within 4.4 r, and a
//   giant's 0 to OUTER.most outer ones past them (out to 6.4 r); a moon one in ten (MINED) mined out;
//   moons whose orbits leave no room for a park between them turn in step (moonLanes.js's inStep), but the roster's;
//   the roster's thirteen seeded planets (lib/space/worldTables.js) keep theirs as they were
// ringBandOf(planet) → { inner, outer } | null
// systemReach(system) → how far from its star anything in it reaches
// systemClaim(system) → the system's claim on the space round its star: its reach by the old law's
//   planets in their slots, which the generator places everything round a system by (its stations, fields
//   and comets, the lattice's things, the sector's lists, its gargantuan, a system beside a hand-made
//   place), so none of it moved when the planets were spaced out and formed by their star's light
// lastReach(planet) → how far past its orbit its body reaches, as systemReach measures it (its last moon,
//   its ring, or itself), from that moon's own draws, making none of its moons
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
import { kindsAt, radiusAt, zoneOf } from "./starlight";
import { STATION_SIZE } from "./stations";
import {
  FACTION_KINDS,
  PLANET_TYPES,
  STAR_CLASSES,
  hazardWeights,
} from "./tables";

const ORBIT_MAX = 2600;
// The law a system's planets go round by, since 2026-12-08 (decisions/2026-12-08-planets-form-by-their-stars-light.md):
// the first `first` of its star's sizes out (Mercury is about four of the Sun's, pressed as the game presses
// distance), and each next `spread` times further than the one inside it, by `jitter` either way (its gap
// draw's), so the gaps widen outward as a real system's do. A system of many planets has less of a step, so its
// last comes no further than `most` of its star's sizes or `edge`, whichever is nearer (as a real system packs
// tighter the more it holds), but never under `least`; and no planet is closer than its whole reach and its
// neighbour's and its gap clear of the one inside it (the first `clear` off its star). A system reaching past
// `reach` is laid again with a smaller step, found by `halvings` halvings down to `tight` (where only the gaps
// hold); WIDE_MAX, below, is the hard edge
export const LAW = Object.freeze({ first: [4, 5.5], spread: [1.3, 1.7], least: 1.2, most: 24, edge: 4000, reach: 4000, tight: 0.9, halvings: 6, jitter: 0.08, clear: 40 });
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
  // The systems the flight's roster flies keep the old law whole, and so does the Core's own sector, E:0,0,
  // whose systems stand among the hand-made places and clear of the arrival's line of sight by the reach they had.
  const keep = ROSTER_SYSTEMS.has(String(sysId).toLowerCase()) || /^e:0,0:/i.test(String(sysId));
  // First the old law: from three star sizes out, two of the bigger neighbour's radii and 40 to 400 on, by the
  // kind and size each planet's first two draws gave it. It says how many planets a system has (those inside
  // ORBIT_MAX), and each one's `slot`, which the system's claim (systemClaim) and a station's pole (stations.js)
  // are measured by, so nothing placed round a system moves. Every draw is made in the order it always was, so a
  // planet's bearing, name and height are as they were.
  const drawn = [];
  let slot = star.size * 3,
    lastR = 0;
  for (let j = 0; j < want; j++) {
    const seed = planetSeed(sysSeed, j);
    const pr = rngOf(seed);
    const u = pr();
    const v = pr();
    const was = weighted(() => u, PLANET_TYPES);
    const wasRadius = Math.round(range(() => v, ...was.radius));
    const gap = j ? range(pr, 40, 400) : 0;
    if (j) slot += 2 * Math.max(wasRadius, lastR) + gap;
    if (slot > ORBIT_MAX) break;
    const a = pr() * Math.PI * 2;
    const name = nameOf(pr, culture);
    const c = pr();
    const y = range(pr, -40, 40);
    const m = pr();
    const ringDraw = pr();
    drawn.push({ id: `${sysId}:${j}`, seed, u, v, gap, was, wasRadius, slot, a, name, c, y, m, ringDraw });
    lastR = wasRadius;
  }
  // Then the body each one is: of the kind that forms where it goes round (starlight.js), made once a kind
  // however often the system is laid out
  const bodies = new Map();
  const bodyOf = (j, kind) => {
    const key = `${j}:${kind.type}`;
    let b = bodies.get(key);
    if (!b) {
      const { id, seed, v, name, c, m, ringDraw } = drawn[j];
      const radius = keep ? drawn[j].wasRadius : radiusAt(kind, star, v);
      const body = { id, name, type: kind.type, radius, moons: int(() => m, ...kind.moons), rings: ringDraw < kind.rings, seed };
      const moonList = moonsOf(body);
      const ringBand = ringBandOf(body);
      b = { ...body, color: pick(() => c, kind.colors), moonList, ringBand, out: extentOf({ radius, moonList, ringBand }) };
      bodies.set(key, b);
    }
    return b;
  };
  let laid;
  if (keep) laid = drawn.map((d, j) => ({ ...bodyOf(j, d.was), orbit: d.slot }));
  else {
    // and where it goes round, by the law (LAW): a system that would reach past LAW.reach is laid again with the
    // largest step that keeps it inside, found by halving, so every planet's kind is the one where it ends up;
    // one too wide even at its tightest stands so, up to WIDE_MAX, which the scene builds by, and past that is
    // drawn in towards its slots by one share, just enough
    const lr = rngOf(hash64(sysSeed, "orbits"));
    const first = range(lr, ...LAW.first) * star.size;
    const spread = range(lr, ...LAW.spread);
    const n = drawn.length;
    const last = Math.min(LAW.most * star.size, LAW.edge);
    const step = n > 1 ? clamp(Math.pow(last / first, 1 / (n - 1)), LAW.least, spread) : spread;
    const lay = (k) => layOut(drawn, star, first, k, bodyOf);
    laid = lay(step);
    if (endOf(laid) > LAW.reach) {
      let lo = LAW.tight;
      let hi = step;
      let best = lay(lo);
      if (endOf(best) <= LAW.reach) {
        for (let i = 0; i < LAW.halvings; i++) {
          const mid = (lo + hi) / 2;
          const tried = lay(mid);
          if (endOf(tried) <= LAW.reach) [lo, best] = [mid, tried];
          else hi = mid;
        }
      }
      laid = best;
      const end = endOf(laid);
      if (end > WIDE_MAX) {
        const near = endOf(laid.map((p, j) => ({ ...p, orbit: drawn[j].slot })));
        const k = Math.max(0, (WIDE_MAX - near) / (end - near));
        laid = laid.map((p, j) => ({ ...p, orbit: drawn[j].slot + (p.orbit - drawn[j].slot) * k }));
      }
    }
  }
  return laid.map((p, j) => {
    const d = drawn[j];
    const planet = {
      id: d.id,
      name: d.name,
      type: p.type,
      radius: p.radius,
      color: p.color,
      at: [at[0] + Math.cos(d.a) * p.orbit, at[1] + d.y, at[2] + Math.sin(d.a) * p.orbit],
      orbit: p.orbit,
      moons: p.moons,
      rings: p.rings,
      seed: d.seed,
      ...(keep ? {} : slotOf({ id: d.id, type: d.was.type, radius: d.wasRadius, moons: int(() => d.m, ...d.was.moons), rings: d.ringDraw < d.was.rings, seed: d.seed }, d.slot)),
    };
    MADE.set(planet, { moonList: p.moonList, ringBand: p.ringBand });
    return planet;
  });
}

// (how far out a laid system reaches: its furthest planet's orbit and whole extent)
const endOf = (laid) => laid.reduce((e, p) => Math.max(e, p.orbit + p.out), 0);

// (one laying out of a system's planets by a step: the first at `first`, each next `step` times the one inside it,
// one share of `jitter` either way by its gap draw, and never closer than its whole reach and its neighbour's and
// its gap clear of it, the first LAW.clear off its star. A planet's kind is the one that forms where it stands, and
// once more if its own moons push it out of that zone)
function layOut(drawn, star, first, step, bodyOf) {
  const laid = [];
  for (let j = 0; j < drawn.length; j++) {
    const { u, gap } = drawn[j];
    const inner = laid[j - 1];
    const nominal = inner ? inner.orbit * step * (1 + LAW.jitter * ((2 * (gap - 40)) / 360 - 1)) : first;
    let here = inner ? Math.max(nominal, inner.orbit + inner.out + gap) : nominal;
    let body;
    for (let pass = 0; pass < 2; pass++) {
      body = bodyOf(j, weighted(() => u, kindsAt(star, here)));
      const next = Math.max(here, inner ? inner.orbit + inner.out + body.out + gap : star.size + body.out + LAW.clear);
      const moved = zoneOf(star, next) !== zoneOf(star, here);
      here = next;
      if (!moved) break;
    }
    laid.push({ ...body, orbit: here });
  }
  return laid;
}

// (what the old law's planet left for the claim and the pole: its slot; how far its body reached past it, as
// reachBy measures, from its last moon's three draws rather than all its moons made; and, where that body could
// come within a station's three sizes of the pole, its whole extent)
function slotOf(old, slot) {
  const r = old.radius;
  const bound = GIANTS.has(old.type) ? OUTER.to * r + Math.max(3, 0.14 * r) : 4.65 * r;
  return {
    slot,
    slotReach: lastReach(old),
    ...(slot < bound + 3 * STATION_SIZE[1] ? { slotExtent: extentOf({ radius: r, moonList: moonsOf(old), ringBand: ringBandOf(old) }) } : {}),
  };
}

// (moonsOf's last moon, its orbit and radius alone: the outer moons' last where a giant draws any, else the rest's)
export function lastReach(planet) {
  const r = planet.radius;
  const ring = ringBandOf(planet);
  const out = Math.max(r, ring ? ring.outer : 0);
  if (GIANTS.has(planet.type) && !held(planet)) {
    const more = int(rngOf(hash64(planet.seed, "outer moons")), 0, OUTER.most);
    if (more) {
      const j = more - 1;
      const rng = rngOf(moonSeed(planet.seed, planet.moons + j));
      const span = (OUTER.to - OUTER.from) * r;
      const orbit = OUTER.from * r + (j + range(rng, 0.25, 0.85)) * (span / more);
      rng();
      return Math.max(out, orbit + Math.max(3, range(rng, 0.05, 0.14) * r));
    }
  }
  if (!planet.moons) return out;
  const k = planet.moons - 1;
  const lo = Math.max(1.8 * r, ring ? ring.outer : 0);
  const slot = (4.4 * r - lo) / (planet.moons || 1);
  const rng = rngOf(moonSeed(planet.seed, k));
  const orbit = lo + (k + range(rng, 0.2, 1)) * slot;
  rng();
  return Math.max(out, orbit + Math.max(3, range(rng, 0.08, 0.25) * r));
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

// its outermost body's reach: the planet's own, where it goes round (`orbit`), or what the old law's planet
// reached from its slot (`slot` and `slotReach`, which planetsOf keeps, its body and moons being another's now)
function reachBy(system, old) {
  let reach = system.star.size * 3;
  for (const p of system.planets) {
    if (old && p.slot !== undefined) {
      reach = Math.max(reach, p.slot + p.slotReach);
      continue;
    }
    const last = p.moonList?.at(-1);
    const out = Math.max(
      p.radius,
      p.ringBand ? p.ringBand.outer : 0,
      last ? last.orbit + last.radius : 0,
    );
    reach = Math.max(reach, p.orbit + out);
  }
  return reach;
}
export const systemReach = (system) => reachBy(system, false);
// (by each planet's slot and the old law's planet there: the claim is what the reach was before the planets
// were spaced out and formed by their star's light, so nothing the generator places by it moved)
export const systemClaim = (system) => reachBy(system, true);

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
