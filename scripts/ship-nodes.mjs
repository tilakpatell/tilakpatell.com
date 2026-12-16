// A ship model's meshes, and the pieces they are made of, in the hull's own
// unit frame (nose +z, the ship 1 long, origin at its middle:
// lib/combat/hulls.js), for placing its parts (lib/combat/shipParts.js) on
// the model as drawn.
//   node scripts/ship-nodes.mjs <file.glb> [--nose <radians about y that bring the nose to +z>] [--pieces] [--min <a piece's least size, of the length>] [--match <regex on a mesh or material name>]
import { parseArgs } from './lib/args.mjs';
import { piecesOf, readShip } from './lib/ship-model.mjs';

const args = parseArgs(process.argv.slice(2));
const match = args.match ? new RegExp(args.match, 'i') : null;
const { length, mid, meshes, indices } = await readShip(args._[0], { nose: Number(args.nose ?? 0) });
const r = (v) => v.map((x) => +x.toFixed(3));
const boxOf = (p) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); }
  return { lo, hi };
};
const line = (b) => `centre ${r(b.lo.map((v, k) => (v + b.hi[k]) / 2))} size ${r(b.hi.map((v, k) => v - b.lo[k]))}`;
console.log(`length ${length.toFixed(3)} file units, middle ${r(mid)} (turned), ${indices.length / 3} triangles`);
for (const m of meshes) {
  if (match && !match.test(m.name) && !match.test(m.mat)) continue;
  console.log(`${m.name}/${m.mat} ${m.indices.length / 3}t ${line(boxOf(m.positions))}`);
}
if (args.pieces) {
  const min = Number(args.min ?? 0.02);
  const all = meshes.filter((m) => !match || match.test(m.name) || match.test(m.mat)).flatMap(piecesOf);
  const big = all.filter((p) => Math.max(...p.hi.map((v, k) => v - p.lo[k])) >= min).sort((a, b) => b.hi[2] - a.hi[2]);
  console.log(`${all.length} pieces, ${big.length} at least ${min} long`);
  for (const p of big) console.log(`  ${p.name}/${p.mat} ${p.tris}t ${line(p)} front ${+p.hi[2].toFixed(3)}`);
}
