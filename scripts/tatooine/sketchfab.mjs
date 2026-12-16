// Tatooine's models that Sketchfab already has, right and downloadable under
// a CC licence: fetched ahead (the site never calls Sketchfab at run time),
// packed by ./pack.mjs into the four cuts and credited in
// src/data/modelCredits.json (who made it, the link, the licence).
//
//   node scripts/tatooine/sketchfab.mjs [name …]     # all when none named
//
// The download goes through api.sketchfab.com, which needs a token: where a
// proxy holds it and adds it, no key is sent from here; otherwise
// SKETCHFAB_TOKEN (never printed). Raw downloads stay in
// node_modules/.cache/tatooine-sketchfab/ (git-ignored).

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack, record } from './pack.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(ROOT, 'node_modules', '.cache', 'tatooine-sketchfab');
const CREDITS = join(ROOT, 'src', 'data', 'modelCredits.json');

// name → the model, and how it stands in the world (./pack.mjs's options)
export const SOURCES = {
  // the Jawas' sandcrawler, rusted and dented, tracks and all (the films' is about 36 m long;
  // 56 maps of its own, one a part, so 2048 at most even on Ultra, to stay under its 24 MB)
  sandcrawler: { uid: 'b0d602dd705240638d09500054d67d66', metres: 36, along: 'w', tex: 2048, as: 'the Jawas’ sandcrawler' },
  // a moisture vaporator as on the Lars farm (about 4.5 m tall with its mast)
  vaporator: { uid: 'acf6211d84eb4a46bb38c9a321771826', metres: 4.6, along: 'h', as: 'the moisture vaporators on the farms' },
  // a house of the Mos Espa set in Tunisia, scanned where it stands (photogrammetry)
  espahouse: { uid: '3e6cb7d8ba3c45909787dbfba47e067d', metres: 14, along: 'w', as: 'a house of the domed towns, scanned on the film set' },
};

const API = 'https://api.sketchfab.com/v3';
const token = process.env.SKETCHFAB_TOKEN;
const headers = token ? { Authorization: `Token ${token}` } : {};

async function api(path) {
  const res = await fetch(`${API}${path}`, { headers });
  if (!res.ok) throw new Error(`sketchfab ${path}: ${res.status}`);
  return res.json();
}

// the glTF archive, not the GLB: Sketchfab's GLB carries maps cut to 1024,
// its glTF archive the author's own (4K, 8K)
async function download(uid) {
  const dir = join(CACHE, uid);
  const file = join(dir, 'scene.gltf');
  if (existsSync(file)) return file;
  const links = await api(`/models/${uid}/download`);
  if (!links.gltf?.url) throw new Error(`${uid}: no glTF to download`);
  const res = await fetch(links.gltf.url);
  if (!res.ok) throw new Error(`${uid}: download ${res.status}`);
  await mkdir(dir, { recursive: true });
  const zip = join(CACHE, `${uid}.zip`);
  await writeFile(zip, Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-o', '-q', zip, '-d', dir]);
  if (!existsSync(file)) throw new Error(`${uid}: no scene.gltf in the archive`);
  return file;
}

const LICENCES = {
  'CC Attribution': ['CC-BY-4.0', 'http://creativecommons.org/licenses/by/4.0/'],
  'CC0 Public Domain': ['CC0-1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
};

// the credit src/data/modelCredits.json keeps for a model, under its key
export function creditFor(name, model, as) {
  const [license, licenseUrl] = LICENCES[model.license?.label] ?? [model.license?.label, model.license?.url];
  return [
    `tatooine-${name}`,
    {
      title: model.name,
      author: model.user?.displayName ?? model.user?.username,
      authorUrl: model.user?.profileUrl,
      license,
      licenseUrl,
      source: model.viewerUrl,
      where: 'tatooine',
      as,
      file: `/models/tatooine/${name}.glb`,
    },
  ];
}

async function credit(name, model, as) {
  const credits = JSON.parse(await readFile(CREDITS, 'utf8'));
  const [key, line] = creditFor(name, model, as);
  credits[key] = line;
  await writeFile(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
}

async function main(names) {
  for (const name of names.length ? names : Object.keys(SOURCES)) {
    const src = SOURCES[name];
    if (!src) throw new Error(`no source ${name}`);
    const model = await api(`/models/${src.uid}`);
    console.log(`${name} ← ${model.name} (${model.user?.displayName}, ${model.license?.label})`);
    const raw = await download(src.uid);
    const entry = await pack(raw, name, src);
    await record(name, { ...entry, from: 'sketchfab', source: model.viewerUrl, author: model.user?.displayName, license: model.license?.label });
    await credit(name, model, src.as);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
