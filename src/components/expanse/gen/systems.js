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
import { extentOf } from "./extent";
import { inStep } from "./moonLanes";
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
import { kindsIn, radiusAt, zoneOf } from "./starlight";
import { STATION_SIZE, stationOf } from "./stations";
import { astraMoonsOf, astraPlanets } from "./astraBodies";
import { addressOf } from "../../../lib/space/world.js";
import { ASTRA_WORLDS } from "../../../lib/space/astraWorlds.js";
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

export function planetsOf(sysId, sysSeed, at, star, culture, { astra: wantAstra = false, count, cap = Infinity } = {}) {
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
    const d = planetDraw(sysId, sysSeed, j, culture);
    if (j) slot += 2 * Math.max(d.wasRadius, lastR) + d.gap;
    if (slot > ORBIT_MAX) break;
    drawn.push({ ...d, slot });
    lastR = d.wasRadius;
  }
  // (`astra`: the Astra system this id opens, its planets in its order, laid by the law round this star: a count
  // asked for, a family's, wraps round them as world.js wraps an old id's index. A system the sector makes keeps the
  // old law's bodies here, which everything round it is placed by, and its Astra bodies come when first read:
  // addBodies, astraBodiesOf)
  const astra = wantAstra ? astraPlanets(sysId) : null;
  if (astra?.length) return astraLaid(sysId, sysSeed, star, culture, astra, count ?? astra.length, at, cap);
  // Then the body each one is: of the kind that forms where it goes round (starlight.js), made once a kind
  // however often the system is laid out. A kind tried needs only how far it reaches, which its ring's and its
  // moons' draws give (drawsFor, made once a planet whatever kind it is tried as); the moons themselves are made
  // once, for the kind it ends up
  const bodies = drawn.map(() => new Map());
  const draws = drawn.map((d) => drawsFor(d.seed));
  const bodyOf = (j, kind) => {
    let b = bodies[j].get(kind.type);
    if (!b) {
      const { id, seed, v, name, c, m, ringDraw } = drawn[j];
      const radius = keep ? drawn[j].wasRadius : radiusAt(kind, star, v);
      const body = { id, name, type: kind.type, radius, moons: int(() => m, ...kind.moons), rings: ringDraw < kind.rings, seed };
      b = { ...body, color: pick(() => c, kind.colors), ...reachOf(body, draws[j]) };
      bodies[j].set(kind.type, b);
    }
    return b;
  };
  let laid;
  if (keep) laid = drawn.map((d, j) => placed(bodyOf(j, d.was), d.slot));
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
    // (a laying out that is kept only if it stays inside LAW.reach stops as soon as it has passed it: `lay`
    // gives null then. The tightest, kept whatever its reach, is laid whole)
    const lay = (k, cap = LAW.reach) => layOut(drawn, star, first, k, bodyOf, cap);
    laid = lay(step);
    if (!laid) {
      let lo = LAW.tight;
      let hi = step;
      let best = lay(lo, Infinity);
      if (endOf(best) <= LAW.reach) {
        for (let i = 0; i < LAW.halvings; i++) {
          const mid = (lo + hi) / 2;
          const tried = lay(mid);
          if (tried) [lo, best] = [mid, tried];
          else hi = mid;
        }
      }
      laid = best;
      const end = endOf(laid);
      if (end > WIDE_MAX) {
        const near = endOf(laid.map((p, j) => placed(p.body, drawn[j].slot)));
        const k = Math.max(0, (WIDE_MAX - near) / (end - near));
        laid = laid.map((p, j) => placed(p.body, drawn[j].slot + (p.orbit - drawn[j].slot) * k));
      }
    }
  }
  return laid.map(({ body: p, orbit }, j) => {
    const d = drawn[j];
    const planet = {
      id: d.id,
      name: d.name,
      type: p.type,
      radius: p.radius,
      color: p.color,
      at: [at[0] + Math.cos(d.a) * orbit, at[1] + d.y, at[2] + Math.sin(d.a) * orbit],
      orbit,
      moons: p.moons,
      rings: p.rings,
      seed: d.seed,
      ...(keep ? {} : slotOf({ id: d.id, type: d.was.type, radius: d.wasRadius, moons: int(() => d.m, ...d.was.moons), rings: d.ringDraw < d.was.rings, seed: d.seed }, d.slot, draws[j])),
    };
    MADE.set(planet, { moonList: moonsOf(p, draws[j]), ringBand: p.ringBand });
    return planet;
  });
}

// a planet's draws, in the order they were always made from its own seed (so a planet's bearing and height are as
// they were): its old kind and size, its gap, bearing, name, colour, height, moon count and ring
function planetDraw(sysId, sysSeed, j, culture) {
  const seed = planetSeed(sysSeed, j);
  const pr = rngOf(seed);
  const u = pr();
  const v = pr();
  const was = weighted(() => u, PLANET_TYPES);
  const wasRadius = Math.round(range(() => v, ...was.radius));
  const gap = j ? range(pr, 40, 400) : 0;
  const a = pr() * Math.PI * 2;
  const name = nameOf(pr, culture);
  const c = pr();
  const y = range(pr, -40, 40);
  const m = pr();
  const ringDraw = pr();
  return { id: `${sysId}:${j}`, seed, u, v, gap, was, wasRadius, a, name, c, y, m, ringDraw };
}

const COLOURS = Object.fromEntries(PLANET_TYPES.map((t) => [t.type, t.colors]));

// Astra's planets laid by the law round this star (LAW, as planetsOf lays its own; WIDE_MAX the hard edge)
function astraLaid(sysId, sysSeed, star, culture, astra, count, at, cap = Infinity, near = () => 0) {
  const ds = Array.from({ length: count }, (_, j) => planetDraw(sysId, sysSeed, j, culture));
  const draws = ds.map((d) => drawsFor(d.seed));
  const bodies = ds.map((d, j) => {
    const A = astra[j % astra.length];
    const body = { id: d.id, name: A.name, type: A.type, radius: A.radius, moons: A.moons.length, rings: A.rings, seed: d.seed, astra: A.astra, astraMoons: A.moons };
    return { ...body, color: pick(() => d.c, COLOURS[A.type] ?? COLOURS.rock), ...reachOf(body, draws[j]) };
  });
  const lr = rngOf(hash64(sysSeed, "orbits"));
  // (`near`: the least orbit a body of a reach may go round at, clear of the system's station over its pole)
  const first = Math.max(range(lr, ...LAW.first) * star.size, ...bodies.map((b) => near(b.out)));
  const spread = range(lr, ...LAW.spread);
  const last = Math.min(LAW.most * star.size, LAW.edge);
  const step = count > 1 ? clamp(Math.pow(last / first, 1 / (count - 1)), LAW.least, spread) : spread;
  const bodyOf = (j) => bodies[j];
  // (as planetsOf lays its own: the law's step, or, past LAW.reach, the widest step that keeps inside it, by halving)
  const most = Math.min(WIDE_MAX, cap);
  const lay = (k, c = Math.min(LAW.reach, most)) => layOut(ds, star, first, k, bodyOf, c);
  let laid = lay(step);
  if (!laid) {
    let lo = LAW.tight;
    let hi = step;
    let best = lay(lo, Infinity);
    if (endOf(best) <= Math.min(LAW.reach, most)) {
      for (let i = 0; i < LAW.halvings; i++) {
        const mid = (lo + hi) / 2;
        const tried = lay(mid);
        if (tried) [lo, best] = [mid, tried];
        else hi = mid;
      }
    }
    laid = best;
  }
  // (past the hard edge, or the reach it is held to: packed as close as each body's whole reach and LAW.clear let
  // it, the room left shared over the gaps, outermost the most, so no two come nearer than the law's least; and a
  // giant whose own moons reach past all of it, a few in a thousand, has its moons go round on a span drawn in, just
  // enough, its size and theirs Astra's still)
  if (endOf(laid) > most) {
    // (packed with every moon span drawn in by `span`, and `clear` between bodies)
    const pack = (span, clear) => {
      const out = [];
      for (const [j, p] of laid.entries()) {
        const body = span < 1 && p.body.moons ? { ...p.body, moonSpan: span } : p.body;
        const b = span < 1 && p.body.moons ? { ...body, ...reachOf(body, draws[j]) } : body;
        const prev = out[j - 1];
        const orbit = prev ? prev.orbit + prev.out + b.out + clear : Math.max(star.size + b.out + clear, near(b.out));
        out.push(placed(b, orbit));
      }
      return out;
    };
    let packed = pack(1, LAW.clear);
    if (endOf(packed) > most) {
      // (still too wide, a few in a hundred: every moon span drawn in, the least that fits, by halving)
      let lo = 0.02;
      let hi = 1;
      if (endOf(pack(lo, LAW.clear)) <= most) {
        for (let n = 0; n < 12; n++) {
          const mid = (lo + hi) / 2;
          if (endOf(pack(mid, LAW.clear)) <= most) lo = mid;
          else hi = mid;
        }
        packed = pack(lo, LAW.clear);
      } else packed = pack(lo, MOON_CLEAR);
    }
    const slack = most - endOf(packed);
    if (slack > 0) packed = packed.map((p, j) => placed(p.body, p.orbit + (slack * (j + 1)) / packed.length));
    laid = packed.map((p) => ({ ...p, packed: true }));
  }
  const planets = laid.map(({ body: p, orbit }, j) => {
    const d = ds[j];
    const planet = { id: d.id, name: p.name, type: p.type, radius: p.radius, color: p.color, at: [at[0] + Math.cos(d.a) * orbit, at[1] + d.y, at[2] + Math.sin(d.a) * orbit], orbit, moons: p.moons, rings: p.rings, seed: d.seed, astra: p.astra };
    if (p.moonSpan !== undefined) planet.moonSpan = p.moonSpan;
    if (laid[j].packed) planet.packed = true; // (laid packed, not by the law's step: held within its room)
    MADE.set(planet, { moonList: moonsOf({ ...planet, astraMoons: p.astraMoons }, draws[j]), ringBand: p.ringBand });
    return planet;
  });
  return planets;
}

// (a body where it goes round, and how far out a laid system reaches: its furthest planet's orbit and whole extent)
const placed = (body, orbit) => ({ body, orbit, out: body.out });
const endOf = (laid) => laid.reduce((e, p) => Math.max(e, p.orbit + p.out), 0);

// (one laying out of a system's planets by a step: the first at `first`, each next `step` times the one inside it,
// one share of `jitter` either way by its gap draw, and never closer than its whole reach and its neighbour's and
// its gap clear of it, the first LAW.clear off its star. A planet's kind is the one that forms where it stands, and
// once more if its own moons push it out of that zone. Null, and laid no further, once it reaches past `cap`)
function layOut(drawn, star, first, step, bodyOf, cap) {
  const laid = [];
  let end = 0;
  for (let j = 0; j < drawn.length; j++) {
    const { u, gap } = drawn[j];
    const inner = laid[j - 1];
    const nominal = inner ? inner.orbit * step * (1 + LAW.jitter * ((2 * (gap - 40)) / 360 - 1)) : first;
    let here = inner ? Math.max(nominal, inner.orbit + inner.out + gap) : nominal;
    let zone = zoneOf(star, here);
    let body;
    for (let pass = 0; pass < 2; pass++) {
      body = bodyOf(j, weightedAt(u, kindsIn(star, zone)));
      const next = Math.max(here, inner ? inner.orbit + inner.out + body.out + gap : star.size + body.out + LAW.clear);
      const was = zone;
      zone = zoneOf(star, next);
      here = next;
      if (zone === was) break;
    }
    const p = placed(body, here);
    end = Math.max(end, p.orbit + p.out);
    if (end > cap) return null;
    laid.push(p);
  }
  return laid;
}

// (weighted(() => u, list), its sum of weights taken once a list: the kinds' lists are made once a zone)
const SUMS = new WeakMap();
function weightedAt(u, list) {
  let sum = SUMS.get(list);
  if (sum === undefined) SUMS.set(list, (sum = list.reduce((s, x) => s + x.weight, 0)));
  let r = u * sum;
  for (const x of list) if ((r -= x.weight) <= 0) return x;
  return list[list.length - 1];
}

// (what the old law's planet left for the claim and the pole: its slot; how far its body reached past it, as
// reachBy measures, from its last moon's three draws rather than all its moons made; and, where that body could
// come within a station's three sizes of the pole, its whole extent)
function slotOf(old, slot, draws) {
  const r = old.radius;
  const bound = GIANTS.has(old.type) ? OUTER.to * r + Math.max(3, 0.14 * r) : 4.65 * r;
  return {
    slot,
    slotReach: lastReach(old, draws),
    ...(slot < bound + 3 * STATION_SIZE[1] ? { slotExtent: reachOf(old, draws).out } : {}),
  };
}

// (a planet's draws for its ring, its outer moons' count and each moon's five (its orbit, kind, size, phase and
// tilt) and seed: the draws ringBandOf, moonsOf and lastReach make, made once however many kinds the planet is
// tried as and however often its moons are asked for)
function drawsFor(seed) {
  const moons = [];
  let ring, more;
  return {
    ring() {
      if (!ring) {
        const rng = rngOf(hash64(seed, "rings"));
        ring = [rng(), rng()];
      }
      return ring;
    },
    more() {
      if (more === undefined) more = int(rngOf(hash64(seed, "outer moons")), 0, OUTER.most);
      return more;
    },
    moon(k) {
      if (!moons[k]) {
        const at = moonSeed(seed, k);
        const rng = rngOf(at);
        moons[k] = [rng(), rng(), rng(), rng(), rng(), at];
      }
      return moons[k];
    },
  };
}

// (a body's ring band, as ringBandOf gives it, and its whole extent, as extentOf measures moonsOf's moons,
// from its draws and making none of its moons: moonsOf's sums in its order, so the numbers are the same to
// the bit; inStep moves a moon's phase and pace, never its orbit or size)
function ringFrom(body, draws) {
  if (!body.rings) return null;
  const [a, b] = draws.ring();
  const r = body.radius;
  const inner = range(() => a, 1.3, 1.6) * r;
  return { inner, outer: inner + range(() => b, 0.2 * r, 2.4 * r - inner) };
}

function reachOf(body, draws) {
  const r = body.radius;
  const ringBand = ringFrom(body, draws);
  let out = Math.max(r, ringBand?.outer ?? 0);
  const lo = Math.max(1.8 * r, ringBand ? ringBand.outer : 0);
  const slot = ((4.4 * r - lo) * (body.moonSpan ?? 1)) / (body.moons || 1);
  for (let k = 0; k < body.moons; k++) {
    const [o, , s] = draws.moon(k);
    const radius = body.astraMoons ? body.astraMoons[k].radius : Math.max(3, range(() => s, 0.08, 0.25) * r);
    out = Math.max(out, lo + (k + range(() => o, 0.2, 1)) * slot + radius);
  }
  if (GIANTS.has(body.type) && !held(body) && !body.astraMoons) {
    const more = draws.more();
    const span = (OUTER.to - OUTER.from) * r;
    for (let j = 0; j < more; j++) {
      const [o, , s] = draws.moon(body.moons + j);
      out = Math.max(out, OUTER.from * r + (j + range(() => o, 0.25, 0.85)) * (span / more) + Math.max(3, range(() => s, 0.05, 0.14) * r));
    }
  }
  return { ringBand, out };
}

// (moonsOf's last moon, its orbit and radius alone: the outer moons' last where a giant draws any, else the rest's)
export function lastReach(planet, draws = drawsFor(planet.seed)) {
  if (planet.astra) {
    const last = moonsOf(planet).at(-1);
    const ring = ringBandOf(planet);
    return Math.max(planet.radius, ring ? ring.outer : 0, last ? last.orbit + last.radius : 0);
  }
  const r = planet.radius;
  const ring = ringFrom(planet, draws);
  const out = Math.max(r, ring ? ring.outer : 0);
  if (GIANTS.has(planet.type) && !held(planet)) {
    const more = draws.more();
    if (more) {
      const j = more - 1;
      const [o, , s] = draws.moon(planet.moons + j);
      const span = (OUTER.to - OUTER.from) * r;
      const orbit = OUTER.from * r + (j + range(() => o, 0.25, 0.85)) * (span / more);
      return Math.max(out, orbit + Math.max(3, range(() => s, 0.05, 0.14) * r));
    }
  }
  if (!planet.moons) return out;
  const k = planet.moons - 1;
  const lo = Math.max(1.8 * r, ring ? ring.outer : 0);
  const slot = (4.4 * r - lo) / (planet.moons || 1);
  const [o, , s] = draws.moon(k);
  const orbit = lo + (k + range(() => o, 0.2, 1)) * slot;
  return Math.max(out, orbit + Math.max(3, range(() => s, 0.08, 0.25) * r));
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
    // (with Astra's worlds on, its bodies are Astra's, made when first read once addBodies has it: astraLazy)
    ...(ASTRA_WORLDS ? { astra: true } : {}),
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
// (`draws`, drawsFor's, where the generator has them already: the same draws, so the same moons)
export function moonsOf(planet, draws = drawsFor(planet.seed)) {
  const r = planet.radius;
  const ring = ringFrom(planet, draws);
  const lo = Math.max(1.8 * r, ring ? ring.outer : 0);
  const slot = ((4.4 * r - lo) * (planet.moonSpan ?? 1)) / (planet.moons || 1); // (moonSpan: a span drawn in, astraLaid)
  const moons = [];
  const astra = planet.astraMoons ?? (planet.astra ? astraMoonsOf(planet.astra) : null);
  for (let k = 0; k < planet.moons; k++) {
    const [o, t, s, ph, ti, seed] = draws.moon(k);
    const orbit = lo + (k + range(() => o, 0.2, 1)) * slot;
    const A = astra?.[k];
    moons.push({
      id: `${planet.id}:${k}`,
      k,
      name: A ? A.name : `${planet.name} ${NUMERALS[k] ?? k + 1}`,
      type: A ? A.type : t < (ICY[planet.type] ?? 0.15) ? "icy" : "rocky",
      seed,
      radius: A ? A.radius : Math.max(3, range(() => s, 0.08, 0.25) * r),
      ...(A ? { astra: A.astra } : {}),
      orbit,
      phase: ph * Math.PI * 2,
      revs: revsFor(orbit),
      tilt: range(() => ti, -0.35, 0.35),
      ...(held(planet) ? {} : minedOf(seed)),
    });
  }
  // (a giant's outer moons, from a stream of their own, so the moons before them are as they were:
  // 0 to 3 more, each a slot of the span past 4.4 r out to 6.4 r)
  if (GIANTS.has(planet.type) && !held(planet) && !astra) {
    const more = draws.more();
    const span = (OUTER.to - OUTER.from) * r;
    for (let j = 0; j < more; j++) {
      const k = planet.moons + j;
      const [o, t, s, ph, ti, seed] = draws.moon(k);
      const orbit = OUTER.from * r + (j + range(() => o, 0.25, 0.85)) * (span / more);
      moons.push({
        id: `${planet.id}:${k}`,
        k,
        name: `${planet.name} ${NUMERALS[k] ?? k + 1}`,
        type: t < (ICY[planet.type] ?? 0.15) ? "icy" : "rocky",
        seed,
        radius: Math.max(3, range(() => s, 0.05, 0.14) * r),
        orbit,
        phase: ph * Math.PI * 2,
        revs: revsFor(orbit),
        tilt: range(() => ti, -0.5, 0.5),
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
  // (the claim by the old law's bodies where the row's are Astra's, made when first read: astraBodiesOf)
  for (const p of (old && system.oldPlanets) || system.planets) {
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

// The old chart radius is the apocentre. Eccentricity only spends spare
// room on its inner side and never pushes a planet out of the system. The
// inner planet keeps the circle that sets binary and station clearance.
export function archOrbits(planets) {
  let past = 0;
  for (const [i, planet] of planets.entries()) {
    const extent = extentOf(planet);
    const clearance = planet.orbit - extent - past - LAW.clear;
    const slotClearance = planet.orbit - (planet.slot ?? planet.orbit * .9);
    if (i > 0 && clearance > 0 && slotClearance > 0) {
      // This reads the body's existing seed without consuming another draw.
      const fraction = Number(BigInt(planet.seed ?? 0) & 255n) / 255;
      const inward = Math.min(.14 * planet.orbit, .5 * clearance, slotClearance) * (.25 + .75 * fraction ** 2);
      if (inward > .5) planet.inwardShare = inward / planet.orbit;
    }
    past = Math.max(past, Math.hypot(planet.orbit, planet.at[1] - planet.centre[1]) + extent);
  }
  return planets;
}

export function addBodies(sector) {
  return { ...sector, systems: sector.systems.map((s) => astraLazy(bodied(s))) };
}

// (a row with its bodies: centre, revs, moons and ring band, its reach and claim. One already made is as it was)
function bodied(s) {
  if (Object.prototype.hasOwnProperty.call(s, "oldPlanets")) return s;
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
  if (keptOld(s)) archOrbits(planets);
  const withBodies = { ...s, planets };
  return { ...withBodies, reach: systemReach(withBodies), claim: systemClaim(withBodies) };
}
const keptOld = (s) => !s.host && !ROSTER_SYSTEMS.has(String(s.id).toLowerCase()) && !/^e:0,0:/i.test(String(s.id));

// A generated system's bodies are Astra's (astraBodies.js), the Astra system its id opens, laid by the law round
// its star within the reach its old law's bodies had: everything the generator places round a system (its claim,
// its station, the fields, comets and things, the sector's lists) is placed by those as it always was, so nothing
// moves, and nothing placed by that reach comes near an Astra planet. They are made when first read (the owner's
// budget for making a sector holds: space.test.js), once a system and seed (ASTRA_KEPT of them). The old law's
// bodies stay on the row, unlisted, for what the generator measures by (stations.js's poleHeight). A family's
// system (`host`) is Astra's already (families.js)
export const ASTRA_KEPT = 4096;
const MOON_CLEAR = 8; // (the least between two bodies' reaches where nothing wider fits)
const PLANE = 40; // (stations.js's: every planet within this of its star's height)
const astraMade = new Map();
export function astraBodiesOf(row) {
  // (its station, where it has one, over its pole: stationsOf puts it on the row; a row made by addBodies alone
  // works it out from the old law's bodies it keeps. No Astra planet comes nearer)
  let pole = row.pole;
  if (pole === undefined && row.oldPlanets) {
    const st = stationOf(row, { sx: 0, sy: 0, sz: 0 });
    pole = st ? { h: Math.abs(st.at[1] - row.at[1]), size: st.size } : null;
  }
  // (within the further of the reach its old law's bodies had and the room round it: space.js's roomRound)
  const room = Math.max(row.reach, row.room ?? 0);
  const key = `${row.id}|${row.seed}|${room}|${pole?.h ?? ""}|${pole?.size ?? ""}`;
  const kept = astraMade.get(key);
  if (kept) {
    row.span = Math.max(row.span ?? room, kept.out);
    return kept.planets;
  }
  const astra = astraPlanets(row.id);
  if (!astra?.length) return row.oldPlanets ?? [];
  const near = pole ? (out) => Math.sqrt(Math.max(0, (out + 3 * pole.size) ** 2 - (pole.h - PLANE) ** 2)) + 1e-6 : () => 0;
  const planets = astraLaid(row.id, row.seed, row.star, row.culture, astra, astra.length, row.at, room, near).map((p) => {
    const made = MADE.get(p);
    MADE.delete(p);
    return { ...p, centre: row.at, revs: revsFor(p.orbit), moonList: made.moonList, ringBand: made.ringBand };
  });
  if (keptOld(row)) archOrbits(planets);
  // (how far they go, `span`: the few that reach past even the room they were held to raise it)
  const out = Math.max(0, ...planets.map((p) => p.orbit + extentOf(p)));
  row.span = Math.max(row.span ?? room, out);
  astraMade.set(key, { planets, out });
  if (astraMade.size > ASTRA_KEPT) astraMade.delete(astraMade.keys().next().value);
  return planets;
}
export function astraLazy(row) {
  // (a row the generator made, systemAt's: one made by hand, a test's or a family's, keeps the bodies it has)
  if (row.astra !== true || row.host || Object.prototype.hasOwnProperty.call(row, "oldPlanets") || !addressOf(String(row.id))) return row;
  Object.defineProperty(row, "oldPlanets", { value: row.planets, enumerable: false });
  return withAstraBodies(row);
}
// (the getter alone, on a row that came over from a worker without its bodies: job.js's withMoons)
export function withAstraBodies(row) {
  Object.defineProperty(row, "planets", {
    get() {
      const planets = astraBodiesOf(row);
      Object.defineProperty(row, "planets", { value: planets, enumerable: true, configurable: true, writable: true });
      return planets;
    },
    set(v) {
      Object.defineProperty(row, "planets", { value: v, enumerable: true, configurable: true, writable: true });
    },
    enumerable: true,
    configurable: true,
  });
  return row;
}
