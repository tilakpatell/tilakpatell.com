// From a direction on the planet to its district: the land's value, the hubs
// that raise it, the district's kind and the laws its streets, lots and heights
// follow. All closed forms of integer hashes; nothing here walks the planet.
import { hash, signed, unit } from './hash.js';
import { DISTRICTS, angleBetween, cellOf, cornersOf, cubeDirection, cubePoint, edgeHash, jittered, sectorsAcross } from './lattice.js';
import { lampOf } from './lights.js';

const SALT = Object.freeze({ hub: 11, hubAt: 12, warp: 21, kind: 31, pattern: 32, edge: 41, lamp: 51 });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);

// What a district can be. `built` ones carry lots; the others are drawn as
// their ground. Lengths in metres. `tone` is the albedo the district shows from
// far off, held to what cities measure (0.12 to 0.16 over a whole city).
export const LAWS = Object.freeze({
  core: { built: true, sunk: 4, homes: false, median: 110, sigma: 0.55, tail: 0.03, tall: 320, storey: 3.9, lot: 45, depth: 30, blocks: [[61, 200], [80, 240], [113, 113]], local: 18, collector: 30, every: 4, wall: 2, setback: 0, tone: 0.13 },
  high: { built: true, sunk: 3, homes: true, median: 75, sigma: 0.4, tail: 0.02, tall: 220, storey: 3.1, lot: 40, depth: 30, blocks: [[80, 160], [113, 113], [120, 200]], local: 16, collector: 26, every: 4, wall: 1, setback: 2, tone: 0.14 },
  mid: { built: true, sunk: 2, homes: true, median: 24, sigma: 0.25, tail: 0.003, tall: 110, storey: 3.1, lot: 18, depth: 22, blocks: [[113, 113], [61, 186], [61, 240]], local: 15, collector: 22, every: 5, wall: 1.5, setback: 0, tone: 0.15 },
  old: { built: true, sunk: 2, homes: true, median: 12, sigma: 0.3, tail: 0, tall: 60, storey: 3.1, lot: 7.6, depth: 15, blocks: [[61, 120], [50, 90], [40, 70]], local: 9, collector: 15, every: 6, wall: 2, setback: 0, tone: 0.16 },
  low: { built: true, sunk: 1, homes: true, median: 7, sigma: 0.2, tail: 0, tall: 30, storey: 3.1, lot: 18, depth: 30, blocks: [[61, 186], [80, 200]], local: 15, collector: 22, every: 6, wall: 1, setback: 5, tone: 0.17 },
  works: { built: true, sunk: 1, homes: false, median: 13, sigma: 0.35, tail: 0.01, tall: 90, storey: 9, lot: 90, depth: 80, blocks: [[240, 320], [200, 400]], local: 22, collector: 30, every: 3, wall: 1, setback: 6, tone: 0.2 },
  port: { built: true, sunk: 1, homes: false, median: 9, sigma: 0.3, tail: 0.02, tall: 140, storey: 9, lot: 150, depth: 120, blocks: [[320, 480]], local: 30, collector: 40, every: 2, wall: 1, setback: 20, tone: 0.18 },
  heat: { built: true, sunk: 2, homes: false, median: 26, sigma: 0.15, tail: 0.03, tall: 180, storey: 13, lot: 60, depth: 110, blocks: [[240, 480]], local: 12, collector: 30, every: 4, wall: 4, setback: 4, tone: 0.24 },
  park: { built: false, tone: 0.11 },
  water: { built: false, tone: 0.06 },
  open: { built: false, tone: 0.16 },
  none: { built: false, tone: 0 },
});
export const KINDS = Object.freeze(Object.keys(LAWS));

// A share of sector corners carry a hub: a centre the land's value rises to.
export const HUB_SHARE = 0.55;
// A hub reaches this share of a sector's angle. With the corner's wander (0.3)
// it stays inside the sectors that share the corner (0.3 + 0.4 < 0.707, the
// narrowest a sector gets), so a point asks only its own sector's four corners.
export const HUB_REACH = 0.4;

// The numbers a world's city is laid out on.
export function gridOf(profile, radiusKm) {
  const ns = sectorsAcross(radiusKm, profile.sectorKm);
  return { ns, nd: ns * DISTRICTS, radius: radiusKm * 1000, radiusKm, seed: profile.seed | 0, planet: profile.extent === 'planet', profile, cache: new Map(), capital: profile.capital || null };
}

export function hubAt(p, g) {
  if (!g.planet || unit(p[0], p[1], p[2], g.seed, SALT.hub) >= HUB_SHARE) return null;
  const reach = HUB_REACH * (Math.PI / 2) / g.ns;
  return {
    direction: jittered(p, g.ns, g.seed, SALT.hubAt),
    weight: 0.55 + 0.45 * unit(p[0], p[1], p[2], g.seed, SALT.hub, 1),
    reach,
    falloff: reach * (0.2 + 0.12 * unit(p[0], p[1], p[2], g.seed, SALT.hub, 2)),
    megatower: unit(p[0], p[1], p[2], g.seed, SALT.hub, 3) < 0.7,
    // The hub's own ground: a round basin the trenches open into, wider than
    // the widest trench, with the megatower at its middle.
    basin: 1100 + 300 * unit(p[0], p[1], p[2], g.seed, SALT.hub, 4),
    tower: 1200 + 800 * unit(p[0], p[1], p[2], g.seed, SALT.hub, 5),
    foot: 180 + 80 * unit(p[0], p[1], p[2], g.seed, SALT.hub, 6),
    id: hash(p[0], p[1], p[2], g.seed, SALT.hub, 7),
  };
}

// The hubs a direction can feel: its own sector's corners.
export function hubsNear(d, g) {
  const s = cellOf(d, g.ns);
  return cornersOf(s.f, s.i, s.j, g.ns).map((p) => hubAt(p, g)).filter(Boolean);
}

const cut = (t) => (t >= 1 ? 0 : (1 - t * t) ** 2);

// The land's value at a direction, 0..1: a floor where the city is planet-wide
// and e^(-r/r0) round each hub; round each named centre otherwise.
export function valueAt(d, g) {
  const p = g.profile;
  if (g.planet) {
    const floor = p.floor ?? 0.32;
    let sum = 0;
    for (const h of hubsNear(d, g)) { const a = angleBetween(d, h.direction); sum += h.weight * Math.exp(-a / h.falloff) * cut(a / h.reach); }
    // The capital is a hub of its own, wherever the world's row puts it.
    if (g.capital) { const km = angleBetween(d, g.capital.direction) * g.radiusKm; sum += Math.exp(-km / CAPITAL_FALLOFF) * cut(km / CAPITAL_REACH); }
    return clamp01(floor + (1 - floor) * sum);
  }
  let best = 0;
  for (const c of p.extent || []) {
    const km = angleBetween(d, c.direction) * g.radiusKm;
    best = Math.max(best, Math.exp(-km / (c.radiusKm / 3)) * cut(km / c.radiusKm));
  }
  return best;
}

// The hub basin a direction lies in, if any, and how far from its middle (m).
export function basinAt(d, g) {
  for (const h of hubsNear(d, g)) { const r = angleBetween(d, h.direction) * g.radius; if (r < h.basin) return { hub: h, r }; }
  return null;
}

// A megatower's roof at `r` metres from its axis: six tiers, each narrower and
// higher, the first a broad buttressed foot. 0 outside its foot.
export const TOWER_TIERS = 6;
export function towerRoof(hub, r) {
  let roof = 0;
  for (let k = 0; k < TOWER_TIERS; k++) { if (r >= hub.foot * (1 - k / (TOWER_TIERS + 1))) break; roof = hub.tower * ((k + 1) / TOWER_TIERS) ** 0.8; }
  return roof;
}

// A capital raises the land's value round it, falling off over this many km and
// gone by its reach.
export const CAPITAL_FALLOFF = 18;
export const CAPITAL_REACH = 90;

// How old the city is at a direction, 0 (new) to 1 (old and worn): the
// profile's age at the capital, older with distance from it, oldest on the far
// side of the world. With no capital, the profile's age everywhere.
export function ageAt(d, g) {
  const base = g.profile.age ?? 0.5;
  return g.capital ? clamp01(base + (1 - base) * 0.8 * angleBetween(d, g.capital.direction) / Math.PI) : base;
}

// The most a building may rise at a direction because of a place that must
// command its view: inside a precinct round a monument, roofs are held low at
// its foot and let go by the precinct's edge. Infinity elsewhere.
export function ceilingAt(d, g) {
  let most = Infinity;
  for (const p of g.capital?.precincts || []) {
    const r = angleBetween(d, p.direction) * g.radius;
    if (r < p.radius) most = Math.min(most, p.low + (p.rim - p.low) * (r / p.radius) ** 2);
  }
  return most;
}

// Whether a direction is on the clear ground a monument stands on (no lots).
export const forecourtAt = (d, g) => (g.capital?.precincts || []).some((p) => angleBetween(d, p.direction) * g.radius < (p.court ?? 0));

// The trench artery a direction lies in, if any: on a planet-wide city, hubs at
// neighbouring corners of a sector are joined by a straight cut as deep as the
// city is tall. Returns its half-width and how far inside it the point is, in
// metres, or null.
// The trench along the sector edge from corner p to corner q, when both carry a
// hub: half its width and its depth in metres, and its hash.
export function trenchOf(p, q, g) {
  const id = edgeHash(p, q, g.seed, SALT.edge);
  return { half: 250 + 750 * ((id >>> 8) / 16777216), depth: 150 + 350 * (id & 255) / 255, id };
}

export function trenchAt(d, g) {
  if (!g.planet) return null;
  const s = cellOf(d, g.ns), corners = cornersOf(s.f, s.i, s.j, g.ns);
  let found = null;
  for (let k = 0; k < 4; k++) {
    const p = corners[k], q = corners[(k + 1) % 4], a = hubAt(p, g), b = hubAt(q, g);
    if (!a || !b) continue;
    const { half, depth, id: h } = trenchOf(p, q, g);
    const A = a.direction, B = b.direction;
    const n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    const off = Math.abs(Math.asin((d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l)) * g.radius;
    const span = angleBetween(A, B);
    if (off < half && angleBetween(d, A) <= span && angleBetween(d, B) <= span && (!found || half - off > found.inside)) found = { half, inside: half - off, id: h, depth };
  }
  return found;
}

// A smooth, bounded wander of the direction a district is looked up at, so the
// lattice's borders are gentle curves on the ground and the cube it is cut on
// does not show. Value noise on whole 3D cells from the same hash; its slope is
// under 1, so it never folds the ground over.
export function wander(d, g) {
  const cell = (Math.PI / 2) / g.nd, f = 1 / (3 * cell), amp = 0.3 * cell;
  const x = d[0] * f, y = d[1] * f, z = d[2] * f;
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const u = smooth(x - X), v = smooth(y - Y), w = smooth(z - Z);
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const n = (i, j, l) => signed(X + i, Y + j, Z + l, g.seed, SALT.warp, k);
    const lerp = (a, b, t) => a + (b - a) * t;
    out[k] = d[k] + amp * lerp(lerp(lerp(n(0, 0, 0), n(1, 0, 0), u), lerp(n(0, 1, 0), n(1, 1, 0), u), v), lerp(lerp(n(0, 0, 1), n(1, 0, 1), u), lerp(n(0, 1, 1), n(1, 1, 1), u), v), w);
  }
  const l = Math.hypot(out[0], out[1], out[2]);
  return [out[0] / l, out[1] / l, out[2] / l];
}

const DEG = Math.PI / 180;
// A whole district left as a park is rare (a Central Park); most green is a
// block here and there, which `city.js` leaves open.
const PARK = 0.015;
function kindOf(value, h, centre, g, ground) {
  const land = ground ? ground(centre) : null, keep = g.profile.keep || {};
  if (land?.sea && keep.water !== false) return 'water';
  if (land && land.slope > (keep.relief ?? 0.15)) return 'open';
  return kindByValue(value, h, g.planet && Math.abs(Math.asin(centre[1])) > 62 * DEG, g.planet);
}

// A district's kind from its land's value and its hash h (0..1), `polar` where a
// planet-wide city's heat is shed (past 62 degrees of latitude), `planet` for a
// planet-wide city (heat works stand among its middling districts too): the far
// view averages this over h (far.js).
export function kindByValue(value, h, polar, planet = true) {
  if (value <= 0.02) return 'none';
  if (polar && h < 0.5) return 'heat';
  if (value > 0.72) return h < PARK ? 'park' : 'core';
  if (value > 0.5) return h < PARK ? 'park' : h < 0.1 ? 'port' : h < 0.6 ? 'high' : 'mid';
  if (value > 0.3) return h < PARK ? 'park' : h < 0.18 ? 'works' : planet && h < 0.3 ? 'heat' : h < 0.64 ? 'mid' : 'old';
  return h < 0.3 ? 'works' : h < 0.55 ? 'old' : 'low';
}

// The district a direction is in. `ground(direction) → { sea, slope }` is the
// world's own land, when the caller has it. Cached by address.
export function districtAt(direction, g, ground) {
  const c = cellOf(wander(direction, g), g.nd), key = (c.f * g.nd + c.i) * g.nd + c.j;
  let made = g.cache.get(key);
  if (!made) {
    const centre = cubeDirection(cubePoint(c.f, c.i + 0.5, c.j + 0.5, g.nd), g.nd);
    const east = cubeDirection(cubePoint(c.f, c.i + 1, c.j + 0.5, g.nd), g.nd), west = cubeDirection(cubePoint(c.f, c.i, c.j + 0.5, g.nd), g.nd);
    const north = cubeDirection(cubePoint(c.f, c.i + 0.5, c.j + 1, g.nd), g.nd), south = cubeDirection(cubePoint(c.f, c.i + 0.5, c.j, g.nd), g.nd);
    const dot = east.map((x, k) => x - west[k]).reduce((s, x, k) => s + x * centre[k], 0);
    let e1 = east.map((x, k) => x - west[k] - dot * centre[k]);
    const l = Math.hypot(e1[0], e1[1], e1[2]);
    e1 = e1.map((x) => x / l);
    const e2 = [centre[1] * e1[2] - centre[2] * e1[1], centre[2] * e1[0] - centre[0] * e1[2], centre[0] * e1[1] - centre[1] * e1[0]];
    const id = hash(c.f, c.i, c.j, g.seed), value = valueAt(centre, g);
    const kind = kindOf(value, unit(id, SALT.kind), centre, g, ground), law = LAWS[kind];
    const corners = cornersOf(c.f, c.i, c.j, g.nd);
    // Each border's arterial: 30 to 40 m, one in six a boulevard of 60.
    const borders = corners.map((p, k) => { const h = (edgeHash(p, corners[(k + 1) % 4], g.seed, SALT.edge) >>> 8) / 16777216; return h < 1 / 6 ? 60 : 30 + 10 * ((h * 97) % 1); });
    let pattern = null;
    if (law.built) {
      const block = law.blocks[hash(id, SALT.pattern, 1) % law.blocks.length];
      pattern = {
        angle: unit(id, SALT.pattern, 2) * Math.PI / 2, w: block[1], d: block[0], local: law.local, collector: law.collector, every: law.every,
        diagonal: unit(id, SALT.pattern, 3) < 0.15 ? unit(id, SALT.pattern, 4) * Math.PI : null,
      };
    }
    const s = cellOf(centre, g.ns);
    made = {
      shaft: undefined,
      f: c.f, i: c.i, j: c.j, id, centre, e1, e2, value, kind, law, pattern, borders,
      width: angleBetween(east, west) * g.radius, depth: angleBetween(north, south) * g.radius,
      age: ageAt(centre, g), lamp: lampOf(ageAt(centre, g), unit(s.f, s.i, s.j, g.seed, SALT.lamp)), sector: [s.f, s.i, s.j],
    };
    if (g.cache.size > 4096) g.cache.clear();
    g.cache.set(key, made);
  }
  // Where in the district the asked direction is: 0..1 each way on the lattice
  // (for the borders), and metres in the district's own flat frame (for streets).
  const q = direction[0] * made.centre[0] + direction[1] * made.centre[1] + direction[2] * made.centre[2];
  const x = (direction[0] * made.e1[0] + direction[1] * made.e1[1] + direction[2] * made.e1[2]) / q * g.radius;
  const y = (direction[0] * made.e2[0] + direction[1] * made.e2[1] + direction[2] * made.e2[2]) / q * g.radius;
  return { district: made, s: c.x, t: c.y, x, y };
}

// The arterial a point of a district lies on, from where it is on the lattice:
// its width in metres, or 0. Borders in turn: j = 0, i = 1, j = 1, i = 0.
export function arterialAt(district, s, t) {
  const off = [t * district.depth, (1 - s) * district.width, (1 - t) * district.depth, s * district.width];
  let width = 0;
  for (let k = 0; k < 4; k++) if (off[k] < district.borders[k] / 2) width = Math.max(width, district.borders[k]);
  return width;
}
