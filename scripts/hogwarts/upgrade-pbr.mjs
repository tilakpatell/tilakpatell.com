// Gives every Hogwarts material a normal map and a packed ORM map (R = cavity,
// G = roughness, B = metallic), a metal factor that is said, and WebP that is
// declared, without touching a GLB's geometry, skins, animations or meshopt.
// A material that has the maps already is left as it is, so a second run
// changes nothing. The cast's colour maps and UVs are not touched, so the GPU
// house dye (src/components/hogwarts/cast/houseDyeNode.js) reads what it did.
//
//   node scripts/hogwarts/upgrade-pbr.mjs [--dry] [--only <path part>] [--jobs 3] [--report out.json]
//
// Walks public/models/hogwarts and public/kit/hogwarts. Maps are WebP q82,
// at most 1024 texels (512 in a .lo cut), the ORM at half that.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classOf } from './pbr-classes.mjs';
import { addWebp, declareWebp, imageBytes, readGlb, webpTexture, wideVec3, writeGlb, zeroUv } from './glb-patch.mjs';
import { constOrm, decode, encode, flatNormal, normalMap, ormMap } from './pbr-maps.mjs';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));
const ROOTS = ['models/hogwarts', 'kit/hogwarts'];
const QUALITY = 82;
const WEBP = 'EXT_texture_webp';
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.glb') ? [join(d, e.name)] : []));
const sourceOf = (t) => t?.extensions?.[WEBP]?.source ?? t?.source ?? null;
const ref = (index, like) => ({ index, ...(like?.texCoord ? { texCoord: like.texCoord } : {}), ...(like?.extensions ? { extensions: structuredClone(like.extensions) } : {}) });
const mid = ([lo, hi]) => (lo + hi) / 2;

async function upgradeFile(file) {
  const rel = relative(PUBLIC, file).replaceAll('\\', '/');
  const doc = readGlb(file);
  const { json } = doc;
  const cap = /\.lo\.glb$/.test(rel) ? 512 : 1024;
  const made = new Map(), stats = { materials: 0, maps: 0 };
  const once = async (key, build) => {
    if (!made.has(key)) made.set(key, await build());
    return made.get(key);
  };
  const tex = async (key, map, name, sampler) => once(`t|${key}`, async () => {
    stats.maps++;
    return webpTexture(doc, addWebp(doc, await encode(map, QUALITY), name), sampler);
  });

  for (const [mi, m] of (json.materials ?? []).entries()) {
    if (m.extensions?.KHR_materials_unlit) continue;
    const pbr = (m.pbrMetallicRoughness ??= {});
    const needN = !m.normalTexture, needO = !pbr.metallicRoughnessTexture;
    if (!needN && !needO) continue;
    const baseInfo = pbr.baseColorTexture;
    const baseTex = baseInfo ? json.textures[baseInfo.index] : null;
    const image = sourceOf(baseTex), bytes = image != null ? imageBytes(doc, image) : null;
    const cls = classOf(rel, m.name ?? '', !!bytes);
    const sampler = baseTex?.sampler;
    const tag = `${rel.replace(/^.*\//, '').replace('.glb', '')}-${m.name ?? mi}`.replace(/[^\w.-]/g, '_');
    stats.materials++;
    if (!bytes) stats.uv = (stats.uv ?? 0) + zeroUv(json, mi);
    let ormIndex = null;
    if (needN) {
      const idx = bytes
        ? await tex(`n|${image}|${cls.id}|${cap}`, normalMap(await decode(bytes, cap), cls), `${tag}-normal`, sampler)
        : await tex('n|flat', flatNormal(), 'flat-normal', sampler);
      m.normalTexture = ref(idx, baseInfo);
    }
    if (needO) {
      if (bytes) ormIndex = await tex(`o|${image}|${cls.id}|${cap}`, ormMap(await decode(bytes, Math.max(128, cap / 2)), cls), `${tag}-orm`, sampler);
      else {
        // no albedo: the material's own factors say what it is
        const rough = cls.id === 'glass' ? Math.max(0.04, pbr.roughnessFactor ?? cls.rough[0]) : clampTo(pbr.roughnessFactor, cls.rough);
        const metal = cls.metal ? mid(cls.metal) : 0;
        ormIndex = await tex(`c|${rough.toFixed(3)}|${metal.toFixed(2)}`, constOrm(1, rough, metal), `${tag}-orm`, sampler);
      }
      pbr.metallicRoughnessTexture = ref(ormIndex, baseInfo);
      if (!m.occlusionTexture) m.occlusionTexture = ref(ormIndex, baseInfo);
      pbr.metallicFactor = cls.metal ? 1 : 0;
      pbr.roughnessFactor = 1;
    }
  }
  const declared = declareWebp(json);
  return { rel, doc, stats, declared, wide: wideVec3(json) };
}

const clampTo = (v, [lo, hi]) => (v == null ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

async function pool(items, jobs, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

const only = opt('only', '');
const files = ROOTS.flatMap((r) => walk(join(PUBLIC, r))).filter((f) => f.replaceAll('\\', '/').includes(only)).sort();
const results = await pool(files, Number(opt('jobs', 3)), async (file) => {
  const before = statSync(file).size;
  const r = await upgradeFile(file);
  const changed = r.stats.maps > 0 || r.declared > 0 || r.stats.materials > 0;
  let after = before;
  if (changed) after = writeGlb(flag('dry') ? join(tmpdir(), 'hw-dry.glb') : file, r.doc.json, r.doc.bin);
  return { file: r.rel, before, after, changed, ...r.stats, declared: r.declared, wide: r.wide };
});

const changed = results.filter((r) => r.changed);
const delta = changed.reduce((s, r) => s + r.after - r.before, 0);
console.log(`${flag('dry') ? 'would rewrite' : 'rewrote'} ${changed.length} of ${results.length} GLBs, ${delta >= 0 ? '+' : ''}${(delta / 1e6).toFixed(2)} MB`);
const wide = results.filter((r) => r.wide.length);
console.log(`${wide.length} GLBs carry a 3-component 8/16-bit NORMAL/TANGENT/COLOR_0`);
if (opt('report')) writeFileSync(opt('report'), JSON.stringify({ rewritten: changed.length, delta, results }, null, 1));
