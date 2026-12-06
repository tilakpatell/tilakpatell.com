// Seals the secret world's exhibits with its password, for
// src/components/dickansh/sealed.json (see src/components/dickansh/seal.js),
// and, given a folder of photos, the friendship wall's photos with it: each
// made a WebP no more than 1400 px across (and stripped of where and when it
// was taken), sealed under the same key into public/dickansh/sealed/. The
// folder's captions.json ({ "file.jpg": "caption" }, in the order to show
// them) names and orders them. The plain JSON and the photos stay out of the
// repo: keep them somewhere of your own.
//
//   node scripts/dickansh-seal.mjs <exhibits.json> "<password>" [photos folder]
//
// The names the world keeps private (src/components/dickansh/names.js: the
// King's title, the birthday video's, the playlist's and the speech's) go in
// the sealed value as `names`: a top-level "names" object in the exhibits
// JSON, or, without the exhibits file, into today's sealed.json in place:
//
//   node scripts/dickansh-seal.mjs --names <names.json> "<password>"
//
// which opens sealed.json with the password, sets its `names` to the file's
// ({ "king": "...", ... }: strings only; a key left out says its default),
// and seals it again under the same salt, so the key is the same and the
// photos in public/dickansh/sealed/ still open. It prints no name.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { boxKey, seal, sealBytes, unseal, unsealBytes } from '../src/components/dickansh/seal.js';

const SEALED = new URL('../src/components/dickansh/sealed.json', import.meta.url);
const OUT = new URL('../public/dickansh/sealed/', import.meta.url);

if (process.argv[2] === '--names') {
  const [, namesFile, pass] = process.argv.slice(2);
  if (!namesFile || !pass) {
    console.error('usage: node scripts/dickansh-seal.mjs --names <names.json> "<password>"');
    process.exit(1);
  }
  const names = JSON.parse(await readFile(namesFile, 'utf8'));
  if (!names || typeof names !== 'object' || Array.isArray(names) || Object.values(names).some((v) => typeof v !== 'string')) {
    console.error('the names file is one JSON object of strings: { "king": "...", ... }');
    process.exit(1);
  }
  const box = JSON.parse(await readFile(SEALED, 'utf8'));
  const value = await unseal(box, pass);
  if (!value) {
    console.error('that password does not open sealed.json');
    process.exit(1);
  }
  value.names = names;
  const next = await seal(value, pass, box);
  if (JSON.stringify(await unseal(next, pass)) !== JSON.stringify(value)) throw new Error('sealed value did not open again');
  // the photos are sealed under the box's key: check one still opens with the new box's
  const first = value.photos?.[0]?.src?.split('/').pop();
  if (first && existsSync(new URL(first, OUT)) && !(await unsealBytes(await readFile(new URL(first, OUT)), await boxKey(next, pass)))) throw new Error(`${first} would no longer open`);
  await writeFile(SEALED, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`sealed ${Object.keys(names).length} names (${Object.keys(names).sort().join(', ')}) into sealed.json; exhibits and photos kept`);
  process.exit(0);
}

const { default: sharp } = await import('sharp');
const [from, password, photosDir] = process.argv.slice(2);
if (!from || !password) {
  console.error('usage: node scripts/dickansh-seal.mjs <exhibits.json> "<password>" [photos folder]\n       node scripts/dickansh-seal.mjs --names <names.json> "<password>"');
  process.exit(1);
}
const value = JSON.parse(await readFile(from, 'utf8'));
// the photos' list goes into the sealed value; the files are sealed after,
// under the box's key (so a fresh seal means fresh files)
const photos = [];
if (photosDir) {
  const captions = existsSync(join(photosDir, 'captions.json')) ? JSON.parse(await readFile(join(photosDir, 'captions.json'), 'utf8')) : {};
  const files = (await readdir(photosDir)).filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f));
  const order = [...Object.keys(captions).filter((f) => files.includes(f)), ...files.filter((f) => !(f in captions)).sort()];
  for (const [i, file] of order.entries()) photos.push({ file, src: `/dickansh/sealed/${String(i + 1).padStart(2, '0')}.bin`, caption: captions[file] ?? '' });
}
if (photosDir) value.photos = [];
const plain = [];
for (const p of photos) {
  const img = sharp(join(photosDir, p.file)).rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true });
  const { data, info } = await img.webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
  value.photos.push({ src: p.src, caption: p.caption, w: info.width, h: info.height });
  plain.push(data);
}
const box = await seal(value, password);
if (JSON.stringify(await unseal(box, password)) !== JSON.stringify(value)) throw new Error('sealed exhibits did not open again');
await writeFile(SEALED, `${JSON.stringify(box, null, 2)}\n`);
if (photosDir) {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  const key = await boxKey(box, password);
  for (const [i, p] of value.photos.entries()) {
    const sealed = await sealBytes(plain[i], key);
    if (!(await unsealBytes(sealed, key))) throw new Error(`${p.src} did not open again`);
    await writeFile(new URL(p.src.split('/').pop(), OUT), sealed);
  }
}
console.log(`sealed ${value.exhibits?.length ?? 0} exhibits${photosDir ? ` and ${value.photos.length} photos` : ''}, ${box.data.length} characters`);
