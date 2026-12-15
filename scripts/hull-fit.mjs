// How closely a kind's hit hull keeps its drawn model (the space-combat
// design, §4.5): rays cast from all round at the hull made from the model's
// triangles under the kind's budget (lib/combat/shipParts.js's TRIS, by
// lib/combat/hulls.js's hullFromTriangles) and at the model as drawn (every
// triangle); the share on which the two agree (both miss, or both hit within
// a twentieth of the length) is the kind's fit. Under 97% is a fault.
//   node scripts/hull-fit.mjs <file.glb> [--nose <radians>] [--tris <budget>] [--rays 2000] [--seed 1]
//     --find: the least budget of LADDER that fits 97%, with the hull's cost a bolt (µs, this machine)
import { hullFromTriangles, segmentHit } from '../src/lib/combat/hulls.js';
import { parseArgs } from './lib/args.mjs';
import { readShip } from './lib/ship-model.mjs';

export function fitOf(positions, indices, { tris, rays = 2000, seed = 1 } = {}) {
  const drawn = hullFromTriangles(positions, indices, { maxTris: Infinity });
  const hull = hullFromTriangles(positions, indices, { maxTris: tris });
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const pose = { at0: [0, 0, 0], at1: [0, 0, 0], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1], scale: 1 };
  const box = drawn.rays.box;
  let agree = 0, hits = 0;
  for (let i = 0; i < rays; i++) {
    // from a point on a sphere round the ship toward a point in its box
    const u = rand() * 2 - 1, t = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const a = [r * Math.cos(t) * 1.5, u * 1.5, r * Math.sin(t) * 1.5];
    const aim = [0, 1, 2].map((k) => box[k] + (box[k + 3] - box[k]) * rand());
    const b = aim.map((v, k) => a[k] + (v - a[k]) * 3);
    const d = segmentHit(drawn, pose, a, b), h = segmentHit(hull, pose, a, b);
    if (d) hits++;
    if (!d && !h) agree++;
    else if (d && h && Math.hypot(...d.point.map((v, k) => v - h.point[k])) <= 0.05) agree++;
  }
  // what a bolt costs against it: the same rays again, timed
  const t0 = performance.now();
  s = seed >>> 0 || 1;
  for (let i = 0; i < rays; i++) {
    const u = rand() * 2 - 1, t = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const a = [r * Math.cos(t) * 1.5, u * 1.5, r * Math.sin(t) * 1.5];
    const aim = [0, 1, 2].map((k) => box[k] + (box[k + 3] - box[k]) * rand());
    segmentHit(hull, pose, a, aim.map((v, k) => a[k] + (v - a[k]) * 3));
  }
  return { fit: agree / rays, hits: hits / rays, tris: hull.rays.count, us: ((performance.now() - t0) * 1000) / rays };
}

export const LADDER = [600, 900, 1500, 2500, 4000, 6000, 9000, 12000, 16000, 24000];
export const FIT = 0.97;

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const { positions, indices } = await readShip(args._[0], { nose: Number(args.nose ?? 0) });
  const opts = { rays: Number(args.rays ?? 2000), seed: Number(args.seed ?? 1) };
  if (args.find) {
    for (const tris of LADDER) {
      const f = fitOf(positions, indices, { tris, ...opts });
      console.log(`budget ${tris}: fit ${(f.fit * 100).toFixed(1)}%, ${f.tris} kept, ${f.us.toFixed(1)} µs a bolt`);
      if (f.fit >= FIT) break;
    }
    process.exit(0);
  }
  const f = fitOf(positions, indices, { tris: Number(args.tris ?? 600), ...opts });
  console.log(`fit ${(f.fit * 100).toFixed(1)}% over ${args.rays ?? 2000} rays (${(f.hits * 100).toFixed(0)}% meet the drawn model), hull ${f.tris} triangles of ${indices.length / 3}, ${f.us.toFixed(1)} µs a bolt`);
}
