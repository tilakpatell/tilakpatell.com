// The grounds' own trees, made with Meshy from words (scripts/meshy-hogwarts.mjs: scots-pine, old-oak), cut
// into a kit the grounds' scatter plants as it plants the nature kit's (lib/three/kitNodes' loadKit):
// public/kit/hogwarts-trees/, a file a tree holding its model as a node of its name and its far cut as
// `<name>.lod1`, each parted into its bark (`<name>_Bark`) and its leaves (`<name>_Leaves`, by the map's
// green under each triangle, so they take the kit's crown light), both on the one map, and the index the kit reads.
//
// Each raw model is stood on the ground (its foot's middle on the origin, its foot at y 0), scaled to its
// height in metres, its ground plate cut away (Meshy stands a tree on a disc of earth: every triangle wholly
// in its lowest sliver goes), given a wind weight that is nothing at the foot and all at the top (so the
// crown sways and the trunk stands), and simplified to the two cuts' budgets.
//
//   node scripts/hogwarts-trees.mjs            (writes public/kit/hogwarts-trees/, prints each cut)
//   TREES: name → { what, from, height, near, far, tex, crownFrom, plate (the ground plate's share of the raw height), tones }
//   standOn(positions, { height, plate }) → { positions, keep, radius, trunk } (pure: the stand and the plate cut)

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNED } from './kit/manifest.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'scripts', 'gen3d', 'cache', 'meshy');
export const TO = join(ROOT, 'public', 'kit', 'hogwarts-trees');
const CREDITS = join(ROOT, 'public', 'games', 'credits.json');

// (heights the kit's trees stand at their scale's middle: the scatter's rows scale them from there)
export const TREES = {
  ScotsPine: { what: 'a Scots pine, its trunk orange-red and flaking above and grey at its foot, its crown flat-topped on long branches', from: 'scots-pine.glb', file: 'scots-pine.glb', height: 12, near: 4000, far: 1100, tex: 1024, crownFrom: 0.5, plate: 0.006, tones: [[0.035, 0.07, 0.035], [0.05, 0.095, 0.05]] },
  OldOak: { what: 'a broad old oak, a short gnarled trunk under low twisting limbs and a crown wider than it is tall', from: 'old-oak.glb', file: 'old-oak.glb', height: 9, near: 5000, far: 1400, tex: 1024, crownFrom: 0.3, plate: 0.025, tones: [[0.06, 0.12, 0.03], [0.08, 0.155, 0.04]] },
};

// The raw model's positions (x, y, z flat) stood on the ground and scaled so it is `height` tall: its foot's
// middle (the middle of what is in its lowest twentieth, the plate aside) on the origin. `plate`: the share of
// its height, from the bottom, a triangle wholly in which is the ground plate. Returns the new positions, and
// `keep(a, b, c)`, whether the triangle on those three vertices stays; the crown's reach round the trunk and the
// trunk's radius at its foot, in metres. (pure)
export function standOn(positions, { height, plate = 0.006 }) {
  const n = positions.length / 3;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    y0 = Math.min(y0, positions[i * 3 + 1]);
    y1 = Math.max(y1, positions[i * 3 + 1]);
  }
  const raw = y1 - y0;
  const cut = y0 + raw * plate;
  // (the foot: the vertices over the plate and under a twentieth of the height)
  let fx = 0;
  let fz = 0;
  let fn = 0;
  let floor = Infinity;
  for (let i = 0; i < n; i++) {
    const y = positions[i * 3 + 1];
    if (y > cut && y < y0 + raw * 0.05) {
      fx += positions[i * 3];
      fz += positions[i * 3 + 2];
      fn++;
    }
    if (y > cut) floor = Math.min(floor, y);
  }
  fx = fn ? fx / fn : 0;
  fz = fn ? fz / fn : 0;
  const k = height / (y1 - floor);
  const out = new Float32Array(positions.length);
  let radius = 0;
  let trunk = 0;
  for (let i = 0; i < n; i++) {
    const x = (positions[i * 3] - fx) * k;
    const y = (positions[i * 3 + 1] - floor) * k;
    const z = (positions[i * 3 + 2] - fz) * k;
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
    const r = Math.hypot(x, z);
    if (positions[i * 3 + 1] > cut) radius = Math.max(radius, r);
    if (y >= 0 && y < height * 0.05 && positions[i * 3 + 1] > cut) trunk = Math.max(trunk, r);
  }
  const low = (v) => positions[v * 3 + 1] <= cut;
  return { positions: out, keep: (a, b, c) => !(low(a) && low(b) && low(c)), radius, trunk };
}

// (a leaf's texel: green over red, and over blue, and not black) (pure)
export const isLeaf = (r, g, b) => g > r * 1.05 && g >= b && r + g + b > 40;

// (the wind's weight: none up to a share of the height, all at the top, eased)
export const windWeight = (y, height, from) => {
  const t = Math.min(1, Math.max(0, (y / height - from * 0.6) / (1 - from * 0.6)));
  return t * t;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const { dedup, dequantize, meshopt, prune, simplify, textureCompress, weld } = await import('@gltf-transform/functions');
  const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await import('meshoptimizer');
  const { default: sharp } = await import('sharp');
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const tris = (prim) => (prim.getIndices() ? prim.getIndices().getCount() : prim.getAttribute('POSITION').getCount()) / 3;

  // a raw model read, stood, its plate cut, weighted for the wind, simplified to `budget` triangles
  const cutOf = async (t, name, budget) => {
    const doc = await io.read(join(RAW, t.from));
    await doc.transform(dequantize());
    const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
    const pos = prim.getAttribute('POSITION');
    const stood = standOn(pos.getArray(), { height: t.height, plate: t.plate });
    pos.setArray(stood.positions);
    const idx = prim.getIndices().getArray();
    const kept = [];
    for (let i = 0; i < idx.length; i += 3) if (stood.keep(idx[i], idx[i + 1], idx[i + 2])) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    prim.getIndices().setArray(new Uint32Array(kept));
    const w = new Float32Array(pos.getCount());
    for (let i = 0; i < w.length; i++) w[i] = windWeight(stood.positions[i * 3 + 1], t.height, t.crownFrom);
    prim.setAttribute('_WIND', doc.createAccessor().setType('SCALAR').setArray(w).setBuffer(doc.getRoot().listBuffers()[0]));
    await doc.transform(weld());
    for (const error of [0.01, 0.02, 0.05, 0.1, 0.25]) {
      if (tris(prim) <= budget * 1.05) break;
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, budget / tris(prim)), error, lockBorder: false }));
    }
    if (tris(prim) > budget * 1.05) {
      const [out] = MeshoptSimplifier.simplify(new Uint32Array(prim.getIndices().getArray()), prim.getAttribute('POSITION').getArray(), 3, budget * 3, 1, ['Permissive']);
      prim.getIndices().setArray(out);
    }
    const mat = prim.getMaterial();
    mat.setName(`${name}_Bark`);
    // (the kit is Lambert-lit: the metal-rough map would only be fetched)
    mat.setMetallicRoughnessTexture(null);
    return { doc, prim, stood };
  };

  // A cut's triangles parted into its leaves and its bark by the colour of the map under each (a leaf's texel
  // green), so the leaves take the kit's crown light (lit as a volume, the day through them) and the bark its own:
  // one material, the crown a dark blob turned from the sun. Returns [bark, leaves], the leaves on `leaves`.
  const pixelsOf = new Map();
  const part = async (doc, prim, leaves) => {
    const tex = prim.getMaterial().getBaseColorTexture();
    if (!pixelsOf.has(tex)) pixelsOf.set(tex, await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
    const { data, info } = pixelsOf.get(tex);
    const uv = prim.getAttribute('TEXCOORD_0').getArray();
    const idx = prim.getIndices().getArray();
    const bark = [];
    const leaf = [];
    for (let i = 0; i < idx.length; i += 3) {
      const u = (uv[idx[i] * 2] + uv[idx[i + 1] * 2] + uv[idx[i + 2] * 2]) / 3;
      const v = (uv[idx[i] * 2 + 1] + uv[idx[i + 1] * 2 + 1] + uv[idx[i + 2] * 2 + 1]) / 3;
      const px = Math.min(info.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * info.width)));
      const py = Math.min(info.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * info.height)));
      const o = (py * info.width + px) * 3;
      const [r, g, b] = [data[o], data[o + 1], data[o + 2]];
      (isLeaf(r, g, b) ? leaf : bark).push(idx[i], idx[i + 1], idx[i + 2]);
    }
    const buffer = doc.getRoot().listBuffers()[0];
    prim.getIndices().setArray(new Uint32Array(bark));
    const other = doc.createPrimitive().setMaterial(leaves);
    for (const sem of prim.listSemantics()) other.setAttribute(sem, prim.getAttribute(sem));
    other.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(leaf)).setBuffer(buffer));
    return [prim, other];
  };

  mkdirSync(TO, { recursive: true });
  const index = { pack: 'hogwarts-trees', licence: OWNED, source: 'Meshy text to 3D (meshy.ai), from the prompts in scripts/meshy-hogwarts.mjs', models: {}, materials: {} };
  for (const [name, t] of Object.entries(TREES)) {
    if (!existsSync(join(RAW, t.from))) {
      console.log(`${name}: no ${t.from} (node scripts/meshy-hogwarts.mjs fetch)`);
      continue;
    }
    const near = await cutOf(t, name, t.near);
    const far = await cutOf(t, name, t.far);
    // the far cut's triangles into the near's file, on the near's material
    const doc = near.doc;
    const buffer = doc.getRoot().listBuffers()[0];
    const copy = doc.createPrimitive().setMaterial(near.prim.getMaterial());
    for (const sem of far.prim.listSemantics()) {
      const a = far.prim.getAttribute(sem);
      copy.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buffer));
    }
    copy.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(far.prim.getIndices().getArray())).setBuffer(buffer));
    const scene = doc.getRoot().listScenes()[0];
    for (const n of doc.getRoot().listNodes()) n.dispose();
    for (const m of doc.getRoot().listMeshes()) if (!m.listPrimitives().includes(near.prim)) m.dispose();
    const nearMesh = doc.getRoot().listMeshes().find((m) => m.listPrimitives().includes(near.prim)).setName(name);
    const leaves = doc.createMaterial(`${name}_Leaves`).setBaseColorTexture(near.prim.getMaterial().getBaseColorTexture()).setNormalTexture(near.prim.getMaterial().getNormalTexture()).setRoughnessFactor(1).setMetallicFactor(0);
    const [, nearLeaves] = await part(doc, near.prim, leaves);
    nearMesh.addPrimitive(nearLeaves);
    const farMesh = doc.createMesh(`${name}.lod1`);
    for (const p of await part(doc, copy, leaves)) farMesh.addPrimitive(p);
    scene.addChild(doc.createNode(name).setMesh(nearMesh));
    scene.addChild(doc.createNode(`${name}.lod1`).setMesh(farMesh));
    const half = Math.round(t.tex / 2);
    await doc.transform(
      dedup(),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [t.tex, t.tex], quality: 82, slots: /baseColor/ }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [half, half], quality: 72, slots: /normal/ }),
      meshopt({ encoder: MeshoptEncoder, level: 'high' }),
    );
    await io.write(join(TO, t.file), doc);
    index.models[name] = {
      family: name.toLowerCase(),
      file: t.file,
      parts: [`${name}_Bark`, `${name}_Leaves`],
      tris: Math.round(tris(near.prim) + tris(nearLeaves)),
      tris1: Math.round(farMesh.listPrimitives().reduce((n, p) => n + tris(p), 0)),
      radius: Math.round(near.stood.radius * 1000) / 1000,
      height: t.height,
      trunk: Math.round(near.stood.trunk * 1000) / 1000,
      kind: 'tree',
      tones: t.tones,
    };
    index.materials[`${name}_Bark`] = { alpha: 'opaque', leaf: false, wind: 'tree', maps: { colour: `${t.tex}x${t.tex}`, normal: `${half}x${half}` } };
    index.materials[`${name}_Leaves`] = { alpha: 'mask', leaf: true, wind: 'tree', maps: { colour: `${t.tex}x${t.tex}`, normal: `${half}x${half}` } };
    console.log(`${name}: ${index.models[name].tris} / ${index.models[name].tris1} triangles, crown ${index.models[name].radius} m, ${Math.round(statSync(join(TO, t.file)).size / 1024)} KB`);
  }
  writeFileSync(join(TO, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
  // (credited as the hero models made with Meshy are, scripts/hogwarts-models.mjs)
  const credits = JSON.parse(readFileSync(CREDITS, 'utf8'));
  for (const [name, t] of Object.entries(TREES)) {
    if (!index.models[name]) continue;
    credits[`hogwarts/${t.file.replace(/\.glb$/, '')}`] = { source: 'https://www.meshy.ai', name: `${t.what}, generated for this site with Meshy AI from a written description`, authors: ['Tilak Patel, with Meshy AI'], license: OWNED };
  }
  writeFileSync(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
}
