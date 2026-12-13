// Seals the secret world's exhibits with its password, for
// src/components/dickansh/sealed.json (see src/components/dickansh/seal.js),
// and, given a folder of photos, his photos with it: each made a WebP no
// more than 1400 px across (and stripped of where and when it was taken),
// sealed under the same key into public/dickansh/sealed/. The plain JSON and
// the photos stay out of the repo: keep them somewhere of your own.
//
//   node scripts/dickansh-seal.mjs <exhibits.json> "<password>" [photos folder]
//
// That seals afresh: a new salt, so every photo is sealed again with it. To
// add photos to the set already sealed, without the exhibits file:
//
//   node scripts/dickansh-seal.mjs --photos <folder> "<password>"
//
// which opens today's sealed.json with the password, adds the folder's
// photos after the ones there (a photo already in, by its bytes, is not
// added twice), and seals it again under the same salt, so the photos
// already sealed still open. The folder's captions.json gives each photo,
// by its file name, a caption, or an object:
//
//   { "a.jpg": "A caption",
//     "b.jpg": { "caption": "…", "use": ["portrait", "wall"], "focus": [0.5, 0.3],
//                "crop": [0.1, 0, 0.5, 1], "leave": false } }
//
// `use`: the kinds of place it may show in (wall: any frame; portrait: head
// and shoulders; standing: full length; kitchen: cooking; sticker: a cut-out
// face; src/components/dickansh/photofit.js's USES). `focus`: the point to
// keep in frame, [x, y] from 0 to 1 across and down the whole photo (his
// face). `crop`: [x, y, width, height] from 0 to 1, the part to keep.
// `leave`: true to leave the file out. A photo that shows anyone but him
// is cropped to him alone, or left out: nobody else's face goes in. Files
// with no entry go in as wall photos after the rest, by name.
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
// photos in public/dickansh/sealed/ still open. No mode prints a name, a
// caption or a file's name.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { boxKey, seal, sealBytes, unseal, unsealBytes } from '../src/components/dickansh/seal.js';
import { focusIn, photoEntry } from '../src/components/dickansh/photofit.js';

const SEALED = fileURLToPath(new URL('../src/components/dickansh/sealed.json', import.meta.url));
const OUT = fileURLToPath(new URL('../public/dickansh/sealed/', import.meta.url));
const IMAGE = /\.(jpe?g|png|webp|heic|heif|tiff?)$/i;
const USAGE = [
  'usage: node scripts/dickansh-seal.mjs <exhibits.json> "<password>" [photos folder]',
  '       node scripts/dickansh-seal.mjs --photos <folder> "<password>"',
  '       node scripts/dickansh-seal.mjs --names <names.json> "<password>"',
  '',
  'A photo that shows anyone but him is cropped to him alone ("crop" in the',
  'folder’s captions.json) or not added. Nothing printed names a photo.',
].join('\n');

// the folder's photos, in captions.json's order then by name, each with its
// settings read (photoEntry); left out, those marked `leave`
export async function readFolder(folder) {
  const file = join(folder, 'captions.json');
  const captions = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
  if (!captions || typeof captions !== 'object' || Array.isArray(captions)) throw new Error('captions.json is one object, a photo’s file name to its entry');
  const files = (await readdir(folder)).filter((f) => IMAGE.test(f));
  const order = [...Object.keys(captions).filter((f) => files.includes(f)), ...files.filter((f) => !(f in captions)).sort()];
  const out = [];
  let left = 0;
  for (const [i, name] of order.entries()) {
    let entry;
    try {
      entry = photoEntry(captions[name]);
    } catch (e) {
      throw new Error(`captions.json, photo ${i + 1} in order: ${e.message}`);
    }
    if (entry.leave) left += 1;
    else out.push({ path: join(folder, name), ...entry });
  }
  return { photos: out, left };
}

// one photo made ready to seal: turned upright, cropped, no bigger than 1400
// px, a WebP with no metadata (no place, no time, no camera); its focus read
// in the part kept. `id` is its source's hash, so it's never added twice.
export async function preparePhoto(sharp, p) {
  const source = await readFile(p.path);
  const id = createHash('sha256').update(source).digest('hex').slice(0, 16);
  let img = sharp(await sharp(source).rotate().toBuffer());
  if (p.crop) {
    const { width, height } = await img.metadata();
    const [x, y, w, h] = p.crop;
    const left = Math.round(x * width);
    const top = Math.round(y * height);
    img = sharp(await img.extract({ left, top, width: Math.max(1, Math.min(width - left, Math.round(w * width))), height: Math.max(1, Math.min(height - top, Math.round(h * height))) }).toBuffer());
  }
  const { data, info } = await img.resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
  const meta = await sharp(data).metadata();
  if (meta.exif || meta.xmp || meta.iptc) throw new Error('a photo kept its metadata');
  const focus = focusIn(p.focus, p.crop).map((v) => Math.round(v * 1000) / 1000);
  return { id, data, entry: { caption: p.caption, w: info.width, h: info.height, use: p.use, focus, id } };
}

const fileOf = (n) => `${String(n).padStart(2, '0')}.bin`;
const numberOf = (src) => Number(/(\d+)\.bin$/.exec(src ?? '')?.[1] ?? 0);

// --photos: the folder's photos added to today's sealed set, under its key
export async function addPhotos({ folder, password, sealed = SEALED, out = OUT, sharp }) {
  const box = JSON.parse(await readFile(sealed, 'utf8'));
  const value = await unseal(box, password);
  if (!value) throw new Error('that password does not open sealed.json');
  const key = await boxKey(box, password);
  const had = value.photos ?? [];
  // the photos already sealed must open with this password: else the set is someone else's
  const first = had[0]?.src?.split('/').pop();
  if (first && existsSync(join(out, first)) && !(await unsealBytes(await readFile(join(out, first)), key))) throw new Error('the photos already sealed do not open with that password');
  const known = new Set(had.map((p) => p.id).filter(Boolean));
  const { photos, left } = await readFolder(folder);
  let next = Math.max(0, ...had.map((p) => numberOf(p.src))) + 1;
  const added = [];
  let again = 0;
  for (const p of photos) {
    const ready = await preparePhoto(sharp, p);
    if (known.has(ready.id)) {
      again += 1;
      continue;
    }
    known.add(ready.id);
    const name = fileOf(next++);
    added.push({ name, data: ready.data, entry: { src: `/dickansh/sealed/${name}`, ...ready.entry } });
  }
  value.photos = [...had, ...added.map((a) => a.entry)];
  const nextBox = await seal(value, password, box);
  if (JSON.stringify(await unseal(nextBox, password)) !== JSON.stringify(value)) throw new Error('sealed value did not open again');
  const nextKey = await boxKey(nextBox, password);
  await mkdir(out, { recursive: true });
  for (const a of added) {
    const bytes = await sealBytes(a.data, nextKey);
    if (!(await unsealBytes(bytes, nextKey))) throw new Error('a photo did not open again');
    await writeFile(join(out, a.name), bytes);
  }
  await writeFile(sealed, `${JSON.stringify(nextBox, null, 2)}\n`);
  return { added: added.length, again, left, total: value.photos.length };
}

async function names(namesFile, pass) {
  const named = JSON.parse(await readFile(namesFile, 'utf8'));
  if (!named || typeof named !== 'object' || Array.isArray(named) || Object.values(named).some((v) => typeof v !== 'string')) throw new Error('the names file is one JSON object of strings: { "king": "...", ... }');
  const box = JSON.parse(await readFile(SEALED, 'utf8'));
  const value = await unseal(box, pass);
  if (!value) throw new Error('that password does not open sealed.json');
  value.names = named;
  const next = await seal(value, pass, box);
  if (JSON.stringify(await unseal(next, pass)) !== JSON.stringify(value)) throw new Error('sealed value did not open again');
  // the photos are sealed under the box's key: check one still opens with the new box's
  const first = value.photos?.[0]?.src?.split('/').pop();
  if (first && existsSync(join(OUT, first)) && !(await unsealBytes(await readFile(join(OUT, first)), await boxKey(next, pass)))) throw new Error('the photos would no longer open');
  await writeFile(SEALED, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`sealed ${Object.keys(named).length} names (${Object.keys(named).sort().join(', ')}) into sealed.json; exhibits and photos kept`);
}

async function fresh(from, password, photosDir) {
  const { default: sharp } = await import('sharp');
  const value = JSON.parse(await readFile(from, 'utf8'));
  // the photos' list goes into the sealed value; the files are sealed after,
  // under the box's key (so a fresh seal means fresh files)
  const plain = [];
  if (photosDir) {
    value.photos = [];
    const { photos } = await readFolder(photosDir);
    for (const p of photos) {
      const ready = await preparePhoto(sharp, p);
      if (value.photos.some((q) => q.id === ready.id)) continue;
      value.photos.push({ src: `/dickansh/sealed/${fileOf(value.photos.length + 1)}`, ...ready.entry });
      plain.push(ready.data);
    }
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
      if (!(await unsealBytes(sealed, key))) throw new Error('a photo did not open again');
      await writeFile(join(OUT, p.src.split('/').pop()), sealed);
    }
  }
  console.log(`sealed ${value.exhibits?.length ?? 0} exhibits${photosDir ? ` and ${value.photos.length} photos` : ''}, ${box.data.length} characters`);
}

async function main(argv) {
  const [mode, a, b, c] = argv;
  if (mode === '--names') {
    if (!a || !b) throw new Error(USAGE);
    return names(a, b);
  }
  if (mode === '--photos') {
    if (!a || !b || !existsSync(a)) throw new Error(USAGE);
    const { default: sharp } = await import('sharp');
    const r = await addPhotos({ folder: a, password: b, sharp });
    console.log(`added ${r.added} photos (${r.total} sealed in all)${r.again ? `; ${r.again} already in` : ''}${r.left ? `; ${r.left} left out` : ''}. Commit src/components/dickansh/sealed.json and public/dickansh/sealed/.`);
    return undefined;
  }
  if (!mode || !a) throw new Error(USAGE);
  return fresh(mode, a, b);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
