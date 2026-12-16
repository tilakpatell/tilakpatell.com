// Where the site's gun kit (public/models/gen3d/gun-kit-*.glb) stands on each capital ship whose own model
// names no gun: for each spot of the kind's plan, a ray straight down onto the model's own hull finds the
// plating, so a gun sits on the ship and never in the air. Read from the files alone, no render, and
// carried into the fight's frame (bow −z, one long, its box's middle at the origin, as
// src/components/galaxy/capitalFoes.js's loadFoe fits a model). Writes
// src/components/galaxy/capitalKitMounts.js.
//
//   node scripts/capital-kit-mounts.mjs [--kinds moncal,…] [--print]
//
// The plan (how many of each gun, how big): the gun brief on issue #2900, as `PLAN` below. Heavy guns stand
// in pairs on the flanks of the middle of the hull, point defence spread from bow to stern on alternate
// sides, ion guns on the spine aft. A spot whose ray meets nothing is tried halfway in, then on the spine.
import { writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];

// kind: [metres, heavy, heavy width m, pd, pd width m, ion, ion width m, heavy file, nose] (nose: models.js's MODELS)
const PLAN = {
  moncal: [1200, 6, 20, 8, 5, 2, 14, 'heavy-twin', 0],
  providence: [1088, 6, 18, 8, 5, 2, 13, 'heavy-twin-sep', 0],
  munificent: [825, 4, 15, 6, 4, 2, 11, 'heavy-twin-sep', 0],
  acclamator: [752, 4, 14, 6, 4, 0, 0, 'heavy-twin', 0],
  interdictor: [600, 4, 11, 6, 3.5, 0, 0, 'heavy-twin', 0],
  lightcruiser: [325, 2, 7, 4, 3, 0, 0, 'heavy-twin', -Math.PI / 2],
  hammerhead: [315, 2, 7, 4, 3, 0, 0, 'heavy-twin', Math.PI / 2],
  nebulon: [300, 2, 6, 4, 3, 0, 0, 'heavy-twin', 0],
  corvette: [150, 1, 4, 2, 2.5, 0, 0, 'heavy-twin', 0],
  gozanti: [63.8, 0, 0, 2, 2, 0, 0, 'heavy-twin', 0],
};
const KINDS = String(args.kinds ?? Object.keys(PLAN).join(',')).split(',');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const r4 = (v) => Math.round(v * 1e4) / 1e4;

async function trianglesOf(kind, nose) {
  const doc = await io.read(new URL(`../public/models/galaxy/${kind}.glb`, import.meta.url).pathname);
  // the file's bow to +z by the table's nose, then about to −z: a turn of nose + π about y
  const a = nose + Math.PI, c = Math.cos(a), s = Math.sin(a);
  const V = [], T = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const base = V.length;
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, []);
        const wx = M[0] * x + M[4] * y + M[8] * z + M[12], wy = M[1] * x + M[5] * y + M[9] * z + M[13], wz = M[2] * x + M[6] * y + M[10] * z + M[14];
        V.push([c * wx + s * wz, wy, -s * wx + c * wz]);
      }
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      for (let i = 0; i + 2 < n; i += 3) T.push([base + (idx ? idx.getScalar(i) : i), base + (idx ? idx.getScalar(i + 1) : i + 1), base + (idx ? idx.getScalar(i + 2) : i + 2)]);
    }
  }
  // into the fight's frame: centred on the box's middle, one long
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of V) for (let k = 0; k < 3; k++) lo[k] = Math.min(lo[k], p[k]), hi[k] = Math.max(hi[k], p[k]);
  const mid = lo.map((v, k) => (v + hi[k]) / 2), L = Math.max(1e-9, hi[2] - lo[2]);
  return { V: V.map((p) => p.map((v, k) => (v - mid[k]) / L)), T };
}

// the highest plating straight under (x, z), or null
function topAt({ V, T }, x, z) {
  let best = null;
  for (const [i, j, k] of T) {
    const a = V[i], b = V[j], c = V[k];
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-14) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    const w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    const y = u * a[1] + v * b[1] + w * c[1];
    if (best === null || y > best) best = y;
  }
  return best;
}

// the hull's half-width at z (its vertices within a slab of the length)
function halfWidth({ V }, z, slab = 0.02) {
  let w = 0;
  for (const p of V) if (Math.abs(p[2] - z) < slab) w = Math.max(w, Math.abs(p[0]));
  return w;
}

function stand(mesh, x, z) {
  for (const k of [1, 0.5, 0]) {
    const y = topAt(mesh, x * k, z);
    if (y !== null) return [r4(x * k), r4(y), r4(z)];
  }
  return null;
}

const spread = (n, a, b) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));

const out = {};
for (const kind of KINDS) {
  const [metres, heavy, hw, pd, pw, ion, iw, file, nose] = PLAN[kind];
  const mesh = await trianglesOf(kind, nose);
  const mounts = [];
  const add = (at, gun, width) => at && mounts.push({ at, gun, size: r4(width / metres) });
  // heavy guns in pairs on the flanks of the hull's middle (a lone one on the spine)
  const pairs = Math.ceil(heavy / 2);
  spread(pairs, -0.2, 0.25).forEach((z, i) => {
    const w = halfWidth(mesh, z);
    if (heavy === 1) return add(stand(mesh, 0, z), file, hw);
    add(stand(mesh, -0.5 * w, z), file, hw);
    if (i * 2 + 1 < heavy) add(stand(mesh, 0.5 * w, z), file, hw);
  });
  // point defence from bow to stern, on alternate sides
  spread(pd, -0.38, 0.38).forEach((z, i) => add(stand(mesh, (i % 2 ? 1 : -1) * 0.75 * halfWidth(mesh, z), z), 'point-defence', pw));
  // ion guns on the spine aft
  spread(ion, 0.15, 0.3).forEach((z) => add(stand(mesh, 0, z), 'ion-cannon', iw));
  out[kind] = mounts;
  if (args.print) console.log(kind, mounts.length, 'mounts');
}

const body = `// Where the site's gun kit stands on each capital ship whose own model names no gun, in the fight's frame
// (bow −z, one long, the box's middle at the origin): written by scripts/capital-kit-mounts.mjs from the
// models' own files. Do not edit by hand.
//
//   KIT_MOUNTS: { [kind]: [{ at: [x, y, z], gun: 'heavy-twin' | 'heavy-twin-sep' | 'point-defence' | 'ion-cannon', size }] }
//     size: the gun's width as a share of the ship's length

export const KIT_MOUNTS = Object.freeze({
${Object.entries(out).map(([k, m]) => `  ${k}: [\n${m.map((g) => `    { at: [${g.at.join(', ')}], gun: '${g.gun}', size: ${g.size} },`).join('\n')}\n  ],`).join('\n')}
});
`;
await writeFile(new URL('../src/components/galaxy/capitalKitMounts.js', import.meta.url), body);
console.log('wrote src/components/galaxy/capitalKitMounts.js:', Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '));
