import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const sharp = require('sharp');
const [out, ...files] = process.argv.slice(2);
const w = 320, h = 180, cols = 4;
const tiles = await Promise.all(files.map((f) => sharp(f).resize(w, h).toBuffer()));
const rows = Math.ceil(tiles.length / cols);
await sharp({ create: { width: w * cols, height: h * rows, channels: 3, background: '#000' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * w, top: Math.floor(i / cols) * h }))).jpeg().toFile(out);
