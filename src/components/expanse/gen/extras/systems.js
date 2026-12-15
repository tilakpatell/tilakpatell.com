// Things round the systems: asteroid and ice fields at a system's edge,
// comets on long ellipses round its star, and mining rigs in the fields.
// Each comes from its system's own seed, so a system's stars and planets are
// the same whether it has one or not. Pure (no three.js).
//
// FIELD, COMET, RIG: the numbers each is drawn from
// FIELDS, COMETS, RIGS: the lists (w20000 +, w30000 +, w40000 +)
// tailOf(row, t) → { dir, length }: a comet's tail, pointing from its star, longest at
//   perihelion (its full `tail` within 2 q, a share 0.15 of it at most past 13.3 q)
// A comet keeps off a gargantuan's solid parts (ctx.keeps) and a hand-made place's sphere
//   (keepOuts.js) by the sphere round its star that its whole path and tail fit in, and off a
//   clearing (ctx.clearings, the arrival's sight in the shared core: space.js's fullSector) and the
//   band a hand-made world sweeps going round its star by its path itself, its size and tail on: a
//   comet turned away renumbers every comet after it in the sector, so one goes only where its path
//   meets the clearing or the band

import { SECTOR } from '../../../../lib/space/address.js';
import { KEEP_OUTS, clearOfKeepOuts, keepGap } from '../keepOuts';
import { COMET_PERIOD, pathAt, pathSpeed, rowAt } from '../paths';
import { range } from '../seed';
import { THING_NAMES, cometName } from '../tables';
import { placedOf, quickRng, quickSeed, roomFor } from './place';
import { shapeShare } from './region';

export const FIELD = Object.freeze({ share: 1 / 3, ice: 0.3, size: [250, 700], out: [1.15, 1.6], height: 300 });
export const COMET = Object.freeze({ share: 0.25, size: [6, 20], q: [1.2, 2.0], Q: [1.5, 3], tail: [60, 160], tilt: 0.6, fast: 0.25 });
export const RIG = Object.freeze({ share: 1 / 3, size: [40, 90] });

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sphere = (rng) => {
  const z = rng() * 2 - 1;
  const a = rng() * 2 * Math.PI;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};

function fieldsOf(ctx, made) {
  const out = [];
  const placed = placedOf(made);
  for (const sys of ctx.systems) {
    const seed = quickSeed(sys.seed, 'field');
    const rng = quickRng(seed);
    if (!(rng() < shapeShare(ctx, 'field', FIELD.share))) continue;
    const size = range(rng, ...FIELD.size);
    const ice = rng() < shapeShare(ctx, 'ice', FIELD.ice);
    const a = rng() * 2 * Math.PI;
    const k = range(rng, ...FIELD.out);
    const h = range(rng, -FIELD.height, FIELD.height);
    // at its system's edge, which is its reach now its planets stand where they do: a field goes out with
    // them, or a planet would plough through it. Where there is no room there it stays where the old edge
    // (the system's claim) put it, so no field a link names is lost
    const spot = (out1) => [sys.at[0] + Math.cos(a) * out1, sys.at[1] + h, sys.at[2] + Math.sin(a) * out1];
    let at = spot(k * sys.reach);
    if (!roomFor(at, { size, own: sys.id }, ctx, placed)) {
      if (sys.claim === undefined || sys.claim === sys.reach) continue;
      at = spot(k * sys.claim);
      if (!roomFor(at, { size, own: sys.id }, ctx, placed)) continue;
    }
    placed.push({ at, r: size });
    out.push({ kind: ice ? 'icefield' : 'field', name: `${sys.name} ${THING_NAMES[ice ? 'icefield' : 'field']}`, at, size, system: sys.id, seed });
  }
  return out;
}

function inCube(focus, origin, reach) {
  for (let k = 0; k < 3; k++) if (Math.abs(focus[k] - origin[k]) + reach > SECTOR / 2) return false;
  return true;
}

// (another system's star within span + its reach of this one's: squared, no hypot, over some 270)
function crowded(systems, sys, span) {
  const [x, y, z] = sys.at;
  for (const o of systems) {
    if (o === sys) continue;
    const r = span + (o.claim ?? o.reach);
    const dx = o.at[0] - x;
    const dy = o.at[1] - y;
    const dz = o.at[2] - z;
    if (dx * dx + dy * dy + dz * dz < r * r) return true;
  }
  return false;
}

// (the keep-outs a comet's star is kept from by its whole path's sphere, and the bands, which its path is kept from)
const SPHERES = KEEP_OUTS.filter((k) => !k.ring);
const RINGS = KEEP_OUTS.filter((k) => k.ring);

// (every point of the ellipse clear of the band k by r, as pathClear is of a sphere: keepOuts.js's keepGap, the
// distance from the band's edge)
function ringPathClear(path, k, r, n = 64) {
  const { focus, q, e, peri, normal } = path;
  const a = q / (1 - e);
  const b = a * Math.sqrt(1 - e * e);
  const side = [normal[1] * peri[2] - normal[2] * peri[1], normal[2] * peri[0] - normal[0] * peri[2], normal[0] * peri[1] - normal[1] * peri[0]];
  const min = r + (a * Math.PI) / n;
  for (let i = 0; i < n; i++) {
    const E = (2 * Math.PI * i) / n;
    const x = a * (Math.cos(E) - e);
    const y = b * Math.sin(E);
    if (keepGap(k, [focus[0] + x * peri[0] + y * side[0], focus[1] + x * peri[1] + y * side[1], focus[2] + x * peri[2] + y * side[2]]) < min) return false;
  }
  return true;
}

// (every point of the ellipse clear of the sphere k by r: n points even in eccentric anomaly E, kept a·π/n further
// off, since a point on the ellipse moves at most a for a radian of E, so none is further than that from one of them)
function pathClear(path, k, r, n = 64) {
  const { focus, q, e, peri, normal } = path;
  const a = q / (1 - e);
  const b = a * Math.sqrt(1 - e * e);
  const side = [normal[1] * peri[2] - normal[2] * peri[1], normal[2] * peri[0] - normal[0] * peri[2], normal[0] * peri[1] - normal[1] * peri[0]];
  const min = k.r + r + (a * Math.PI) / n;
  for (let i = 0; i < n; i++) {
    const E = (2 * Math.PI * i) / n;
    const x = a * (Math.cos(E) - e);
    const y = b * Math.sin(E);
    const dx = focus[0] + x * peri[0] + y * side[0] - k.at[0];
    const dy = focus[1] + x * peri[1] + y * side[1] - k.at[1];
    const dz = focus[2] + x * peri[2] + y * side[2] - k.at[2];
    if (dx * dx + dy * dy + dz * dz < min * min) return false;
  }
  return true;
}

// (the most a path may reach from this system's star and keep off every other system's planets where they stand:
// their reach, which can be past the claim crowded() keeps off since the bodies are Astra's, 2026-12-15)
function roomOf(systems, sys) {
  let room = Infinity;
  for (const o of systems) {
    if (o === sys || !(o.reach > (o.claim ?? 0))) continue;
    room = Math.min(room, Math.hypot(o.at[0] - sys.at[0], o.at[1] - sys.at[1], o.at[2] - sys.at[2]) - o.reach);
  }
  return room;
}

function cometsOf(ctx) {
  const out = [];
  for (const sys of ctx.systems) {
    const seed = quickSeed(sys.seed, 'comet');
    const rng = quickRng(seed);
    if (!(rng() < shapeShare(ctx, 'comet', COMET.share))) continue;
    const size = range(rng, ...COMET.size);
    const q = range(rng, ...COMET.q) * sys.star.size;
    const Q = range(rng, ...COMET.Q) * (sys.claim ?? sys.reach);
    const tail = range(rng, ...COMET.tail);
    const peri = sphere(rng);
    // (a normal near the star's up, tilted by at most COMET.tilt, then square to peri)
    const lean = sphere(rng);
    const k = Math.sin(COMET.tilt) * rng();
    const n0 = [lean[0] * k, 1, lean[2] * k];
    const d = n0[0] * peri[0] + n0[1] * peri[1] + n0[2] * peri[2];
    const normal = unit([n0[0] - d * peri[0], n0[1] - d * peri[1], n0[2] - d * peri[2]]);
    const phase = rng();
    const name = cometName(sys.name);
    const e = (Q - q) / (Q + q);
    let path = { type: 'kepler', focus: [...sys.at], q, e, peri, normal, period: COMET_PERIOD, phase };
    if (!(pathSpeed(path) < COMET.fast)) continue;
    const span = Q + tail;
    if (!clearOfKeepOuts(sys.at, span + 9 * size, SPHERES)) continue;
    // (a band a hand-made world sweeps round its star by the path itself, its size and tail on, as a clearing is:
    // the sphere its whole path fits in would turn away a comet that never comes near the band, and renumber
    // every comet after it in the sector)
    if (RINGS.some((k) => !clearOfKeepOuts(sys.at, span + 9 * size, [k]) && !ringPathClear(path, k, 9 * size + tail))) continue;
    if (!inCube(sys.at, ctx.origin, span)) continue;
    if (crowded(ctx.systems, sys, span)) continue;
    if ((ctx.keeps ?? []).some((g) => Math.hypot(g.at[0] - sys.at[0], g.at[1] - sys.at[1], g.at[2] - sys.at[2]) < g.r + span + size)) continue;
    if ((ctx.clearings ?? []).some((g) => Math.hypot(g.at[0] - sys.at[0], g.at[1] - sys.at[1], g.at[2] - sys.at[2]) < g.r + span + size && !pathClear(path, g, size + tail))) continue;
    // (one kept as it always was, but where another system's planets stand nearer than its far point and tail, it
    // goes out no further than clears them: the same comet, by the same draws, kept by the same rules, on a shorter
    // path, so none is lost and none after it renumbered. Astra's planets, the bodies since 2026-12-15, can stand
    // past the claim crowded() keeps off)
    const far = Math.max(q * 1.05, Math.min(Q, roomOf(ctx.systems, sys) - tail - 1));
    if (far < Q) path = { ...path, e: (far - q) / (far + q) };
    out.push({ kind: 'comet', name, at: pathAt(path, 0), size, system: sys.id, star: [...sys.at], path, tail, extent: far, seed });
  }
  return out;
}

function rigsOf(ctx, made) {
  const out = [];
  for (const f of made.field ?? []) {
    const seed = quickSeed(f.seed, 'rig');
    const rng = quickRng(seed);
    if (!(rng() < shapeShare(ctx, 'rig', RIG.share))) continue;
    const size = range(rng, ...RIG.size);
    out.push({ kind: 'rig', name: `${f.name.replace(/ (Belt|Ice)$/, '')} ${THING_NAMES.rig}`, at: [...f.at], size, field: f.id, system: f.system, seed });
  }
  return out;
}

export function tailOf(row, t) {
  const at = rowAt(row, t);
  const v = [at[0] - row.star[0], at[1] - row.star[1], at[2] - row.star[2]];
  const r = Math.hypot(v[0], v[1], v[2]);
  return { dir: [v[0] / r, v[1] / r, v[2] / r], length: row.tail * Math.min(1, Math.max(0.15, (2 * row.path.q) / r)) };
}

export const FIELDS = { list: 'field', base: 20000, max: 9999, make: fieldsOf };
export const COMETS = { list: 'comet', base: 30000, max: 9999, make: cometsOf };
export const RIGS = { list: 'rig', base: 40000, max: 9999, make: rigsOf };
