// One picture sheet of the home belt's two rock views, read top to bottom:
// the reference, then the old revision and the new, each on Ultra and then on
// Low, the same camera captions in every group (never side by side). The
// frames are universe-check.mjs's own shots:
//
//   node scripts/universe-check.mjs --quality ultra --poses belt-rock,belt-boulder --out <dir>/old-ultra   (and low, old and new)
//   node scripts/belt-sheet.mjs --shots <dir> --old <sha> --new <sha> --ref <jpg>[:top:height] --out <sheet.jpg>
//
// <dir> holds old-ultra, old-low, new-ultra and new-low; --ref is a picture of
// the reference views (optionally only `height` pixels of it from `top`).
// sharp draws the sheet; its text is an SVG of the sheet's own.
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

const W = 676;
const PAD = 16;
const FRAME_W = W - 2 * PAD;
const FRAME_H = Math.round((FRAME_W * 9) / 16);
const CAPTION = 30;
const VIEWS = [
  ['belt-rock', 'Rock · the third largest plain rock'],
  ['belt-boulder', 'Boulder · the third largest boulder'],
];
const BG = '#0f1620';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
for (const k of ['shots', 'old', 'new', 'ref', 'out']) if (!args[k]) throw new Error(`--${k} is needed`);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><style>text{font-family:DejaVu Sans,sans-serif}</style>${body}</svg>`);

function header(title, lines) {
  const h = 70 + lines.length * 20;
  const body = [
    `<rect x="${PAD}" y="18" width="18" height="2" fill="#6fd3c0"/><text x="${PAD + 26}" y="23" font-size="11" fill="#9fb0c0" letter-spacing="1">UNIVERSE / DEC 2026</text>`,
    `<text x="${W - PAD}" y="23" font-size="11" fill="#6fd3c0" text-anchor="end">software GL / belt</text>`,
    `<text x="${PAD}" y="56" font-size="24" font-weight="bold" fill="#f2f4f6">${esc(title)}</text>`,
    ...lines.map((l, i) => `<text x="${PAD}" y="${82 + i * 20}" font-size="13" fill="#aeb9c4">${esc(l)}</text>`),
  ];
  return { h, svg: text(W, h, body.join('')) };
}

function group(label, source, colour) {
  const h = 44;
  return { h, svg: text(W, h, `<rect x="${PAD}" y="10" width="${FRAME_W}" height="1" fill="${colour}"/><text x="${PAD}" y="34" font-size="15" font-weight="bold" fill="${colour}">${esc(label)}</text><text x="${W - PAD}" y="34" font-size="12" fill="${colour}" text-anchor="end" font-family="DejaVu Sans Mono">${esc(source)}</text>`) };
}

function caption(n, words) {
  return text(FRAME_W, CAPTION, `<rect width="${FRAME_W}" height="${CAPTION}" fill="#17222e"/><text x="10" y="20" font-size="12" fill="#e6b26a">${String(n).padStart(2, '0')}</text><text x="36" y="20" font-size="12" fill="#dfe5ea">${esc(words)}</text>`);
}

const parts = [];
let y = 0;
const put = (input, h, left = 0) => {
  parts.push({ input, top: y, left });
  y += h;
};

const head = header('The belt’s rocks, turning', ['Two rocks from the same pose, before and after each rock turns', 'about its own axis. Read the lit faces and the colour on both levels.']);
put(head.svg, head.h);

const g = group('REFERENCE', 'NASA photographs', '#c8d2dc');
put(g.svg, g.h);
const [refPath, top, height] = args.ref.split(':');
let ref = sharp(resolve(refPath));
if (top) {
  const m = await ref.metadata();
  ref = sharp(resolve(refPath)).extract({ left: 0, top: Number(top), width: m.width, height: Number(height) });
}
const refBuf = await ref.resize({ width: W }).toBuffer();
const refH = (await sharp(refBuf).metadata()).height;
put(refBuf, refH);

for (const [side, sha, colour] of [['old', args.old, '#e6b26a'], ['new', args.new, '#6fd3c0']]) {
  for (const level of ['ultra', 'low']) {
    const gg = group(`${side.toUpperCase()} / ${level.toUpperCase()}`, sha.slice(0, 9), colour);
    put(gg.svg, gg.h);
    let n = 1;
    for (const [pose, words] of VIEWS) {
      const frame = await sharp(join(resolve(args.shots), `${side}-${level}`, `${pose}.webp`)).resize(FRAME_W, FRAME_H).toBuffer();
      y += 6;
      put(frame, FRAME_H, PAD);
      put(caption(n++, words), CAPTION + 10, PAD);
    }
  }
}
const foot = text(W, 40, `<text x="${PAD}" y="26" font-size="11" fill="#7f8c99">TILAKPATELL.COM</text><text x="${W - PAD}" y="26" font-size="11" fill="#7f8c99" text-anchor="end">8 frames · 1280 × 720 · Chromium SwiftShader</text>`);
put(foot, 40);

await mkdir(dirname(resolve(args.out)), { recursive: true });
await sharp({ create: { width: W, height: y, channels: 3, background: BG } })
  .composite(parts)
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(resolve(args.out));
console.log(`${args.out}: ${W} × ${y}`);
