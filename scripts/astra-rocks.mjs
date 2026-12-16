// Scanned stones for Astra's ground: photogrammetry scans fetched ahead from Sketchfab (CC Attribution; every one
// credited in docs/assets/astra-rocks.md), packed into what a visit loads, under public/astra/rocks/<set>/. They
// take the place of src/astra/rocks.js's code-built fragments, behind its `plants` switch. The site never calls
// Sketchfab at run time.
//
//   node scripts/astra-rocks.mjs list
//   node scripts/astra-rocks.mjs pack [set …] [--keep-raw]      (needs the Sketchfab token the environment injects)
//   node scripts/astra-rocks.mjs credits [--site]                (the credit table; --site also writes src/data/modelCredits.json)
//
// A set is a few stones of one rock (a scan each), and a stone is packed as:
//   <stone>.<level>.glb   geometry alone, meshopt-compressed, y up, its foot at y 0, centred, its widest
//                         half-width 1 (a placement scales it to metres); levels are LEVELS
//   maps/<stone>.<size>.webp, <stone>_n.<size>.webp, <stone>_r.<size>.webp
//                         its colour, normal and roughness (the scan's green channel), at SIZES less any over
//                         the scan's own
//   index.json            the stones: their height (to that half-width), triangles a level, map sizes and the
//                         colour's mean (linear), which a placement divides out to wear the world's own stone
// The raw download goes to the owner's bucket, astra-rocks/raw/<uid>.zip, and to lab/astra-rocks/raw/ (git-ignored).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'public/astra/rocks';
const page = (uid) => `https://sketchfab.com/3d-models/${uid}`;
const HDSCAN = { author: '3DHDscan', profile: 'https://sketchfab.com/3dhdscan', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/' };

// set → the stones taken: a slug, the scan's uid and the title its author gave it
export const SETS = {
  granite: {
    name: 'Grey granite', rock: 'granite, weathered boulders and blocks', ...HDSCAN,
    stones: [
      { slug: 'big-grey', uid: '70b586d54a1e46ab9398f25369a39df3', title: 'Gray Big Rock' },
      { slug: 'grey-block', uid: '5fc842920aca4d3e86627674ef14e702', title: 'Granite stone grey 02' },
      { slug: 'pink-granite', uid: 'd5d3a5a60ddf459783614b9b73c2895a', title: 'Granite stone pink 01' },
      { slug: 'weathered', uid: '506f25b6a2724f8ba67ab26cff66bdf3', title: 'Weathered stone' },
    ],
  },
  basalt: {
    name: 'Black stone', rock: 'dark fine-grained stone, angular blocks', ...HDSCAN,
    stones: [
      { slug: 'black-1', uid: '738c91671bf2440e9b4e15477874cbc1', title: 'Stone black 1' },
      { slug: 'black-2', uid: '357eec738391460dac2567eb27461b26', title: 'Stone black 2' },
      { slug: 'black-3', uid: '8a08e2306d4341998760a80bde04a099', title: 'Stone black 3' },
    ],
  },
  sandstone: {
    name: 'Yellow sandstone', rock: 'yellow and brown sandstone, layered and rounded', ...HDSCAN,
    stones: [
      { slug: 'yellow-granite', uid: 'feba4a4b232e4e848df6a5a775eb26cb', title: 'Granite stone yello 01' },
      { slug: 'yellow-2', uid: 'b50074c7ae6f4b30931c5d3f45f34f4a', title: 'Yello rock 2' },
      { slug: 'yellow-3', uid: 'ef0e5c67c9934c34988036161bac620b', title: 'Yello rock 3' },
      { slug: 'brown-granite', uid: '585b09b796e745be960f80fdb6bcd4a0', title: 'Granite stone brown 02' },
    ],
  },
  // Gazorpazorp's own (the Rick and Morty worlds lane's): weathered orange desert boulders. A stone's `skirt` is its
  // own ground-ring trim where the set's is not enough.
  'gazorp-red': {
    name: 'Orange desert boulders', rock: 'weathered desert sandstone and granite', author: 'several', profile: null, licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    stones: [
      { slug: 'rawscan-14', uid: '3b8de09bc6344f46a493d86e4e4d9678', title: 'Rock Stone 14 .::RAWscan::.', author: 'spogna', profile: 'https://sketchfab.com/spogna' },
      { slug: 'red-rock', uid: '66b9ecc1a1a14a2e8e7234e9363b7360', title: 'Red Rock Photo-scan Gameready', author: 'klessgyzen', profile: 'https://sketchfab.com/klessgyzen' },
      { slug: 'red-big', uid: '82ed6e8d09b140b9816c39dc17946932', title: 'Red Big Stone', author: '3DHDscan', profile: 'https://sketchfab.com/3dhdscan', skirt: { band: 0.22, up: 0.05 } },
    ],
  },
};
// level → the most triangles a stone keeps: near for boulders by the eye, mid for stones, far for pebbles
export const LEVELS = { near: 16000, mid: 3000, far: 480 };
// the maps' sizes kept: High and Ultra read the first, Low and Mid the second
export const SIZES = [2048, 1024];

export const sizesFor = (native) => { const fit = SIZES.filter((size) => size <= native); return fit.length ? fit : [SIZES[SIZES.length - 1]]; };
/** The site's own credit list's entries, one a stone. */
export function modelCredits(sets = SETS) {
  const out = {};
  for (const [kind, s] of Object.entries(sets)) for (const st of s.stones) out[`astra-rocks-${kind}-${st.slug}`] = { title: st.title, author: st.author ?? s.author, authorUrl: st.profile ?? s.profile, license: s.licence.replace('CC BY ', 'CC-BY-'), licenseUrl: s.licenceUrl, source: page(st.uid), where: 'universe', as: `${s.name} stone on generated planets`, file: `/${OUT.replace('public/', '')}/${kind}/${st.slug}.near.glb` };
  return out;
}
/** The credit table's rows: one a stone, with its link, author and licence. */
export function credits(sets = SETS) {
  const rows = [];
  for (const [kind, s] of Object.entries(sets)) for (const st of s.stones) rows.push(`| ${s.name}, ${s.rock} | \`${OUT}/${kind}/${st.slug}.*.glb\` | [${st.title}](${page(st.uid)}) | [${st.author ?? s.author}](${st.profile ?? s.profile}) | [${s.licence}](${s.licenceUrl}) |`);
  return ['| what | files | source | author | licence |', '| --- | --- | --- | --- | --- |', ...rows].join('\n');
}

const api = (path) => JSON.parse(execFileSync('curl', ['-sS', '-m', '60', '-H', 'Authorization: Token placeholder', `https://api.sketchfab.com/v3/${path}`], { encoding: 'utf8', maxBuffer: 1 << 24 }));

async function raw(uid) {
  const dir = join(ROOT, 'lab/astra-rocks/raw', uid);
  if (!existsSync(join(dir, 'scene.gltf'))) {
    mkdirSync(dir, { recursive: true });
    const zip = join(dir, 's.zip');
    if (!existsSync(zip)) {
      const d = api(`models/${uid}/download`);
      if (!d.gltf?.url) throw new Error(`${uid}: no glTF archive offered (${JSON.stringify(d).slice(0, 120)})`);
      execFileSync('curl', ['-sS', '-m', '900', '-o', zip, d.gltf.url]);
    }
    execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
  }
  const zip = join(dir, 's.zip');
  if (existsSync(zip)) {
    // the raw source to the owner's bucket, when its keys are here
    const { bucketEnv, put } = await import('./lib/bucket.mjs');
    const b = bucketEnv();
    if (b) await put(b.fetch, 'tilak-assets', `astra-rocks/raw/${uid}.zip`, readFileSync(zip), { type: 'application/zip' }).then(() => console.log(`  raw → bucket astra-rocks/raw/${uid}.zip`), (e) => console.warn(`  raw not put in the bucket: ${String(e.message ?? e).slice(0, 120)}`));
    else console.warn('  no bucket keys here: the raw source stays in lab/ alone');
    if (!process.argv.includes('--keep-raw')) rmSync(zip);
  }
  return dir;
}

/** The share of a stone's height whose upward-facing triangles are its scan's ground, and how upward they face. */
export const SKIRT = { band: 0.1, up: 0.5 };
/** Whether a triangle (its three corners' y, its normal's y over its length) is ground brought with the scan. */
export const isSkirt = (ys, up, foot, height, skirt = SKIRT) => Math.max(...ys) < foot + skirt.band * height && up > skirt.up;
function skirtless(doc, skirt = SKIRT) {
  const prims = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives());
  let foot = Infinity, top = -Infinity;
  for (const prim of prims) { const p = prim.getAttribute('POSITION').getArray(); for (let i = 1; i < p.length; i += 3) { foot = Math.min(foot, p[i]); top = Math.max(top, p[i]); } }
  for (const prim of prims) {
    const p = prim.getAttribute('POSITION').getArray(), idx = prim.getIndices().getArray(), kept = [];
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (!isSkirt([a[1], b[1], c[1]], n[1] / (Math.hypot(...n) || 1), foot, top - foot, skirt)) kept.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(kept)).setBuffer(doc.getRoot().listBuffers()[0]));
  }
}

async function pack(kind) {
  const s = SETS[kind];
  if (!s) throw new Error(`no set called ${kind} (one of ${Object.keys(SETS).join(', ')})`);
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS, EXTMeshoptCompression } = await import('@gltf-transform/extensions');
  const { compactPrimitive, dedup, flatten, join: joinPrims, prune, weld, getBounds, transformMesh } = await import('@gltf-transform/functions');
  const { MeshoptEncoder, MeshoptSimplifier } = await import('meshoptimizer');
  const sharp = (await import('sharp')).default;
  await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const out = join(ROOT, OUT, kind);
  mkdirSync(join(out, 'maps'), { recursive: true });
  const index = { set: s.name, rock: s.rock, author: s.author, licence: s.licence, sizes: SIZES, stones: {} };
  for (const stone of s.stones) {
    const dir = await raw(stone.uid);
    console.log(`${kind}/${stone.slug}: ${stone.title}`);
    const src = await io.read(join(dir, 'scene.gltf'));
    const materials = src.getRoot().listMaterials();
    if (materials.length !== 1) throw new Error(`${stone.slug}: ${materials.length} materials (a stone is one)`);
    const m = materials[0];
    const row = { source: stone.uid, maps: {}, triangles: {} };
    // the maps: colour (and its linear mean), normal, roughness (glTF's green channel)
    for (const [tex, suffix, channel] of [[m.getBaseColorTexture(), '', null], [m.getNormalTexture(), '_n', null], [m.getMetallicRoughnessTexture(), '_r', 1]]) {
      if (!tex) continue;
      const image = Buffer.from(tex.getImage());
      const meta = await sharp(image).metadata();
      const native = Math.max(meta.width, meta.height);
      const sizes = sizesFor(native);
      row.maps[suffix || '_c'] = sizes;
      if (!suffix) {
        const { data } = await sharp(image).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const sum = [0, 0, 0];
        for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) sum[c] += lin(data[i + c]);
        row.mean = sum.map((v) => +(v / (data.length / 3)).toFixed(4));
      }
      for (const size of sizes) {
        let img = sharp(image).resize(size, size, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' });
        img = channel === null ? img.removeAlpha() : img.extractChannel(channel);
        await img.webp({ quality: suffix === '_n' ? 94 : 88, effort: 5, smartSubsample: true }).toFile(join(out, 'maps', `${stone.slug}${suffix}.${size}.webp`));
      }
    }
    if (!row.maps._c || !row.maps._n) throw new Error(`${stone.slug}: a stone needs its colour and its normal`);
    for (const level of Object.keys(LEVELS)) {
      const doc = await io.read(join(dir, 'scene.gltf'));
      await doc.transform(flatten(), dedup(), weld());
      for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (mesh) { transformMesh(mesh, node.getWorldMatrix()); node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); } }
      for (const n of doc.getRoot().listNodes()) if (!n.getMesh()) n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      await doc.transform(joinPrims(), weld());
      // a boulder scanned where it lay brings a ring of its ground: the upward faces of its lowest tenth go (the
      // foot is sunk below the world's ground, so the open edge left is never seen)
      skirtless(doc, stone.skirt);
      // a loose stone lies on its long side: one taller than it is wide is turned a quarter about z
      const stand = getBounds(doc.getRoot().listScenes()[0]);
      if (stand.max[1] - stand.min[1] > Math.max(stand.max[0] - stand.min[0], stand.max[2] - stand.min[2])) for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      // centred, its foot at 0, its widest half-width 1
      const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
      const half = Math.max(max[0] - min[0], max[2] - min[2]) / 2;
      const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2, k = 1 / half;
      for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -cx * k, -min[1] * k, -cz * k, 1]);
      for (const prim of doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())) {
        const idx = prim.getIndices().getArray(), pos = prim.getAttribute('POSITION').getArray();
        const target = Math.min(idx.length, LEVELS[level] * 3);
        if (target < idx.length) {
          let [kept] = MeshoptSimplifier.simplify(new Uint32Array(idx), pos, 3, target, 0.05, ['LockBorder']);
          if (kept.length > 1.3 * target) [kept] = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx), pos, 3, null, target, 0.2);
          prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(kept).setBuffer(doc.getRoot().listBuffers()[0]));
        }
        for (const semantic of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0'].includes(semantic)) prim.setAttribute(semantic, null);
        // the vertices no kept triangle names go
        compactPrimitive(prim);
      }
      for (const mat of doc.getRoot().listMaterials()) { mat.setName(stone.slug); mat.setBaseColorTexture(null); mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); mat.setEmissiveTexture(null); }
      for (const t of doc.getRoot().listTextures()) t.dispose();
      await doc.transform(prune({ keepAttributes: true }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
      const bounds = getBounds(doc.getRoot().listScenes()[0]);
      if (level === 'near') row.height = +bounds.max[1].toFixed(3);
      row.triangles[level] = doc.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
      const glb = await io.writeBinary(doc);
      writeFileSync(join(out, `${stone.slug}.${level}.glb`), glb);
      console.log(`  ${level}: ${row.triangles[level]} triangles, ${glb.byteLength} bytes`);
    }
    index.stones[stone.slug] = row;
  }
  writeFileSync(join(out, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
  const bytes = readdirSync(join(out, 'maps')).reduce((n, f) => n + readFileSync(join(out, 'maps', f)).length, 0);
  console.log(`${kind}: maps ${bytes} bytes in ${readdirSync(join(out, 'maps')).length} files`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const kinds = rest.filter((a) => !a.startsWith('--'));
  if (cmd === 'list') for (const [k, s] of Object.entries(SETS)) console.log(`${k}: ${s.name}, ${s.stones.length} stones, ${s.author}, ${s.licence}`);
  else if (cmd === 'credits') {
    console.log(credits());
    if (!process.argv.includes('--site')) return;
    const file = join(ROOT, 'src/data/modelCredits.json');
    const all = JSON.parse(readFileSync(file, 'utf8'));
    for (const k of Object.keys(all)) if (k.startsWith('astra-rocks-')) delete all[k];
    writeFileSync(file, `${JSON.stringify({ ...all, ...modelCredits() }, null, 2)}\n`);
  }
  else if (cmd === 'pack') for (const k of kinds.length ? kinds : Object.keys(SETS)) await pack(k);
  else { console.error('usage: node scripts/astra-rocks.mjs list | pack [set …] | credits'); process.exit(2); }
}

if (!process.env.VITEST) await main();
