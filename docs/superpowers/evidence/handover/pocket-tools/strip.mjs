import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const sharp = require('sharp');
const [out, ...files] = process.argv.slice(2);
const w = 640, h = 360;
const tiles = await Promise.all(files.map((f) => sharp(f).resize(w, h).toBuffer()));
await sharp({ create: { width: w * tiles.length, height: h, channels: 3, background: '#000' } }).composite(tiles.map((t, i) => ({ input: t, left: i * w, top: 0 }))).webp({ quality: 80 }).toFile(out);
