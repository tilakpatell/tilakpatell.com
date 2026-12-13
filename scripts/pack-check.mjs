// Every asset a world's source names is in its pack (src/components/<world>/pack.js),
// so an install (src/runtime/install.js) fetches what the world will ask for and a
// pack cannot quietly go stale. A URL is an asset when it starts with one of
// PREFIXES; a template's `${…}` counts as a wildcard, so `/models/x/${id}.glb` needs a
// glob over /models/x/, or /models/x in the pack's `computed` (folders the source only
// builds paths in) with the files it takes from there listed. Run after a change to a world: `node scripts/pack-check.mjs`
// (exit 1 listing what is undeclared, or what a pack lists that public/ lacks).
//
// undeclared(src, pack) → string[]   (src: a file or folder, or a list of them; pack.skip: folders
//   or files inside it that are another pack's, left out)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PREFIXES = ['/models/', '/textures/', '/audio/', '/hdri/', '/hq/', '/cc0/', '/mc/', '/n64/', '/games/', '/eagler/', '/albuquerque/', '/kit/'];
const CODE = new Set(['.js', '.jsx', '.mjs', '.ts', '.tsx']);
const QUOTED = /(['"`])(\/[a-z0-9-]+\/(?:(?!\1)[^\n])*?)\1/gi;

// glob → RegExp: `**` any depth, `*` within one folder
// (each glob's made once and kept: missing() tests every file in public/ against
// every glob of every pack, and making them afresh each time was half the
// build's packs step; no flags, so one is the same at every test)
const made = new Map();
export const globRe = (glob) => {
  let re = made.get(glob);
  if (!re) {
    re = new RegExp(
      `^${glob
        .split(/(\*\*\/?|\*)/)
        .map((p) => (p.startsWith('**') ? '.*' : p === '*' ? '[^/]*' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
        .join('')}$`,
    );
    made.set(glob, re);
  }
  return re;
};

// the asset URLs in one file's text, a template's `${…}` as `*`
export function assetRefs(text) {
  const out = new Set();
  for (const m of text.matchAll(QUOTED)) {
    const ref = m[2].replace(/\$\{[^}]*\}/g, '*').replace(/[?#].*$/, '');
    if (PREFIXES.some((p) => ref.startsWith(p))) out.add(ref);
  }
  return [...out];
}

// a ref is covered when listed, or when a glob matches it with each wildcard (and a
// trailing folder slash) standing for a file name
export function covered(ref, pack) {
  if (pack.urls?.includes(ref)) return true;
  // a folder the source only builds paths in (`${DIR}/${name}.glb`): the pack lists the files it takes from there
  if ((pack.computed ?? []).some((dir) => ref === dir.replace(/\/$/, '') || ref.startsWith(dir.endsWith('/') ? dir : `${dir}/`))) return true;
  // (a folder may be named without its slash: '/models/x' as a base for '/models/x/<name>')
  const samples = (ref.endsWith('/') ? [`${ref}x`] : [ref, `${ref}/x`]).map((r) => r.replace(/\*/g, 'x'));
  return (pack.globs ?? []).some((g) => samples.some((x) => globRe(g).test(x)));
}

const filesIn = (path) => {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((d) => (d.name === 'node_modules' || d.name.startsWith('.') ? [] : filesIn(join(path, d.name))));
};

// (a pack's `skip`: folders or files inside its `src` that are another pack's, repo-relative:
// the Doomsday page's world and its pack inside the Avengers folder the compound scans)
const skipped = (f, skip) => {
  const at = f.split('\\').join('/');
  return skip.some((s) => {
    const path = s.replace(/\/$/, '');
    return at.includes(`/${path}/`) || at.endsWith(`/${path}`);
  });
};
export function undeclared(src, pack) {
  const skip = pack.skip ?? [];
  const files = [src].flat().flatMap(filesIn).filter((f) => CODE.has(extname(f)) && !/\.test\.[a-z]+$/.test(f) && !skipped(f, skip));
  const refs = new Set(files.flatMap((f) => assetRefs(readFileSync(f, 'utf8'))));
  return [...refs].filter((r) => !covered(r, pack)).sort();
}

// what a pack lists that public/ does not have: a URL with no file, a glob matching nothing, a
// computed folder it takes nothing from
// (`published`: site paths the public bucket alone holds, src/data/galaxyAssets.json's,
// which a checkout never has: present all the same)
// (`all`: publicFiles(publicDir, published), when the caller checks many packs and has it already)
export const publicFiles = (publicDir, published = []) => [...new Set([...filesIn(publicDir).map((f) => `/${relative(publicDir, f).split('\\').join('/')}`), ...published])];
// What a pack lists under public/ (its urls, and every file its globs take),
// and their bytes on disk: what its install holds at most, every level's cut
// together. A pack that declares `mb` (its install, in MB) is held to it by
// pack-size.test.mjs, so a folder glob that takes in another world's files,
// or a declared size left behind as the list grows, fails.
// listedBytes(pack, publicDir, all?) → bytes
export function listedBytes(pack, publicDir, all = publicFiles(publicDir)) {
  const listed = new Set([...(pack.urls ?? []), ...all.filter((f) => (pack.globs ?? []).some((g) => globRe(g).test(f)))]);
  let bytes = 0;
  for (const f of listed) {
    const path = join(publicDir, f);
    if (existsSync(path)) bytes += statSync(path).size;
  }
  return bytes;
}

export function missing(pack, publicDir, published = [], all = publicFiles(publicDir, published)) {
  const listed = [...(pack.urls ?? []), ...all.filter((f) => (pack.globs ?? []).some((g) => globRe(g).test(f)))];
  const under = (dir) => (dir.endsWith('/') ? dir : `${dir}/`);
  const there = new Set(published);
  return [
    ...(pack.urls ?? []).filter((u) => !there.has(u) && !existsSync(join(publicDir, u))),
    ...(pack.globs ?? []).filter((g) => !all.some((f) => globRe(g).test(f))),
    ...(pack.computed ?? []).filter((d) => !listed.some((f) => f.startsWith(under(d)))),
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { PACKS } = await import(pathToFileURL(join(root, 'src/components/worlds/packs.js')).href);
  let bad = 0;
  for (const pack of Object.values(PACKS)) {
    const loose = undeclared((pack.src ?? []).map((s) => join(root, s)), pack);
    const gone = missing(pack, join(root, 'public'));
    for (const r of loose) console.log(`${pack.id}: ${r} is not in its pack`);
    for (const r of gone) console.log(`${pack.id}: ${r} is in its pack but not in public/`);
    bad += loose.length + gone.length;
  }
  if (bad) process.exit(1);
  console.log(`pack check: ${Object.keys(PACKS).length} packs, every asset declared`);
}
