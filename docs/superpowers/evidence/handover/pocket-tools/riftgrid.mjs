import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const sharp = require('sharp');
const D = '/tmp/claude-0/s/170352604307/scratchpad/riftsheet';
const views = ['map-rift-far', 'map-rift', 'map-rift-side', 'map-rift-close'];
const rows = [['high', 'old', 'High, before (main)'], ['high', 'new', 'High, after (#2520)'], ['low', 'old', 'Low, before (main)'], ['low', 'new', 'Low, after (#2520)']];
const w = 480, h = 270, lab = 28;
const comp = [];
for (const [r, [q, tag, title]] of rows.entries()) {
  const top = r * (h + lab);
  comp.push({ input: Buffer.from(`<svg width="${w * 4}" height="${lab}"><rect width="100%" height="100%" fill="#111"/><text x="10" y="20" font-family="sans-serif" font-size="18" fill="#fff">${title} · far, standard, side, close</text></svg>`), left: 0, top });
  for (const [c, v] of views.entries()) {
    const f = q === 'high' ? `${D}/high/${v}-${tag}.jpg` : `${D}/low/${v}-low-${tag}.jpg`;
    comp.push({ input: await sharp(f).resize(w, h).toBuffer(), left: c * w, top: top + lab });
  }
}
await sharp({ create: { width: w * 4, height: (h + lab) * 4, channels: 3, background: '#000' } }).composite(comp).jpeg({ quality: 82 }).toFile(`${D}/map-rift-2520-sheet.jpg`);
