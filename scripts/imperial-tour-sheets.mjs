// The Star Destroyer tour's picture sheets, made from scripts/imperial-tour-check.mjs's shots: one sheet a
// group, titled, its views in a grid each with its name, never two groups on one sheet (the owner's rule
// for evidence: reference, old and new apart, many angles). A group is one run's tag and level
// (`report-<level>-<tag>.json`), and the reference is a picture given by --reference.
//
//   node scripts/imperial-tour-sheets.mjs [--from lab/imperial] [--out <dir>] [--reference <jpg> --reference-title "<words>"]
//     [--width 1920] [--columns 2]
//
// Each sheet is a JPEG under 1 MB (docs/health/RULES.md, “Evidence is pictures on the bucket”: a binary
// over that goes to the bucket), its name `sheet-<tag>-<level>.jpg` (the Force check's, `sheet-force-<level>.jpg`).
import { readdir, readFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const from = resolve(ROOT, String(args.from ?? 'lab/imperial'));
const out = resolve(ROOT, String(args.out ?? from));
const width = Number(args.width ?? 1920);
const columns = Number(args.columns ?? 2);
await mkdir(out, { recursive: true });

const NAMES = { old: 'Before (main)', new: 'After' };
const LEVELS = { ultra: 'Ultra', high: 'High', mid: 'Mid', low: 'Low' };
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const bar = (text, w, h, size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0b0d10"/><text x="24" y="${Math.round(h * 0.68)}" font-family="sans-serif" font-size="${size}" fill="#e8ecf0">${escape(text)}</text></svg>`);

async function sheet(title, tiles, name) {
  const pad = 12;
  const tw = Math.floor((width - pad * (columns + 1)) / columns);
  const th = Math.round((tw * 9) / 16);
  const label = 34;
  const head = 72;
  const rows = Math.ceil(tiles.length / columns);
  const height = head + rows * (th + label + pad) + pad;
  const layers = [{ input: bar(title, width, head, 30), top: 0, left: 0 }];
  for (let i = 0; i < tiles.length; i++) {
    const x = pad + (i % columns) * (tw + pad);
    const y = head + pad + Math.floor(i / columns) * (th + label + pad);
    layers.push({ input: await sharp(tiles[i].file).resize(tw, th, { fit: 'cover' }).toBuffer(), top: y, left: x });
    layers.push({ input: bar(tiles[i].label, tw, label, 18), top: y + th, left: x });
  }
  let quality = 84;
  let buf;
  do {
    buf = await sharp({ create: { width, height, channels: 3, background: '#0b0d10' } }).composite(layers).jpeg({ quality, mozjpeg: true }).toBuffer();
    quality -= 6;
  } while (buf.length > 980_000 && quality > 40);
  await sharp(buf).toFile(join(out, name));
  console.log(`${name}: ${tiles.length} views, ${Math.round(buf.length / 1024)} KB`);
}

if (args.reference) await sheet(String(args['reference-title'] ?? 'Reference'), [{ file: resolve(ROOT, String(args.reference)), label: String(args['reference-title'] ?? 'Reference') }], 'sheet-reference.jpg');
for (const file of (await readdir(from)).filter((f) => /^report-.*\.json$/.test(f)).sort()) {
  const { quality, tag, rows } = JSON.parse(await readFile(join(from, file), 'utf8'));
  if (!rows?.length) continue;
  // the Force check's report (scripts/imperial-force-check.mjs): a row a power, the grip's throw beside it
  if (rows[0].name && !rows[0].room) {
    const tiles = rows.flatMap((r) => {
      const said = r.ok ? `spent ${r.meter[0] - r.meter[1]}, moved up to ${r.most} m` : `refused: ${r.why}`;
      const one = { file: join(from, r.shot), label: `${r.name[0].toUpperCase()}${r.name.slice(1)} · ${said}` };
      return r.thrown ? [one, { file: join(from, `grip-throw-${quality}.jpg`), label: 'Grip · thrown (G again)' }] : [one];
    });
    await sheet(`Star Destroyer tour · The Force, mid-effect · ${LEVELS[quality] ?? quality}`, tiles, `sheet-force-${quality}.jpg`);
    continue;
  }
  const tiles = rows.map((r) => ({ file: join(from, r.shot), label: `${r.room[0].toUpperCase()}${r.room.slice(1)} · ${r.view}${r.calls ? ` · ${r.calls} calls, ${Math.round(r.triangles / 1000)}k triangles` : ''}` }));
  await sheet(`Star Destroyer tour · ${NAMES[tag] ?? tag} · ${LEVELS[quality] ?? quality}`, tiles, `sheet-${tag}-${quality}.jpg`);
}
