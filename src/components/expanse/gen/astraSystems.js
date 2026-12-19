// Astra makes the system. The Expanse supplies its slot in the flight grid,
// game seeds (mining, encounters, etc.) and the clock the map shares.
// Only plain rows cross the worker boundary. Never send Astra’s cyclic
// references or vectors, nor run an independent climate roll in orbit.

// (first: Astra's switches are set before any of its modules is evaluated)
import '../../../lib/space/astraSwitches.js';
import { milky } from '../../../astra/catalog.js';
import { lookup } from '../../../astra/expedition.js';
import { generatedStar, systemSketch } from '../../../astra/generate.js';
import { addressOf } from '../../../lib/space/oldIds.js';
import { POWER, bodyRadius, orbitOf, starRadius, systemPlane } from '../../../lib/space/milkyway.js';
import { familyOf, profileOf } from '../../../lib/space/worldProfile.js';
import { inStep } from './moonLanes.js';
import { revsFor } from './orbits.js';
import { hash64, moonSeed, planetSeed, rngOf } from './seed.js';
import { STAR_CLASSES } from './tables.js';

const DEG = Math.PI / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// REAL_SCALE (off): a generated system laid on the home system's law (lib/space/milkyway.js's: starRadius, bodyRadius,
// orbitOf), its orbits at their true inclinations, so its bodies are as big as the Solar System's against the same
// ruler (the size audit, docs/superpowers/evidence/real-galaxy/2026-12-16-size-audit.md). Step 1 of the real-scale
// relayout (docs/superpowers/plans/2026-12-16-the-real-scale-relayout.md): such a system needs the room only spacing
// gives (step 3), so it is off, and the generator is byte-equal while it is.
export const REAL_SCALE = false;

function light(star, real = REAL_SCALE) {
  const c = STAR_CLASSES.find((s) => s.class === star.spec[0]);
  const size = real ? starRadius(star.r / 695700) : Math.round(clamp(165 * (star.r / 695700) ** POWER, ...c.size));
  return { class: c.class, color: c.color, size };
}

// Far stars need no planets, but must be the same light as on arrival.
export const starOf = (id) => light(generatedStar(milky, Number(addressOf(id).split(':')[2])));

// The worker only transmits addresses. Only bodies seen up close need an
// atmosphere. Cache a plain profile there on first use, off the wire.
function atmosphere() {
  const value = profileOf(lookup(this.address));
  if (Object.isExtensible(this)) Object.defineProperty(this, 'astra', { value });
  return value;
}

// A planet's colour is Astra's tint, which only the whole world has (its air and deck set it). A chart lays out
// hundreds of systems and shows the colour of few, so it is read from the world when first asked for and kept.
// It is a row's own enumerable value all the same: a copy, a spread or a digest reads it and gets the colour.
function colour() {
  const value = hex(lookup(this.address).tint);
  Object.defineProperty(this, 'color', { value, enumerable: true, configurable: true, writable: true });
  return value;
}
const lazy = (body, key) => Boolean(Object.getOwnPropertyDescriptor(body, key)?.get);

export function withProfile(body) {
  if (!body.address) return body;
  Object.defineProperty(body, 'astra', { get: atmosphere, configurable: true });
  // (a planet's alone: a moon's row has no colour of its own)
  if (!('color' in body) && body.orbit !== undefined && body.k === undefined) Object.defineProperty(body, 'color', { get: colour, set(value) { Object.defineProperty(this, 'color', { value, enumerable: true, configurable: true, writable: true }); }, enumerable: true, configurable: true });
  return body;
}

// A copy of a row with more on it, its colour still unread: a spread would read it, and so make the world.
export function carry(body, more = null) {
  return withProfile(Object.assign(plain(body), more));
}

// The row as plain values for the wire, with nothing unread on it (a message's copy would read a getter): the
// other side puts the reading back (job.js's withMoons).
export function plain(body, drop = null) {
  const copy = {};
  for (const key of Object.keys(body)) if (key !== drop && !lazy(body, key)) copy[key] = body[key];
  return copy;
}

function moonRows(planet, body) {
  const { id, radius, seed } = planet;
  // Keep the orbits in their physical order, compressed into the flight
  // grid’s clear lanes beyond the rings. A lane uses the shared clock.
  const inner = planet.rings ? 2.6 : 1.8;
  return inStep(body.moons.map((m, k) => {
    const key = moonSeed(seed, k);
    // Leave room to park by the planet between its rings and the first moon.
    const offset = 0.75 + 0.25 * rngOf(key)();
    const orbit = radius * (inner + (4.4 - inner) * ((k + offset) / body.moons.length));
    return {
      id: `${id}:${k}`, address: m.id, k, name: m.name, type: m.k === 6 ? 'icy' : 'rocky', seed: key,
      radius: clamp(26 * m.er ** POWER, 3, 0.25 * radius),
      orbit, phase: DEG * m.anomaly, revs: revsFor(orbit), tilt: DEG * m.inclination,
      ...(rngOf(hash64(key, 'mined'))() < 0.1 && { mined: true }),
    };
  }));
}

export function satellitesOf(planet) {
  return planet.moons ? moonRows(planet, lookup(planet.address)).map(withProfile) : [];
}

// The map compresses the same system into a flight sector. Bound the radius
// and reserve each planet’s entire envelope, including moons at 4.4 radii.
// Even nine planets at the upper bound fit the map’s WIDE_MAX of 6,500.
function layout(id, seed, ringBandOf, real = REAL_SCALE) {
  const address = addressOf(id);
  // (a sketch: the star, the orbits, the sizes and the classes, and no world made)
  const host = systemSketch(milky, Number(address.split(':')[2]));
  const star = light(host, real);
  const plane = real ? systemPlane(seed) : null;
  let edge = star.size;
  const planets = host.planets.map((o, j) => {
    const radius = real ? bodyRadius(o.er) : Math.round(clamp(26 * o.er ** POWER, 18, Math.min(54, star.size * 0.6)));
    const p = {
      id: `${id}:${j}`, address: o.id, name: o.name, type: familyOf(o),
      radius, moons: o.moons.length, rings: o.rings, seed: planetSeed(seed, j),
    };
    const moonList = moonRows(p, o);
    const ringBand = ringBandOf(p);
    const extent = Math.max(radius, ringBand?.outer ?? 0, ...moonList.map((m) => m.orbit + m.radius));
    const scaled = 4 * star.size * (o.axis / host.planets[0].axis) ** 0.5;
    // (on the law, its true distance, kept clear of the one inside it; else compressed into the sector's room)
    const orbit = real ? Math.max(orbitOf(o.axis), edge + extent) : Math.max(4 * star.size, edge + 40 + extent, Math.min(1500 + j * 180, scaled));
    const a = DEG * o.anomaly;
    p.orbit = orbit;
    const rise = orbit * Math.sin(DEG * o.inclination);
    // (on the law, in the system's own plane, at its own inclination to the galaxy's: milkyway.js's systemPlane)
    // (on its orbit: the in-plane part shortened by the inclination's cosine, so the planet is its orbit's distance out)
    const flat = Math.cos(DEG * o.inclination);
    const offset = real ? plane.toMap([Math.cos(a) * orbit * flat, rise, Math.sin(a) * orbit * flat]) : [Math.cos(a) * orbit, Math.min(40, rise), Math.sin(a) * orbit];
    edge = orbit + extent;
    return { p, offset, moonList, ringBand };
  });
  return { address, name: host.name, star, planets, ...(plane && { up: plane.up }) };
}

// A system laid on the home system's law, whatever REAL_SCALE says: for its tests, and for the steps that switch it on.
export const islandOf = (id, seed, ringBandOf = () => null) => layout(id, seed, ringBandOf, true);

// Keep only compact chart rows so a return, a neighbouring sector’s overlap
// or a second placement trial need not rebuild the full physical system.
// Give every reader fresh mutable rows and never hold the cyclic host.
const layouts = new Map();
export function astraSystem(id, seed, at, made, ringBandOf) {
  let system = layouts.get(seed);
  if (!system) {
    system = layout(id, seed, ringBandOf);
    if (layouts.size >= 3072) layouts.delete(layouts.keys().next().value);
    layouts.set(seed, system);
  }
  const planets = system.planets.map(({ p, offset, moonList, ringBand }) => {
    const body = withProfile({ ...p, at: [at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]] });
    made.set(body, { moonList: moonList.map((m) => withProfile({ ...m })), ringBand: ringBand && { ...ringBand } });
    return body;
  });
  return { address: system.address, name: system.name, star: { ...system.star }, planets };
}
