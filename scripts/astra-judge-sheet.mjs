// Grouped sheets for the photoreal judge: one sheet a world type, its groups
// stacked under titles ("Reference photographs: desert", "Astra today:
// desert", and on a re-run "Astra after: desert"), many angles a group,
// never a photograph beside a render. A group of Astra's shots says the
// size they were drawn at: the survey's 512 x 288 is a diagnostic size,
// never a proof frame (scripts/lib/judge-run.mjs's sizeLabel).
//   node scripts/astra-judge-sheet.mjs [--types desert,ice] [--today lab/astra-judge/shots] [--after lab/astra-judge/after] [--out lab/astra-judge/sheets]
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { sizeLabel, usable } from './lib/judge-run.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const REFS = join(ROOT, 'docs/superpowers/evidence/astra-judge/references');
const OUT = join(ROOT, arg('out', 'lab/astra-judge/sheets'));
const TODAY = join(ROOT, arg('today', 'lab/astra-judge/shots'));
const AFTER = arg('after') ? join(ROOT, arg('after')) : null;
const TW = 320, TH = 180, COLS = 6, BAR = 44, CAP = 18;
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);

const sources = JSON.parse(readFileSync(join(REFS, 'sources.json'), 'utf8'));
const shotsOf = (dir, type) => {
  if (!dir || !existsSync(dir)) return [];
  const out = [];
  for (const w of readdirSync(dir)) {
    const f = join(dir, w, 'shots.json');
    if (!existsSync(f)) continue;
    const rec = JSON.parse(readFileSync(f, 'utf8'));
    if (rec.type !== type) continue;
    for (const s of rec.shots) if (usable(s) && s.quality === 'ultra' && !s.name.startsWith('shimmer')) out.push({ file: join(dir, w, s.file ?? `${s.name}.jpg`), caption: `${w} · ${s.view} · ${s.time}`, size: sizeLabel(rec.size) });
  }
  return out;
};
const tile = async ({ file, caption }) => {
  const img = await sharp(file).resize(TW, TH, { fit: 'cover' }).toBuffer();
  const label = Buffer.from(`<svg width="${TW}" height="${CAP}"><rect width="${TW}" height="${CAP}" fill="#000" opacity="0.7"/><text x="4" y="13" font-size="12" fill="#fff" font-family="sans-serif">${esc(caption)}</text></svg>`);
  return sharp(img).composite([{ input: label, top: TH - CAP, left: 0 }]).toBuffer();
};
async function sheet(type) {
  const groups = [
    { title: `Reference photographs: ${type}`, items: sources.filter((s) => s.types.includes(type)).map((s) => ({ file: join(REFS, `${s.id}.jpg`), caption: `${s.body} · ${s.view} · ${s.id}` })) },
    { title: `Astra today: ${type}`, items: shotsOf(TODAY, type) },
    ...(AFTER ? [{ title: `Astra after: ${type}`, items: shotsOf(AFTER, type) }] : []),
  ].filter((g) => g.items.length).map((g) => ({ ...g, title: g.items[0].size ? `${g.title}, Ultra, ${[...new Set(g.items.map((i) => i.size))].join('; ')}` : g.title }));
  const parts = [];
  let y = 0;
  for (const g of groups) {
    parts.push({ input: Buffer.from(`<svg width="${COLS * TW}" height="${BAR}"><rect width="100%" height="100%" fill="#14181f"/><text x="12" y="30" font-size="22" fill="#f2f2f2" font-family="sans-serif">${esc(g.title)} (${g.items.length})</text></svg>`), top: y, left: 0 });
    y += BAR;
    const tiles = await Promise.all(g.items.map(tile));
    tiles.forEach((t, i) => parts.push({ input: t, top: y + Math.floor(i / COLS) * TH, left: (i % COLS) * TW }));
    y += Math.ceil(tiles.length / COLS) * TH + 8;
  }
  if (!parts.length) return null;
  const file = join(OUT, `${type.replace(/\s+/g, '-')}.jpg`);
  await sharp({ create: { width: COLS * TW, height: y, channels: 3, background: '#000' } }).composite(parts).jpeg({ quality: 72 }).toFile(file);
  return file;
}

mkdirSync(OUT, { recursive: true });
const types = arg('types') ? arg('types').split(',') : ['temperate', 'forest', 'jungle', 'grassland', 'desert', 'tundra', 'ice', 'ocean', 'mountain', 'volcanic', 'barren', 'gas giant'];
for (const t of types) {
  const f = await sheet(t);
  if (f) console.log(f);
}
