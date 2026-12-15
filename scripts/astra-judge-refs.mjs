// The judge's reference photographs (scripts/astra-judge/references.json):
// each fetched from NASA's image library at 768 pixels on its long side to
// docs/superpowers/evidence/astra-judge/references/<id>.jpg, and its
// record (title, centre, date, source, licence) to sources.json beside them.
// References only: nothing under docs/ is shipped in the site.
//   node scripts/astra-judge-refs.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'docs/superpowers/evidence/astra-judge/references');
const { references } = JSON.parse(readFileSync(join(ROOT, 'scripts/astra-judge/references.json'), 'utf8'));
mkdirSync(OUT, { recursive: true });
const record = [];
for (const r of references) {
  const file = join(OUT, `${r.id}.jpg`);
  const meta = await (await fetch(`https://images-api.nasa.gov/search?nasa_id=${encodeURIComponent(r.id)}`)).json();
  const item = meta.collection.items.find((i) => i.data[0].nasa_id === r.id);
  if (!item) { console.error('not found', r.id); continue; }
  const d = item.data[0];
  const link = item.links?.find((l) => l.href.includes('~medium')) ?? item.links?.find((l) => l.href.includes('~orig')) ?? item.links?.[0];
  if (!existsSync(file)) {
    const res = await fetch(link.href);
    if (!res.ok) { console.error('download', res.status, r.id); continue; }
    await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize(768, 768, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(file);
  }
  record.push({ ...r, file: `references/${r.id}.jpg`, title: d.title, center: d.center ?? null, date: d.date_created?.slice(0, 10) ?? null, source: `https://images.nasa.gov/details/${encodeURIComponent(r.id)}`, licence: 'Public domain (a NASA work; NASA media usage guidelines), reference only' });
  console.log('ok', r.id);
}
writeFileSync(join(OUT, 'sources.json'), `${JSON.stringify(record, null, 1)}\n`);
