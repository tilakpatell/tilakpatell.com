// Sourced plants for Astra's cover: botanically named models fetched ahead
// from Sketchfab (CC Attribution; every one credited in
// docs/assets/astra-plants.md), packed into what a visit loads, under
// public/astra/plants/<species>/. The site never calls Sketchfab at run time.
//
//   node scripts/astra-plants.mjs list
//   node scripts/astra-plants.mjs pack [species …] [--keep-raw]     (needs the Sketchfab token the environment injects)
//   node scripts/astra-plants.mjs credits [--site]                  (the credit table, as docs/assets/astra-plants.md holds it;
//                                                                    --site also writes the forms into src/data/modelCredits.json,
//                                                                    once a page draws them and shows their credit)
//
// A species is several grown forms (a model each), and a form is packed as:
//   <form>.<level>.glb   geometry alone, meshopt-compressed, y up, metres, root at the origin,
//                        its materials kept by name; levels are LEVELS (a share of the source's triangles)
//   maps/<material>.<size>.webp and maps/<material>_n.<size>.webp
//                        the species' maps, once for all its forms: colour with the cutout in alpha,
//                        and the normal; sizes are SIZES, less any over the source's own size
//                        (a map is never enlarged; index.json says which sizes a material has)
//   index.json           the forms (height, spread, triangles a level), the materials and which are cutouts
// The raw download (the author's glTF archive) goes to the owner's bucket,
// astra-plants/raw/<uid>.zip, and to lab/astra-plants/raw/ (git-ignored); never into the repo.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'public/astra/plants';
const page = (uid) => `https://sketchfab.com/3d-models/${uid}`;
const PLANT_CATALOG = { author: 'PlantCatalog', profile: 'https://sketchfab.com/PlantCatalog', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' };

// kind → the forms taken: a slug, the model's uid, the title its author gave it, and what it is in a stand
export const SPECIES = {
  'red-oak': {
    name: 'Northern red oak', latin: 'Quercus rubra', ...PLANT_CATALOG,
    forms: [
      { slug: 'forest-1', uid: '4a22e3c26c0f4834b09683754878b5d9', title: 'Realistic HD Northern red oak (76/138)', role: 'sapling in a closed stand, summer' },
      { slug: 'forest-2', uid: '579079bdb6dc427da80c9454ec431e12', title: 'Realistic HD Northern red oak (77/138)', role: 'young forest tree, summer' },
      { slug: 'forest-3', uid: 'd0be1f3497f44a10a34113fadc302a6d', title: 'Realistic HD Northern red oak (78/138)', role: 'forest tree, summer' },
      { slug: 'forest-4', uid: 'c3b668cf4b5a40c083ec33501de11a01', title: 'Realistic HD Northern red oak (79/138)', role: 'tall forest tree, summer' },
      { slug: 'forest-5', uid: '767ca7d88d504ed391f80e5110bd1439', title: 'Realistic HD Northern red oak (80/138)', role: 'mature forest tree, summer' },
      { slug: 'open-5', uid: '28957f61f8cb4a93997fc11e52146d98', title: 'Realistic HD Northern red oak (20/138)', role: 'mature open-grown tree, summer' },
      { slug: 'snag', uid: '50e11bc3b82d4662afe550ff7ac5bea8', title: 'Realistic HD Northern red oak (133/138)', role: 'standing dead trunk' },
      { slug: 'stump', uid: 'b71023d11f3844fe8b80bd2776dac052', title: 'Realistic HD Northern red oak (137/138)', role: 'stump and roots' },
    ],
  },
  'black-spruce': {
    name: 'Black spruce', latin: 'Picea mariana', ...PLANT_CATALOG,
    forms: [
      { slug: 'forest-1', uid: '61f8684460e84642828926daa0669e7f', title: 'Realistic HD Black spruce (17/38)', role: 'juvenile tree in a closed stand' },
      { slug: 'forest-2', uid: '97d859df746444629e0a404de2948981', title: 'Realistic HD Black spruce (18/38)', role: 'adult tree in a closed stand' },
      { slug: 'forest-3', uid: '3232c3022f2947b7999de0941ede5653', title: 'Realistic HD Black spruce (19/38)', role: 'mature tree in a closed stand' },
      { slug: 'forest-4', uid: '6d5a1c8af0c14b329e9ed22b8f3bcbb1', title: 'Realistic HD Black spruce (20/38)', role: 'old tree in a closed stand' },
      { slug: 'forest-5', uid: '427c20903d2244a08579a5c35d2fc96b', title: 'Realistic HD Black spruce (15/38)', role: 'old boreal tree' },
      { slug: 'open-5', uid: '8ebbff34d0be40498308eeca5b6ddb2f', title: 'Realistic HD Black spruce (5/38)', role: 'old open-grown tree' },
      { slug: 'snag', uid: '005a861735254a8fb416c7deb58a3198', title: 'Realistic HD Black spruce (34/38)', role: 'standing dead mature tree' },
      { slug: 'stump', uid: '8422cbfa49cd4e258ab93f072cd1b9d5', title: 'Realistic HD Black spruce (37/38)', role: 'broken trunk base' },
    ],
  },
  // a desert rosette (the Rick and Morty worlds lane's Gazorpazorp): a ground herb, drawn by a world's row (sourced.js's HERBS)
  'yucca-rostrata': {
    name: 'Beaked yucca', latin: 'Yucca rostrata', ...PLANT_CATALOG,
    forms: [
      { slug: 'rosette-flower-1', uid: '4007b8fe229d4cc3aeabbf73e564422d', title: 'Realistic HD Beaked yucca (1/30)', role: 'rosette on the ground with its flowering stalk' },
      { slug: 'rosette-flower-2', uid: 'cb44128002a145898036dc48c1feba3a', title: 'Realistic HD Beaked yucca (2/30)', role: 'rosette on the ground with its flowering stalk' },
      { slug: 'rosette', uid: '1a0da8faf2c54e65a1d8eb39151b914e', title: 'Realistic HD Beaked yucca (22/30)', role: 'young rosette, no flower' },
    ],
  },
  // the forest floor's fern (Astra's generated forests, sourced.js's BIOME_HERBS): planted by the hundred, so light
  'male-fern': {
    name: 'Male fern', latin: 'Dryopteris filix-mas', ...PLANT_CATALOG, levels: { near: 24000, mid: 6000, far: 1200 },
    forms: [
      { slug: 'clump-1', uid: '41ebb0b4e60d4df9894826dde7914ba5', title: 'Realistic HD Male fern (6/50)', role: 'clump on the forest floor' },
      { slug: 'clump-2', uid: 'f3c8cac4f45b48c88fdb20d1a80133ba', title: 'Realistic HD Male fern (8/50)', role: 'clump on the forest floor' },
      { slug: 'clump-3', uid: '5b2ca5a034be4a0cac63fa4e213e9589', title: 'Realistic HD Male fern (10/50)', role: 'clump on the forest floor' },
      { slug: 'clump-4', uid: '0a156f4459bf47eba0b8e3520ccf0732', title: 'Realistic HD Male fern (33/50)', role: 'clump on the forest floor' },
    ],
  },
};
// level → the share of the source's triangles kept, and the most a form may hold at it
// `split` is what a thinned level's triangles go to (leaves, twigs, wood), where the form has that many
export const LEVELS = {
  near: { share: 1, most: 260000, split: { leaf: 0.5, twig: 0.3, wood: 0.2 } },
  mid: { share: 0.18, most: 48000, split: { leaf: 0.64, twig: 0.16, wood: 0.2 } },
  far: { share: 0.03, most: 8000, split: { leaf: 0.74, twig: 0.06, wood: 0.2 } },
};
// the maps' sizes kept: Ultra and High read the first, Mid and Low the second
export const SIZES = [4096, 2048];

// materials whose geometry is separate pieces (leaf sprays, twigs, buds, cut branch ends), thinned by the piece
export const SPRAYS = /leaf|twig|bud|br-cut|needle|frond|flower|fruit/;
/**
 * Which separate pieces of a mesh are kept at a share: the indices (triples) → a piece's number for every
 * triangle and the kept pieces. A piece is triangles joined through shared vertices; every 1/share-th is kept,
 * spread evenly through the mesh's own order (golden-ratio steps), so a crown thins everywhere alike.
 */
export function pieces(indices, vertices, share) {
  const parent = new Int32Array(vertices).map((_, i) => i);
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let i = 0; i < indices.length; i += 3) { const a = find(indices[i]); parent[find(indices[i + 1])] = a; parent[find(indices[i + 2])] = a; }
  const number = new Map(), of = new Int32Array(indices.length / 3);
  for (let i = 0; i < indices.length; i += 3) { const r = find(indices[i]); if (!number.has(r)) number.set(r, number.size); of[i / 3] = number.get(r); }
  const keep = new Uint8Array(number.size);
  for (let k = 0; k < keep.length; k++) keep[k] = (k * 0.6180339887) % 1 < share ? 1 : 0;
  if (keep.length && !keep.includes(1)) keep[0] = 1;
  return { of, keep, count: number.size };
}
function thin(doc, prim, share, grow) {
  const idx = prim.getIndices().getArray(), position = prim.getAttribute('POSITION'), pos = position.getArray().slice();
  const { of, keep, count } = pieces(idx, position.getCount(), share);
  const out = [];
  for (let t = 0; t < of.length; t++) if (keep[of[t]]) out.push(idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]);
  if (grow) {
    // a kept spray stands for 1/share of them: wider by the root of that (area), at most GROW times, about its own middle
    const k = Math.min(GROW, 1 / Math.sqrt(Math.max(share, out.length / idx.length)));
    const sum = new Float64Array(3 * count), n = new Uint32Array(count), piece = new Int32Array(position.getCount()).fill(-1);
    for (let t = 0; t < of.length; t++) if (keep[of[t]]) for (let c = 0; c < 3; c++) { const v = idx[3 * t + c]; if (piece[v] < 0) { piece[v] = of[t]; n[of[t]]++; for (let a = 0; a < 3; a++) sum[3 * of[t] + a] += pos[3 * v + a]; } }
    for (let v = 0; v < piece.length; v++) if (piece[v] >= 0) for (let a = 0; a < 3; a++) { const mid = sum[3 * piece[v] + a] / n[piece[v]]; pos[3 * v + a] = mid + (pos[3 * v + a] - mid) * k; }
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(doc.getRoot().listBuffers()[0]));
  }
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)).setBuffer(doc.getRoot().listBuffers()[0]));
}

// the most a kept leaf spray is widened to stand for those dropped
export const GROW = 3.4;
/**
 * The share of each kind kept so a form of `have` { leaf, twig, wood } triangles holds `want`: each kind is
 * given its part of `want` by `parts`, what a kind cannot use (it has fewer) goes to the others in turn, and
 * no kind is kept at over 1.
 */
export function split(have, want, parts) {
  const give = { leaf: 0, twig: 0, wood: 0 };
  let left = want, open = Object.keys(give).filter((k) => have[k] > 0);
  for (let pass = 0; pass < 3 && left > 0.5 && open.length; pass++) {
    const total = open.reduce((n, k) => n + parts[k], 0), budget = left;
    for (const k of open) { const add = Math.min(have[k] - give[k], (budget * parts[k]) / total); give[k] += add; left -= add; }
    open = open.filter((k) => give[k] < have[k] - 0.5);
  }
  return Object.fromEntries(Object.keys(give).map((k) => [k, have[k] ? Math.min(1, give[k] / have[k]) : 1]));
}

/** The triangles a level keeps of a form with `source` triangles. */
// (a level keeps at least 600 triangles, or all a small form has: a stump's far level is still a stump)
// (a species may set its own most a level, `levels`: a herb planted by the hundred is lighter than a tree)
export const kept = (source, level, own = null) => Math.max(Math.min(source, 600), Math.min(own?.[level] ?? LEVELS[level].most, Math.round(source * LEVELS[level].share)));
/** The sizes a map of `native` pixels a side is written at: every size up to its own, or the smallest alone when it is under them all. */
export const sizesFor = (native) => { const fit = SIZES.filter((size) => size <= native); return fit.length ? fit : [SIZES[SIZES.length - 1]]; };
/** A material's file stem: its name without the author's species prefix, lower case, dashes. */
export const mapName = (material) => material.replace(/^[A-Z][a-z]+_[a-z]+_/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The site's own credit list's entries (src/data/modelCredits.json), one a form: what `npm run credits` and the credits page read. */
export function modelCredits(species = SPECIES) {
  const out = {};
  for (const [kind, s] of Object.entries(species)) for (const f of s.forms) out[`astra-plants-${kind}-${f.slug}`] = { title: f.title, author: s.author, authorUrl: s.profile, license: s.licence.replace('CC BY ', 'CC-BY-'), licenseUrl: s.licenceUrl, source: page(f.uid), where: 'universe', as: `${s.name}, ${f.role}, on generated planets`, file: `/${OUT.replace('public/', '')}/${kind}/${f.slug}.near.glb` };
  return out;
}
/** The credit table's rows: one a form, with its link, author and licence. */
export function credits(species = SPECIES) {
  const rows = [];
  for (const [kind, s] of Object.entries(species)) for (const f of s.forms) rows.push(`| ${s.name} (*${s.latin}*), ${f.role} | \`${OUT}/${kind}/${f.slug}.*.glb\` | [${f.title}](${page(f.uid)}) | [${s.author}](${s.profile}) | [${s.licence}](${s.licenceUrl}) |`);
  return ['| what | files | source | author | licence |', '| --- | --- | --- | --- | --- |', ...rows].join('\n');
}

const api = (path) => JSON.parse(execFileSync('curl', ['-sS', '-m', '60', '-H', 'Authorization: Token placeholder', `https://api.sketchfab.com/v3/${path}`], { encoding: 'utf8', maxBuffer: 1 << 24 }));

async function raw(uid) {
  const dir = join(ROOT, 'lab/astra-plants/raw', uid);
  if (!existsSync(join(dir, 'scene.gltf'))) {
    mkdirSync(dir, { recursive: true });
    const zip = join(dir, 'source.zip');
    const d = api(`models/${uid}/download`);
    if (!d.gltf?.url) throw new Error(`${uid}: no glTF archive offered (${JSON.stringify(d).slice(0, 120)})`);
    execFileSync('curl', ['-sS', '-m', '900', '-o', zip, d.gltf.url]);
    execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
    // the raw source to the owner's bucket, when its keys are here
    const { bucketEnv, put } = await import('./lib/bucket.mjs');
    const b = bucketEnv();
    if (b) await put(b.fetch, 'tilak-assets', `astra-plants/raw/${uid}.zip`, readFileSync(zip), { type: 'application/zip' }).then(() => console.log(`  raw → bucket astra-plants/raw/${uid}.zip`), (e) => console.warn(`  raw not put in the bucket: ${String(e.message ?? e).slice(0, 120)}`));
    else console.warn('  no bucket keys here: the raw source stays in lab/ alone');
    if (!process.argv.includes('--keep-raw')) rmSync(zip);
  }
  return dir;
}

async function pack(kind) {
  const s = SPECIES[kind];
  if (!s) throw new Error(`no species called ${kind} (one of ${Object.keys(SPECIES).join(', ')})`);
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS, EXTMeshoptCompression } = await import('@gltf-transform/extensions');
  const { dedup, flatten, join: joinPrims, prune, weld, getBounds, transformMesh } = await import('@gltf-transform/functions');
  const { MeshoptEncoder, MeshoptSimplifier } = await import('meshoptimizer');
  const sharp = (await import('sharp')).default;
  await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const out = join(ROOT, OUT, kind);
  mkdirSync(join(out, 'maps'), { recursive: true });
  const index = { species: s.name, latin: s.latin, author: s.author, licence: s.licence, sizes: SIZES, materials: {}, forms: {} };
  // FORMS=forest-1,snag packs those forms alone (a trial; the index then lists only them)
  const only = (process.env.FORMS ?? '').split(',').filter(Boolean);
  for (const form of s.forms.filter((f) => !only.length || only.includes(f.slug))) {
    const dir = await raw(form.uid);
    console.log(`${kind}/${form.slug}: ${form.title}`);
    const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
    // the species' maps, once: colour (alpha kept where the material is a cutout) and normal, never enlarged
    const src = await io.read(join(dir, 'scene.gltf'));
    for (const m of src.getRoot().listMaterials()) {
      const name = mapName(m.getName());
      if (index.materials[name]) continue;
      const cutout = m.getAlphaMode() !== 'OPAQUE';
      index.materials[name] = { cutout, roughness: +m.getRoughnessFactor().toFixed(3), normal: !!m.getNormalTexture() };
      // a material with no colour map (a cut face, say) is its colour factor, linear, and its normal map alone
      if (!m.getBaseColorTexture()) index.materials[name].colour = m.getBaseColorFactor().slice(0, 3).map((c) => +c.toFixed(4));
      for (const [tex, suffix] of [[m.getBaseColorTexture(), ''], [m.getNormalTexture(), '_n']]) {
        if (!tex) continue;
        const image = Buffer.from(tex.getImage());
        const meta = await sharp(image).metadata();
        const native = Math.max(meta.width, meta.height);
        index.materials[name].source = native;
        // a size over the source's own is not written: the level reads the next one down
        const sizes = sizesFor(native);
        index.materials[name].sizes = sizes;
        for (const size of sizes) {
          const side = Math.min(size, native);
          let img = sharp(image).resize(side, side, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' });
          if (!(cutout && suffix === '')) img = img.removeAlpha();
          const file = join(out, 'maps', `${name}${suffix}.${size}.webp`);
          await img.webp({ quality: suffix ? 94 : 88, alphaQuality: 100, effort: 5, smartSubsample: true }).toFile(file);
        }
      }
    }
    const row = { role: form.role, source: form.uid, triangles: {} };
    for (const level of Object.keys(LEVELS)) {
      const doc = await io.read(join(dir, 'scene.gltf'));
      // the author's scene is z up under two turns: bake them into the vertices, y up, metres
      await doc.transform(flatten(), dedup(), weld());
      for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (mesh) { transformMesh(mesh, node.getWorldMatrix()); node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); } }
      for (const n of doc.getRoot().listNodes()) if (!n.getMesh()) n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      // whole pieces are kept, so a thinned level aims a little under its most and never lands over it
      const source = tris(doc), most = kept(source, level, s.levels), want = most < source ? Math.floor(most * 0.97) : most;
      if (want < source) {
        // a crown is thousands of separate leaf sprays and twigs, which no edge collapse can thin: a share of
        // them is kept whole, each kept leaf spray grown so the crown keeps its cover (thinned); wood is
        // simplified by edge collapse, and by a coarser pass where that stalls
        // what a level's triangles go to: from afar a crown is its leaves, so they keep most of them
        const prims = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives()).map((prim) => {
          const name = mapName(prim.getMaterial()?.getName() ?? '');
          return { prim, kind: /leaf|needle|frond|flower|fruit/.test(name) ? 'leaf' : SPRAYS.test(name) ? 'twig' : 'wood', count: prim.getIndices().getCount() / 3 };
        });
        const have = { leaf: 0, twig: 0, wood: 0 };
        for (const p of prims) have[p.kind] += p.count;
        const share = split(have, want, LEVELS[level].split);
        for (const { prim, kind } of prims) {
          if (share[kind] >= 1) continue;
          if (kind !== 'wood') thin(doc, prim, share[kind], kind === 'leaf');
          else {
            const idx = prim.getIndices().getArray(), pos = prim.getAttribute('POSITION').getArray();
            const target = Math.max(36, Math.floor((idx.length * share.wood) / 3) * 3);
            let [out] = MeshoptSimplifier.simplify(new Uint32Array(idx), pos, 3, target, level === 'far' ? 0.08 : 0.02);
            if (out.length > 1.5 * target) [out] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx), pos, 3, null, target, 0.2);
            prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(out).setBuffer(doc.getRoot().listBuffers()[0]));
          }
        }
        await doc.transform(weld());
      }
      // geometry alone: the maps are the species', bound by the material's name
      for (const m of doc.getRoot().listMaterials()) { m.setName(mapName(m.getName())); m.setBaseColorTexture(null); m.setNormalTexture(null); }
      for (const t of doc.getRoot().listTextures()) t.dispose();
      // the maps are bound at run time, so the UVs stay though no texture names them; tangents are worked out in the shader
      for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) for (const semantic of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(semantic)) prim.setAttribute(semantic, null);
      await doc.transform(joinPrims(), prune({ keepAttributes: true }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
      const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
      if (level === 'near') Object.assign(row, { height: +max[1].toFixed(2), spread: +Math.max(max[0] - min[0], max[2] - min[2]).toFixed(2), foot: +min[1].toFixed(2) });
      row.triangles[level] = Math.round(tris(doc));
      const glb = await io.writeBinary(doc);
      writeFileSync(join(out, `${form.slug}.${level}.glb`), glb);
      console.log(`  ${level}: ${row.triangles[level]} of ${Math.round(source)} triangles, ${glb.byteLength} bytes`);
    }
    index.forms[form.slug] = row;
  }
  writeFileSync(join(out, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
  const bytes = readdirSync(join(out, 'maps')).reduce((n, f) => n + readFileSync(join(out, 'maps', f)).length, 0);
  console.log(`${kind}: maps ${bytes} bytes in ${readdirSync(join(out, 'maps')).length} files`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const kinds = rest.filter((a) => !a.startsWith('--'));
  if (cmd === 'list') for (const [k, s] of Object.entries(SPECIES)) console.log(`${k}: ${s.name} (${s.latin}), ${s.forms.length} forms, ${s.author}, ${s.licence}`);
  else if (cmd === 'credits') {
    console.log(credits());
    // --site: and the site's own list, its entries for these forms replaced. The site's list holds only what a
    // page draws and credits (src/data/modelCredits.test.js), so this is for the change that draws them.
    if (!process.argv.includes('--site')) return;
    const file = join(ROOT, 'src/data/modelCredits.json');
    const all = JSON.parse(readFileSync(file, 'utf8'));
    for (const k of Object.keys(all)) if (k.startsWith('astra-plants-')) delete all[k];
    writeFileSync(file, `${JSON.stringify({ ...all, ...modelCredits() }, null, 2)}\n`);
  }
  else if (cmd === 'pack') for (const k of kinds.length ? kinds : Object.keys(SPECIES)) await pack(k);
  else { console.error('usage: node scripts/astra-plants.mjs list | pack [species …] | credits'); process.exit(2); }
}

if (!process.env.VITEST) await main();
