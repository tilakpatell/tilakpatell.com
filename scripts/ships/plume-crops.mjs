// 100% crops of the engines in the pictures scripts/engine-shots.mjs leaves with EACH=1: for each picture, a
// window at the picture's own pixels round its engines (the brightest share of it, where the bells and the
// plume are), and one sheet a ship and view with its states side by side. A sheet of whole frames shrinks a
// bell to a few pixels; a judge looks at these.
//   node scripts/ships/plume-crops.mjs <dir of EACH pictures> [out dir]
//   CROP=1280x720 (the window), VIEWS=close,quarter,side (which views), STATES=idle,cruise,boost
// It writes <out>/<ship>-<mode>-<view>-<level>.jpg (the states across, each at 100%).
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/ships/plume-crops.mjs <dir> [out]');
const out = process.argv[3] ?? join(dir, 'crops');
mkdirSync(out, { recursive: true });
const [CW, CH] = (process.env.CROP ?? '1280x720').split('x').map(Number);
const views = (process.env.VIEWS ?? 'close,quarter,side').split(',');
const states = (process.env.STATES ?? 'idle,cruise,boost').split(',');

// the window's centre: the middle of the picture's brightest pixels (its top 0.2% by luminance, read at a
// sixteenth of its size), so the window sits on the bells whichever way the ship is turned
async function centreOf(file) {
  const img = sharp(file);
  const { width, height } = await img.metadata();
  const s = 16;
  const w = Math.max(1, Math.round(width / s));
  const h = Math.max(1, Math.round(height / s));
  const { data } = await img.clone().resize(w, h, { kernel: 'cubic' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  const sorted = [...lum].sort((a, b) => b - a);
  const cut = Math.max(8, sorted[Math.floor(sorted.length * 0.002)] ?? 0);
  let x = 0;
  let y = 0;
  let n = 0;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (lum[j * w + i] >= cut) {
        x += i;
        y += j;
        n++;
      }
  return n ? { x: ((x / n + 0.5) * width) / w, y: ((y / n + 0.5) * height) / h, width, height } : { x: width / 2, y: height / 2, width, height };
}

async function crop(file, at) {
  const left = Math.round(Math.max(0, Math.min(at.width - CW, at.x - CW / 2)));
  const top = Math.round(Math.max(0, Math.min(at.height - CH, at.y - CH / 2)));
  return sharp(file).extract({ left, top, width: Math.min(CW, at.width), height: Math.min(CH, at.height) }).removeAlpha().png().toBuffer();
}

// <label>-<kind>-<mode>-<view>-<state>-<level>.png
const files = readdirSync(dir).filter((f) => f.endsWith('.png'));
const groups = new Map();
for (const f of files) {
  const m = f.replace(/\.png$/, '').split('-');
  if (m.length < 6) continue;
  const [, kind, mode, view, state, level] = m;
  if (!views.includes(view) || !states.includes(state)) continue;
  const key = `${kind}-${mode}-${view}-${level}`;
  if (!groups.has(key)) groups.set(key, {});
  groups.get(key)[state] = join(dir, f);
}
for (const [key, byState] of groups) {
  // one window for the group, from its brightest state, so the states line up pixel for pixel
  const bright = byState.boost ?? byState.cruise ?? Object.values(byState)[0];
  const at = await centreOf(bright);
  const tiles = [];
  for (const s of states) if (byState[s]) tiles.push({ input: await crop(byState[s], at), left: tiles.length * CW, top: 0 });
  await sharp({ create: { width: CW * tiles.length, height: CH, channels: 3, background: '#000' } })
    .composite(tiles)
    .jpeg({ quality: 92 })
    .toFile(join(out, `${key}.jpg`));
  console.log(`${key}: ${tiles.length} states at 100%`);
}
