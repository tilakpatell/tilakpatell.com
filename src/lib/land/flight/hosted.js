// A generated planet on Astra's own ground. The route chosen on 2026-12-14
// is that Astra's renderer draws a generated planet and the site plays on it
// (docs/superpowers/specs/2026-12-14-astra-draws-the-site-plays-design.md):
// so the ground the ship hits, lands on and walks is not the site's own
// field but Astra's height, the very function Astra's picture is marched
// from and its own flight stands on (src/astra/terrain.js's
// terrainHeight). One world, with no second height to keep in step.
//
// A hosted spec flies Astra's real sphere: its radius is the world's own, in
// metres, thousands of kilometres where the site's ground sphere was 15 to
// 60, so the chart round a landing spot is all but flat. Astra draws its own
// cover (trees, grass, stones, water), so a hosted spec names none of the
// site's.
//
// Pure: runs in Node and in the flight's terrain worker.
//
//   HOSTED_KINDS → Astra's kinds that have a ground (rock, wet, dry, ice)
//   hostedOf(astra) → { k, seed, radiusKm, climate } | null (a giant, or no profile)
//   DRY → what counts as land to come down on: metres over the datum, and how far the search goes
//   dryLandNear(hosted, dir) → the nearest direction along a spiral whose ground is dry and not a peak | null
//   hostedSpecOf(spec) → the spec hosted (`hosted`, Astra's radius, charted round dry land, its places
//     round it, no clutter), or the spec itself
//   GENTLE → what a place stands on: its slope at most, how far it is looked for
//   gentleNear(hosted, chart, [x, z], r) → the nearest chart point along a spiral round [x, z] that is dry
//     and gentle across r metres | null
//   placedRound(spec, dir) → a hosted spec's places round dir: each one as far off and the same way as it
//     was from the site's spot (`off`, metres), on the gentle dry ground nearest that
//   heightOn(hosted, dir, footprint = 0) → metres over Astra's datum at a direction [x, y, z] (footprint: the
//     metres a sample stands for; relief finer than two of them is left out)
//   hostedField(spec) → { heightAt(x, z), biomeAt(x, z) → 0 } (cached by planet and spot)

// (first: Astra's switches are set before any of its modules is evaluated)
import '../../space/astraSwitches.js';
import { terrainHeight } from '../../../astra/terrain.js';
import { chartOf, frameAt, unit } from './sphere.js';

export const HOSTED_KINDS = [0, 1, 2, 6];

export function hostedOf(astra) {
  if (!astra || !HOSTED_KINDS.includes(astra.k)) return null;
  // (the climate Astra's own navigation hands its height: nav.js's `o.eq||o.temp||0`)
  return { k: astra.k, seed: astra.seed, radiusKm: astra.radiusKm, climate: astra.eq || astra.temp || 0 };
}

// A row's landing spot was chosen on the site's own field; on Astra's ground the same direction
// may be sea or a summit. Land to come down on is looked for along a spiral round it (as the hosted
// view's page does: scripts/astra-host/host.js), 12 km a turn's first step on a 6,000 km world.
export const DRY = { least: 30, most: 1200, step: 0.002, tries: 900 };
export function dryLandNear(hosted, dir, { least, most, step, tries } = DRY) {
  const { up, east, north } = frameAt(dir);
  for (let i = 0; i < tries; i++) {
    const r = Math.tan(step * Math.sqrt(i)), a = i * 2.4;
    const c = Math.cos(a) * r, d = Math.sin(a) * r;
    const at = unit([up[0] + east[0] * c + north[0] * d, up[1] + east[1] * c + north[1] * d, up[2] + east[2] * c + north[2] * d]);
    const h = heightOn(hosted, at);
    if (h >= least && h <= most) return at;
  }
  return null;
}

export function hostedSpecOf(spec) {
  if (spec.hosted || !spec.round) return spec;
  const hosted = hostedOf(spec.astra);
  if (!hosted) return spec;
  // (a world with no dry land within reach keeps its spot: the ship comes down over its sea)
  const at = dryLandNear(hosted, spec.round.at) ?? spec.round.at;
  // the places keep the layout they had round the site's spot, in metres: on Astra's sphere, a hundred
  // times the site's, the same angles would put them a thousand kilometres apart
  // (a place's old direction and chart point go: it is placed again round the new spot)
  const pois = (spec.pois ?? []).map(({ at: off, ...p }) => ({ ...p, off, dir: undefined }));
  // (Astra's sea is at its datum: the crash's floor and the landing's shore are there)
  const water = spec.water ? { ...spec.water, level: 0 } : null;
  return placedRound({ ...spec, hosted, water, round: { ...spec.round, at, radius: hosted.radiusKm * 1000 }, pois, clutter: [] }, at);
}

export const GENTLE = { slope: 0.12, step: 40, tries: 400 };
export function gentleNear(hosted, chart, [x0, z0], r, { slope, step, tries } = GENTLE) {
  const h = (x, z) => heightOn(hosted, chart.toDir(x, z));
  for (let i = 0; i < tries; i++) {
    const d = step * Math.sqrt(i), a = i * 2.4;
    const x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d;
    const c = h(x, z);
    if (c < DRY.least || c > DRY.most) continue;
    if (Math.max(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dz]) => Math.abs(h(x + dx, z + dz) - c))) <= slope * r) return [x, z];
  }
  return null;
}

export function placedRound(spec, dir) {
  const at = unit(dir);
  const chart = chartOf(at, spec.round.radius);
  const pois = spec.pois.map((p) => {
    const [x, z] = gentleNear(spec.hosted, chart, p.off, p.r) ?? p.off;
    return { ...p, dir: chart.toDir(x, z), at: [x, z].map((v) => Math.round(v * 100) / 100 + 0) };
  });
  return { ...spec, round: { ...spec.round, at }, pois };
}

export function heightOn({ k, seed, radiusKm, climate }, dir, footprint = 0) {
  // (Astra's height is in radii; no tide: the sea's level is its datum's. footprint: metres a sample stands
  // for, so a map's texel does not alias detail finer than itself; 0 is the ground a ship touches)
  return terrainHeight({ x: dir[0], y: dir[1], z: dir[2] }, k, seed, radiusKm, false, climate, 0, false, false, footprint) * radiusKm * 1000;
}

// A flight can land at arbitrarily many new spots. Keep a few charts
// warm for repeated queries without holding every previous landing.
const fields = new Map();
const MAX_FIELDS = 32;
export function hostedField(spec) {
  const key = `${spec.address ?? spec.id}@${spec.round.at.join(',')}`;
  let field = fields.get(key);
  if (!field) {
    const chart = chartOf(spec.round.at, spec.round.radius);
    const hosted = spec.hosted;
    field = { heightAt: (x, z) => heightOn(hosted, chart.toDir(x, z)), biomeAt: () => 0 };
    fields.set(key, field);
    if (fields.size > MAX_FIELDS) fields.delete(fields.keys().next().value);
  }
  return field;
}
