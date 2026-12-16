// Where a capital ship's own model has its guns: for each part whose material names a gun (turret,
// cannon, gun, laser), its triangles gathered into the separate pieces they form (pieces that share
// no vertex position within JOIN of each other), each piece's middle, its top and its size, in the
// file's own frame and units. No render: the file's geometry alone. A model that names no gun part
// prints as such, and its guns are placed from pictures instead (scripts/capital-refs.mjs).
// `--json` also gives the whole model's box, which carries a piece into the fight's frame
// (src/components/galaxy/capitalHardpoints.js is written from it).
//
//   node scripts/capital-hardpoints.mjs [--kinds venator,lucrehulk,…] [--join 0.004] [--json]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const KINDS = String(args.kinds ?? 'venator,moncal,lightcruiser,corvette,nebulon,gozanti,hammerhead,interdictor,acclamator,munificent,providence,lucrehulk').split(',');
const GUN = /turret|cannon|gun(?!ship)|laser|turbo/i;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const out = {};

for (const kind of KINDS) {
  const doc = await io.read(new URL(`../public/models/galaxy/${kind}.glb`, import.meta.url).pathname).catch(() => null);
  if (!doc) {
    out[kind] = { file: false, parts: [] };
    continue;
  }
  const parts = [];
  let span = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const name = prim.getMaterial()?.getName() ?? '';
      const P = [];
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        P.push([M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]);
        span = Math.max(span, Math.abs(P[i][2]));
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], P[i][k]);
          hi[k] = Math.max(hi[k], P[i][k]);
        }
      }
      if (!GUN.test(name) && !GUN.test(node.getName())) continue;
      parts.push({ name: name || node.getName(), P, idx: idx ? [...idx.getArray()] : P.map((_, i) => i) });
    }
  }
  const length = span * 2;
  const join = length * Number(args.join ?? 0.004);
  const found = [];
  for (const part of parts) {
    // vertices welded by place, then the triangles' connected pieces, then pieces that all but touch
    const key = (p) => p.map((v) => Math.round(v / (join / 4))).join();
    const id = new Map();
    const of = part.P.map((p) => {
      const k = key(p);
      if (!id.has(k)) id.set(k, id.size);
      return id.get(k);
    });
    const up = Array.from({ length: id.size }, (_, i) => i);
    const root = (a) => (up[a] === a ? a : (up[a] = root(up[a])));
    for (let i = 0; i + 2 < part.idx.length; i += 3) {
      const a = root(of[part.idx[i]]);
      up[root(of[part.idx[i + 1]])] = a;
      up[root(of[part.idx[i + 2]])] = a;
    }
    const boxes = new Map();
    part.P.forEach((p, i) => {
      const r = root(of[i]);
      const b = boxes.get(r) ?? { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], n: 0 };
      for (let a = 0; a < 3; a++) {
        b.min[a] = Math.min(b.min[a], p[a]);
        b.max[a] = Math.max(b.max[a], p[a]);
      }
      b.n++;
      boxes.set(r, b);
    });
    let list = [...boxes.values()];
    for (let merged = true; merged; ) {
      merged = false;
      outer: for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if ([0, 1, 2].every((k) => a.min[k] - join <= b.max[k] && b.min[k] - join <= a.max[k])) {
            list[i] = { min: a.min.map((v, k) => Math.min(v, b.min[k])), max: a.max.map((v, k) => Math.max(v, b.max[k])), n: a.n + b.n };
            list.splice(j, 1);
            merged = true;
            break outer;
          }
        }
      }
    }
    const r = (v) => Math.round(v * 100) / 100;
    for (const b of list.filter((x) => x.n >= 12)) found.push({ part: part.name, at: b.min.map((v, k) => r((v + b.max[k]) / 2)), top: r(b.max[1]), size: b.min.map((v, k) => r(b.max[k] - v)), vertices: b.n });
  }
  found.sort((a, b) => a.part.localeCompare(b.part) || a.at[2] - b.at[2] || a.at[0] - b.at[0]);
  out[kind] = { file: true, box: { min: lo, max: hi }, length: Math.round(length * 100) / 100, named: [...new Set(parts.map((p) => p.name))], parts: found };
}

if (args.json) console.log(JSON.stringify(out, null, 1));
else
  for (const [kind, r] of Object.entries(out)) {
    if (!r.file) console.log(`${kind}: no file`);
    else if (!r.named.length) console.log(`${kind}: names no gun part (length ${r.length} in its own units): its guns wait for the pictures`);
    else {
      console.log(`${kind}: length ${r.length}; gun parts ${r.named.join(', ')}; ${r.parts.length} pieces`);
      for (const p of r.parts) console.log(`  ${p.part} | at ${p.at.join(', ')} | top ${p.top} | size ${p.size.join(' × ')} | ${p.vertices} v`);
    }
  }
