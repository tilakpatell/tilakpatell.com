// After `vite build`: each world's pack as a manifest the install reads
// (src/runtime/install.js): its page's JS and CSS chunks (from the bundler's
// dist/.vite/manifest.json, every chunk the page can import, now or later)
// and the files its pack.js names under public/, each with its size and a
// content hash, and `v`, a hash over them all, so a deploy that changes one
// file is a new version and an old install is not served for it. Writes
// dist/packs/<slug>.json and dist/packs/index.json ({ [to]: { slug, bytes, v } }).
// A Vite plugin (vite.config.js), and a CLI to run again over a dist/.
// Fails the build when a world's source names an asset its pack misses
// (scripts/pack-check.mjs).
//
// A file the asset bucket holds (VITE_ASSET_BASE and src/data/assets-manifest.json)
// is listed by its remote URL and the upload's hash, with `local`, its path here.
//
// A game-derived file the bucket alone holds (src/data/galaxyAssets.json; git
// ignores the file) is listed the same way from the manifest's hash and bytes,
// when the build has a base; without one the site can't load it either.
//
// Each file is tagged with the levels and the browser that fetch it
// (src/lib/packLevels.js: `from`, `upTo`, `simd`), so an install takes only
// what its device asks for; a model with a lighter cut brings its .lo.glb.
//
// buildManifest(pack, { dist, publicDir, chunksOf, remote, cache?, lighter?, simd? })
//   → { v, id, bytes, at: { low, mid, high, ultra, scalar }, files: [{ url, bytes, hash, local?, from?, upTo?, simd? }] }
// rapierBuilds(bundlerManifest) → Map(url → whether that Rapier file is the SIMD build)
// runCache() → one run's walk of public/ and its files' hashes, for buildManifest's cache

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { globRe, missing, publicFiles, undeclared } from './pack-check.mjs';
import { readManifest } from './assets-upload.mjs';
import { bundledManifest, galaxyPath } from './assets-manifest.mjs';
import { remotePath } from '../src/lib/assetPath.js';
import { bytesAt, levelsOf } from '../src/lib/packLevels.js';
import { LIGHTER } from '../src/lib/three/lighterCuts.js';

export const slugOf = (to) => to.replace(/\//g, '-').replace(/^-/, '');
const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)])) : []);

// One run's reads, which writePacks hands every pack: public/ walked once, and
// each file read and hashed once however many packs list it (nineteen packs
// listed 13,411 files, 4,809 of them different, and walked public/ nineteen
// times), and where each URL was found. Made afresh each run, so a file
// changed between builds is read again.
export const runCache = () => ({ disk: new Map(), files: new Map(), found: new Map() });
const hashed = (cache, path) => {
  let f = cache.files.get(path);
  if (!f) {
    const buf = readFileSync(path);
    f = { bytes: buf.length, hash: sha(buf) };
    cache.files.set(path, f);
  }
  return f;
};

// the Rapier builds' files, by whether each is the SIMD one (the runtime
// loads one or the other, lib/wasm/features: an install takes one)
export function rapierBuilds(manifest) {
  const out = new Map();
  for (const [key, c] of Object.entries(manifest)) {
    const m = /^node_modules\/@dimforge\/rapier3d(-simd)?\//.exec(key);
    if (m) for (const f of [c.file, ...(c.assets ?? [])]) if (f) out.set(`/${f}`, Boolean(m[1]));
  }
  return out;
}

// the chunks a page module can reach, static and dynamic imports both, from the bundler's manifest
export function chunksFrom(manifest, pages) {
  const urls = new Set();
  const seen = new Set();
  const visit = (key) => {
    const c = manifest[key];
    if (!c || seen.has(key)) return;
    seen.add(key);
    for (const f of [c.file, ...(c.css ?? []), ...(c.assets ?? [])]) if (f) urls.add(`/${f}`);
    // (not through the app's entry: it can import every page, and is loaded anyway)
    if (c.isEntry) return;
    for (const k of [...(c.imports ?? []), ...(c.dynamicImports ?? [])]) visit(k);
  };
  for (const p of pages) visit(p);
  return [...urls];
}

export async function buildManifest(pack, { dist, publicDir, chunksOf = () => [], remote = null, cache = runCache(), lighter = LIGHTER, simd = new Map() }) {
  let disk = cache.disk.get(publicDir);
  if (!disk) cache.disk.set(publicDir, (disk = walk(publicDir).map((f) => `/${relative(publicDir, f).split('\\').join('/')}`)));
  // (and the files the bucket alone holds, which no checkout has)
  const onDisk = new Set(disk);
  const pub = [...disk, ...(remote?.base ? Object.keys(remote.manifest).map((k) => `/${k}`).filter((u) => !onDisk.has(u)) : [])];
  const res = (pack.globs ?? []).map(globRe);
  const urls = new Set([...(pack.urls ?? []), ...pub.filter((u) => res.some((re) => re.test(u))), ...chunksOf(pack.id)]);
  // (a model with a lighter cut brings it: mid and low fetch that instead, lib/three/lighter.js)
  const there = new Set(pub);
  for (const u of [...urls]) if (levelsOf(u, { lighter }).from === 'high' && there.has(u.replace(/\.glb$/, '.lo.glb'))) urls.add(u.replace(/\.glb$/, '.lo.glb'));
  // (each row tagged with the levels and the browser that fetch it, lib/packLevels.js)
  const tag = (row) => ({ ...row, ...levelsOf(row.local ?? row.url, { lighter, simd }) });
  const files = [...urls].sort().flatMap((url) => {
    const key = `${dist}\0${publicDir}\0${url}`;
    if (!cache.found.has(key)) cache.found.set(key, [join(dist, url), join(publicDir, url)].find((p) => existsSync(p) && statSync(p).isFile()));
    const path = cache.found.get(key);
    if (!path) {
      const far = remote?.base ? remotePath(url, remote.base, remote.manifest) : url;
      // (`remoteOnly`: the site has no copy, so the installer keeps asking the bucket)
      return far === url ? [] : [tag({ url: far, bytes: remote.manifest[url.slice(1)].bytes, hash: remote.manifest[url.slice(1)].hash, local: url, remoteOnly: true })];
    }
    // (a file the bucket holds: fetched from there, by the hash in its path,
    // and the site's own path kept for the install's fallback; its size is
    // all that's wanted of the copy here, so it isn't read)
    const far = remote ? remotePath(url, remote.base, remote.manifest) : url;
    if (far !== url) return [tag({ url: far, bytes: statSync(path).size, hash: remote.manifest[url.slice(1)].hash, local: url })];
    return [tag({ url, ...hashed(cache, path) })];
  });
  const v = sha(files.map((f) => `${f.url} ${f.hash}`).join('\n'));
  return { v, id: pack.id, bytes: files.reduce((s, f) => s + f.bytes, 0), at: bytesAt(files), files };
}

// every world's manifest and the index, into dist/packs; throws when a pack is out of step
async function writePacks(root, dist = join(root, 'dist'), log = console.log, base = process.env.VITE_ASSET_BASE ?? '') {
  const publicDir = join(root, 'public');
  // the files the bucket holds, as the bundle's manifest has them (scripts/assets-manifest.mjs)
  const remote = base ? { base, manifest: bundledManifest(root, publicDir) } : null;
  const published = Object.keys(readManifest(galaxyPath(root))).map((k) => `/${k}`);
  const { PACKS } = await import(pathToFileURL(join(root, 'src/components/worlds/packs.js')).href);
  const all = publicFiles(publicDir, published);
  const bad = Object.values(PACKS).flatMap((p) => [...undeclared((p.src ?? []).map((s) => join(root, s)), p), ...missing(p, publicDir, published, all)].map((r) => `${p.id}: ${r}`));
  if (bad.length) throw new Error(`packs: not in step with the source (node scripts/pack-check.mjs):\n  ${bad.join('\n  ')}`);
  const bundled = join(dist, '.vite/manifest.json');
  if (!existsSync(bundled)) throw new Error('packs: no dist/.vite/manifest.json (vite.config.js build.manifest)');
  const manifest = JSON.parse(readFileSync(bundled, 'utf8'));
  // (the fan themes' sheets, out of the entry's stylesheet: every pack takes them all, so an
  // installed world wears any theme offline, its own or one pinned; scripts/theme-sheets.mjs)
  const sheetsAt = join(dist, '.vite/theme-sheets.json');
  const themeSheets = existsSync(sheetsAt) ? Object.values(JSON.parse(readFileSync(sheetsAt, 'utf8'))).map((f) => `/${f}`) : [];
  await mkdir(join(dist, 'packs'), { recursive: true });
  const index = {};
  const cache = runCache();
  for (const pack of Object.values(PACKS)) {
    const m = await buildManifest(pack, { dist, publicDir, chunksOf: () => [...chunksFrom(manifest, pack.pages ?? []), ...themeSheets], remote, cache, simd: rapierBuilds(manifest) });
    const slug = slugOf(pack.id);
    await writeFile(join(dist, 'packs', `${slug}.json`), JSON.stringify(m));
    index[pack.id] = { slug, bytes: m.bytes, at: m.at, v: m.v };
    log(`  ${(m.bytes / 1048576).toFixed(1).padStart(7)} MB  ${String(m.files.length).padStart(5)} files  ${pack.id}  (mid ${(m.at.mid / 1048576).toFixed(1)} MB)`);
  }
  await writeFile(join(dist, 'packs', 'index.json'), JSON.stringify(index));
  return index;
}

// the build's own step (vite.config.js), so `vite build` alone writes the packs
export default function packs() {
  let root = process.cwd();
  let outDir = 'dist';
  let base = '';
  let failed = false;
  return {
    name: 'world-packs',
    apply: 'build',
    configResolved(c) {
      root = c.root;
      outDir = resolve(c.root, c.build.outDir);
      base = c.env?.VITE_ASSET_BASE ?? '';
    },
    buildStart() {
      failed = false;
    },
    buildEnd(error) {
      if (error) failed = true;
    },
    renderError() {
      failed = true;
    },
    async closeBundle(error) {
      if (error || failed) return;
      const index = await writePacks(root, outDir, () => {}, base);
      console.log(`packs: ${Object.keys(index).length} worlds written to dist/packs`);
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const index = await writePacks(root);
    console.log(`packs: ${Object.keys(index).length} worlds written to dist/packs`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
