// The far galaxies, from a place: which of the universe's galaxies
// (lib/space/galaxies.js) are on the sky from where the ship is, which way
// each lies, how big it is there and how it is turned to you. A galaxy on
// the map's sky is one of these: a place, with a name, where it lies; put
// the nose on it and jump, and it is where you come out. From far off it is
// a smudge; nearer, its disc opens in its own plane; and as the ship comes
// into it the picture of it gives way to the band it is from inside
// (./place.js's BAND_OUT: the same curve, the other way up).
//
// Pure numbers, tested in Node; ./galaxyField.js draws them.
//
// GALAXY_SKY → the numbers the drawing and the aim share
// galaxyMost({ small, level }) → how many are drawn a tier
// galaxyFade(over) → 0 inside a galaxy's disc (it is the band), 1 from outside it (`over`: ./place.js's discOver)
// galaxyDrawn(span) → how big it is drawn (radians, its disc's radius on the sky): its span from GALAXY_SKY.near
//   on, bigger than it is further off, so a far galaxy is still many times a star's size
// galaxyLight(span) → how bright its picture is, GALAXY_LIGHT_LEAST (0.45) … 1: the farther the fainter
// discWays(axis) → { u, v }: a disc's own two ways (unit), the same for a galaxy wherever it is seen from
// galaxySky([x, y, z], { most }) → [{ id, name, at, dir: unit [x, y, z], dist, span (radians, its disc's radius
//   on the sky), drawn, light (galaxyDrawn's and galaxyLight's of its span), over, fade (0 … 1: how much of its picture shows), u, v: unit [x, y, z] (its disc's own two ways),
//   face (0 edge on … 1 face on), kind, arms, wind, seed, old, young }], the biggest on the sky first
// galaxyPort(galaxy, universe = UNIVERSE) → the id of the system a jump at it comes out by (the first of the
//   sector its heart is in, or of one beside it) | null
// galaxyTargets(rows, port = galaxyPort) → [{ id, galaxy, name, at, gen: true, sky: true, seen }]: the ones there
//   is enough of to put the nose on

import { sectorAt, spaceId } from '../../../lib/space/address';
import { galaxiesNear } from '../../../lib/space/galaxies';
import { LEAD, UNIVERSE, leadSystem } from '../../expanse/shared/gen';
import { BAND_OUT, HOME_GALAXY, discOver } from './place';

export const GALAXY_SKY = Object.freeze({
  // under this (radians across its half) a galaxy is not drawn, and it comes up to full by twice it
  least: 0.004,
  // how much of one there must be to aim at
  aim: 0.35,
  // from this (radians across its half) a galaxy is drawn as big as it is; under it, bigger than it is, by the
  // `grow` power of its size. At its true size a far galaxy was a smudge no bigger than a bright star, its light
  // all in its heart; a galaxy is far bigger than a star, so it is drawn so till it is very far off, and still
  // smaller the farther, so how far it is reads
  near: 0.1,
  grow: 0.7,
});

export const galaxyDrawn = (span) => (span >= GALAXY_SKY.near ? span : GALAXY_SKY.near * (Math.max(span, 0) / GALAXY_SKY.near) ** GALAXY_SKY.grow);
export const GALAXY_LIGHT_LEAST = 0.45;
const LIGHT_LEAST = GALAXY_LIGHT_LEAST;
export const galaxyLight = (span) => LIGHT_LEAST + (1 - LIGHT_LEAST) * Math.min(1, Math.max(0, Math.log(Math.max(span, 1e-12) / GALAXY_SKY.least) / Math.log(GALAXY_SKY.near / GALAXY_SKY.least)));

const MOST = { ultra: 48, high: 48, mid: 32, low: 20 };
export const galaxyMost = ({ small = false, level = null } = {}) => (small ? MOST.low : (MOST[level] ?? MOST.mid));

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const galaxyFade = (over) => smooth(BAND_OUT[0], BAND_OUT[1], over);

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
// a disc's own two ways, from its axis (the same two for a galaxy, wherever it is seen from)
export function discWays(axis) {
  const u = unit(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  return { u, v: unit(cross(axis, u)) };
}
const frames = new Map();
function frameOf(g) {
  let f = frames.get(g.id);
  if (!f) {
    f = discWays(g.axis);
    if (frames.size > 2000) frames.clear();
    frames.set(g.id, f);
  }
  return f;
}

export function galaxySky(point, { most = MOST.mid } = {}) {
  const p = [0, 1, 2].map((i) => (Number.isFinite(point?.[i]) ? point[i] : 0));
  const out = [];
  for (const g of galaxiesNear(p, { home: HOME_GALAXY, most })) {
    const fade = galaxyFade(discOver(g, p)) * smooth(GALAXY_SKY.least, GALAXY_SKY.least * 2, g.span);
    if (fade <= 0) continue;
    const dir = unit([g.at[0] - p[0], g.at[1] - p[1], g.at[2] - p[2]]);
    const { u, v } = frameOf(g);
    out.push({ id: g.id, name: g.name, at: g.at, dir, dist: g.dist, span: g.span, drawn: galaxyDrawn(g.span), light: galaxyLight(g.span), over: g.over, fade, u, v, face: Math.abs(dir[0] * g.axis[0] + dir[1] * g.axis[1] + dir[2] * g.axis[2]), kind: g.kind, arms: g.arms, wind: g.wind, seed: g.seed, old: g.old, young: g.young });
  }
  return out;
}

// (the heart's own sector first, then the six beside it: a sector with nothing in its first few is rare)
const BESIDE = [
  [0, 0, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, 1, 0],
  [0, -1, 0],
];
const ports = new Map();
export function galaxyPort(g, universe = UNIVERSE) {
  const key = `${universe}:${g.id}`;
  if (ports.has(key)) return ports.get(key);
  const c = sectorAt(g.at[0], g.at[1], g.at[2]);
  let id = null;
  for (const [x, y, z] of BESIDE) {
    for (let i = 0; i < LEAD && !id; i++) {
      const tryId = spaceId([c[0] + x, c[1] + y, c[2] + z], i);
      if (leadSystem(universe, tryId)) id = tryId;
    }
    if (id) break;
  }
  if (ports.size > 500) ports.clear();
  ports.set(key, id);
  return id;
}

// (how much a galaxy draws the aim: a star's `seen` is its brightness, 0 … 1.15; a galaxy's, by how big it is)
const seenOf = (row) => row.fade * Math.min(1.2, 0.5 + row.span * 8);

export function galaxyTargets(rows, port = galaxyPort) {
  const out = [];
  for (const row of rows) {
    if (row.fade < GALAXY_SKY.aim) continue;
    const id = port(row);
    if (id) out.push({ id, galaxy: row.id, name: row.name, at: row.at, gen: true, sky: true, seen: seenOf(row) });
  }
  return out;
}
