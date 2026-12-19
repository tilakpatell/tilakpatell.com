// How far each ship's hit shape is from the ship as drawn: for every ship with a model file the site draws (the
// parts rows of lib/combat/shipParts.js, and the galaxy's model table, components/galaxy/models.js), rays from
// all round at the hit hull made under its budget and at the model as drawn (every triangle), as
// scripts/hull-fit.mjs casts them. It reports the share of rays on which the two disagree, the worst miss in metres
// at the ship's true length (data/hulls.js: where both hit, how far apart; where one hits and the other does not,
// how far the drawn point is from the hull's nearest hit along the next rays, taken as the ray's own span through
// the model), what a bolt costs against the hull, and each gun, engine, bridge and shield dome: whether it has a
// region of its own and whether that region is read off the model or placed by hand. Worst first.
//   node --import ./scripts/lib/src-imports.mjs scripts/ship-hit-shapes.mjs [--kinds tie,xwing] [--rays 2000] [--md]
import { readFile } from 'node:fs/promises';
import { HULLS } from '../src/data/hulls.js';
import { hullFromTriangles, segmentHit } from '../src/lib/combat/hulls.js';
import { partsOf } from '../src/lib/combat/shipParts.js';
import { BY_HAND } from '../src/lib/combat/shipPartsFrame.js';
import { parseArgs } from './lib/args.mjs';
import { readShip } from './lib/ship-model.mjs';

// the budget a ship with no parts row is hit with on the map (components/universe/hitHulls.js's HULL_TRIS.small)
export const SMALL_TRIS = 900;
export const FIT = 0.97;
const OWN = ['gun', 'engine', 'bridge', 'shield', 'turret'];

// rays from a sphere round the ship (1.5 lengths out) toward a point in its box, seeded
function* raysOf(box, rays, seed) {
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < rays; i++) {
    const u = rand() * 2 - 1, t = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const a = [r * Math.cos(t) * 1.5, u * 1.5, r * Math.sin(t) * 1.5];
    const aim = [0, 1, 2].map((k) => box[k] + (box[k + 3] - box[k]) * rand());
    yield [a, aim.map((v, k) => a[k] + (v - a[k]) * 3)];
  }
}

/**
 * The hit hull of `tris` triangles against the model as drawn (positions, indices in the hull's unit frame):
 * { disagree (share of rays), worst (lengths: the furthest two first hits sit apart, or a ray one meets and the
 * other does not, how far into the drawn model the missed hit lies along the ray), us (a bolt, this machine), tris }
 */
export function measure(positions, indices, { tris, rays = 2000, seed = 1 } = {}) {
  const drawn = hullFromTriangles(positions, indices, { maxTris: Infinity });
  const hull = hullFromTriangles(positions, indices, { maxTris: tris });
  const pose = { at0: [0, 0, 0], at1: [0, 0, 0], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1], scale: 1 };
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let bad = 0, worst = 0;
  for (const [a, b] of raysOf(drawn.rays.box, rays, seed)) {
    const d = segmentHit(drawn, pose, a, b), h = segmentHit(hull, pose, a, b);
    if (!d && !h) continue;
    let miss = 0;
    if (d && h) miss = dist(d.point, h.point);
    else {
      // one meets it and the other does not: how far the one hit lies from where the other ray passed, the hit's
      // own distance to the far side of the model along the ray (what a bolt went through without striking)
      const p = (d ?? h).point;
      const back = segmentHit(d ? drawn : hull, pose, b, a);
      miss = back ? dist(p, back.point) : 0;
    }
    if (miss > 0.05 || (!d !== !h)) bad++;
    worst = Math.max(worst, miss);
  }
  const t0 = performance.now();
  for (const [a, b] of raysOf(drawn.rays.box, rays, seed)) segmentHit(hull, pose, a, b);
  return { disagree: bad / rays, worst, us: ((performance.now() - t0) * 1000) / rays, tris: hull.rays.count };
}

/** Each gun, engine, bridge, shield and turret of a parts row: has it a region, read off the model or by hand. */
export function partsReport(row) {
  if (!row) return { own: 0, byHand: 0, list: [] };
  const list = row.parts.filter((p) => OWN.includes(p.kind)).map((p) => ({ id: p.id, kind: p.kind, byHand: String(p.from ?? '').includes(BY_HAND) }));
  return { own: list.length, byHand: list.filter((p) => p.byHand).length, list };
}

// the galaxy's model table: kind → { url, nose } for the rows that name a file (the nose's few written forms)
export async function galaxyModels(file = 'src/components/galaxy/models.js') {
  const text = await readFile(file, 'utf8');
  const out = {};
  const head = text.slice(0, text.indexOf('\n};', text.indexOf('export const MODELS')));
  for (const m of head.matchAll(/^\s{2}(\w+): \{ url: '([^']+\.glb)', nose: ([^,}]+)/gm)) {
    const nose = m[3].trim().replace(/Math\.PI/g, String(Math.PI));
    if (!/^[-\d.\s*/+()]+$/.test(nose)) continue;
    out[m[1]] = { url: m[2], nose: Function(`return (${nose})`)() };
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const only = args.kinds ? new Set(String(args.kinds).split(',')) : null;
  const rays = Number(args.rays ?? 2000);
  const ships = {};
  for (const [kind, m] of Object.entries(await galaxyModels())) ships[kind] = { file: m.url.replace(/^\//, ''), nose: m.nose, tris: SMALL_TRIS, from: 'the galaxy\'s model table' };
  for (const kind of Object.keys(HULLS)) {
    const row = partsOf(kind);
    if (row?.file) ships[kind] = { file: row.file, nose: row.nose ?? 0, tris: row.hull?.tris ?? SMALL_TRIS, from: 'its parts row' };
  }
  const rows = [];
  for (const [kind, s] of Object.entries(ships)) {
    if (only && !only.has(kind)) continue;
    try {
      const { positions, indices } = await readShip(`public/${s.file}`, { nose: s.nose });
      const m = measure(positions, indices, { tris: s.tris, rays });
      const metres = HULLS[kind]?.metres ?? null;
      rows.push({ kind, ...s, ...m, metres, worstM: metres ? m.worst * metres : null, parts: partsReport(partsOf(kind)) });
    } catch (e) {
      rows.push({ kind, ...s, error: e.message.split('\n')[0] });
    }
  }
  rows.sort((a, b) => (b.error ? -1 : 0) - (a.error ? -1 : 0) || (b.disagree ?? 0) - (a.disagree ?? 0));
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  if (args.md) {
    console.log('| ship | file | budget | disagree | worst miss | a bolt | own regions (by hand) | row |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const r of rows) {
      if (r.error) console.log(`| \`${r.kind}\` | \`${r.file}\` | — | not measured: ${r.error} | | | | ${r.from} |`);
      else console.log(`| \`${r.kind}\` | \`${r.file}\` | ${r.tris} | ${pct(r.disagree)}${r.disagree > 1 - FIT ? ' **over 3%**' : ''} | ${r.worstM == null ? `${r.worst.toFixed(3)} of its length (no row)` : `${r.worstM.toFixed(1)} m`} | ${r.us.toFixed(1)} µs | ${r.parts.own ? `${r.parts.own} (${r.parts.byHand})` : 'none: a parts row is owed'} | ${r.from} |`);
    }
  } else for (const r of rows) console.log(r.error ? `${r.kind} not measured: ${r.error}` : `${r.kind.padEnd(14)} ${pct(r.disagree).padStart(6)} worst ${r.worstM == null ? `${r.worst.toFixed(3)} L` : `${r.worstM.toFixed(1)} m`} ${r.us.toFixed(1)} µs ${r.parts.own}/${r.parts.byHand}`);
}
