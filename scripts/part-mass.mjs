// Each breakable part's share of its ship's mass, from the model itself. A ship is a shell and what it holds:
// half its mass is plating, shared by surface, and half its contents (reactor, crew, machinery, stores), shared
// by the room inside (CONTENTS). Every triangle of the model (lib/combat/shipParts.js's `file`, turned by its
// `nose`, in the hull's unit frame) goes by its middle to the part that holds it (the smallest box, as partAt
// reads a hit), the body where none does: a part's plating is its triangles' area over the whole model's. Its
// room is its box, but a wing, panel or foil is plating and holds none (FLAT: a box round a bent panel is mostly
// empty space); the body's is its box less the room of the parts that have some. A TIE's wings weigh their
// plating, its ball what it holds. The shares and the body's add to one. Writes src/lib/combat/shipPartsMass.js.
//   node --import ./scripts/lib/src-imports.mjs scripts/part-mass.mjs [--kinds tie,xwing] [--print]
import { writeFile } from 'node:fs/promises';
import { BREAKS, SHIP_PARTS } from '../src/lib/combat/shipParts.js';
import { parseArgs } from './lib/args.mjs';
import { readShip } from './lib/ship-model.mjs';

const inBox = (b, p) => p[0] >= b[0] && p[0] <= b[3] && p[1] >= b[1] && p[1] <= b[4] && p[2] >= b[2] && p[2] <= b[5];
const volume = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
// the share of a ship's mass that is its contents rather than its plating
export const CONTENTS = 0.5;
export const FLAT = Object.freeze(['wing', 'panel', 'foil']);

export function sharesOf(row, positions, indices) {
  const parts = row.parts.filter((p) => p.kind !== 'body').sort((a, b) => volume(a.box) - volume(b.box));
  const area = new Map();
  let whole = 0;
  const v = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  for (let t = 0; t < indices.length; t += 3) {
    const a = v(indices[t]), b = v(indices[t + 1]), c = v(indices[t + 2]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const s = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    const m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    const owner = parts.find((p) => inBox(p.box, m));
    const id = owner && BREAKS.includes(owner.kind) ? owner.id : 'body';
    area.set(id, (area.get(id) ?? 0) + s);
    whole += s;
  }
  const breakable = row.parts.filter((p) => BREAKS.includes(p.kind));
  const bodyBox = row.parts.find((p) => p.kind === 'body').box;
  const room = new Map(breakable.map((p) => [p.id, FLAT.includes(p.kind) ? 0 : volume(p.box)]));
  room.set('body', Math.max(0, volume(bodyBox) - [...room.values()].reduce((s, x) => s + x, 0)));
  const rooms = [...room.values()].reduce((s, x) => s + x, 0);
  const out = {};
  for (const p of breakable) out[p.id] = Math.round((((1 - CONTENTS) * (area.get(p.id) ?? 0)) / whole + (CONTENTS * room.get(p.id)) / rooms) * 1e4) / 1e4;
  out.body = Math.round((1 - Object.values(out).reduce((s, x) => s + x, 0)) * 1e4) / 1e4;
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const only = args.kinds ? new Set(String(args.kinds).split(',')) : null;
  const rows = {};
  for (const [kind, row] of Object.entries(SHIP_PARTS)) {
    if (only && !only.has(kind)) continue;
    if (!row.file) continue;
    try {
      const { positions, indices } = await readShip(`public/${row.file}`, { nose: row.nose ?? 0 });
      rows[kind] = sharesOf(row, positions, indices);
    } catch (e) {
      console.error(`${kind}: ${e.message}`);
    }
  }
  if (args.print) {
    for (const [k, r] of Object.entries(rows)) console.log(k, JSON.stringify(r));
    process.exit(0);
  }
  const body = `// Each breakable part's share of its ship's mass, from the surface of its model (a ship is mostly a shell):
// written by scripts/part-mass.mjs from the models' own files. Do not edit by hand.
//   PART_MASS[kind] → { [part id]: share, body: share }, the shares adding to one

export const PART_MASS = Object.freeze({
${Object.entries(rows).map(([k, r]) => `  ${k}: Object.freeze(${JSON.stringify(r).replace(/"([a-z][\w-]*)":/g, (_, id) => (/^[a-z]\w*$/.test(id) ? `${id}: ` : `'${id}': `)).replace(/,/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }')}),`).join('\n')}
});
`;
  await writeFile('src/lib/combat/shipPartsMass.js', body);
  console.log(`wrote ${Object.keys(rows).length} kinds`);
}
