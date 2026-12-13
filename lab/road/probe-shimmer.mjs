// The shimmer, measured: what crawls as you walk. A place opened, the world
// stopped (fast(0): no wind, no stride), then SHOTS pictures, each with the
// camera moved a fraction of a pixel (the runtime's gfx.jitter, lib/three/
// jitter.js). A surface drawn within what a pixel can hold barely changes
// under that; one finer than a pixel (a procedural grain, a cut-out's edge,
// a relief that sparkles) changes a lot, and that is the flicker seen in
// motion, which probe-grain.mjs, standing still, cannot see. Each pixel's
// spread over the shots, as a heat map, its mean and the share of pixels
// over a threshold, by band of the picture.
//   node lab/road/probe-shimmer.mjs stage:metres out [quality]
// (SHOTS=8, SETTLE=20000 ms for the kits to come in, TAG=name for the files,
// EXTRA=&gpu=webgl and the like; GPU=webgpu as common.mjs has it)
import { createRequire } from 'node:module';
import { browser, open } from './common.mjs';
const sharp = createRequire(import.meta.url)('sharp');
const at = process.argv[2] ?? 'hobbiton:40';
const out = process.argv[3] ?? '/tmp';
const quality = process.argv[4] ?? 'high';
const SHOTS = Number(process.env.SHOTS ?? 8);
const b = await browser();
const { page, errors } = await open(b, `/middle-earth/road?at=${at}${process.env.EXTRA ?? ''}`, { quality });
await page.evaluate(() => window.__ROAD__.world.setAuto(false));
await page.waitForFunction(() => { const sc = window.__ROAD__.world.scene; return !sc.children.some((c) => /^road:/.test(c.name) && c.children.length === 0 && c.type === 'Group'); }, null, { timeout: 240000, polling: 1000 }).catch(() => {});
await page.waitForTimeout(Number(process.env.SETTLE ?? 20000));
await page.evaluate(() => window.__ROAD__.fast(0));
const drawn = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const shots = [];
for (let i = 0; i < SHOTS; i++) {
  await page.evaluate((k) => window.__RUNTIME__.gfx.jitter(k), i);
  await drawn();
  shots.push(await page.screenshot({ timeout: 240000 }));
}
await page.evaluate(() => window.__RUNTIME__.gfx.jitter(null));
const raws = await Promise.all(shots.map((s) => sharp(s).removeAlpha().raw().toBuffer({ resolveWithObject: true })));
const { width: w, height: h } = raws[0].info;
// each pixel's spread: the standard deviation of its luma over the shots
const heat = new Float32Array(w * h);
for (let i = 0; i < w * h; i++) {
  let sum = 0;
  let sq = 0;
  for (const r of raws) {
    const v = 0.2126 * r.data[i * 3] + 0.7152 * r.data[i * 3 + 1] + 0.0722 * r.data[i * 3 + 2];
    sum += v;
    sq += v * v;
  }
  const mean = sum / raws.length;
  heat[i] = Math.sqrt(Math.max(0, sq / raws.length - mean * mean));
}
// (the HUD's top 80 px and its foot left out)
const y0 = 80;
const y1 = Math.round(h * 0.8);
let sum = 0;
let n = 0;
let hot = 0;
const bands = { top: [0, 0], mid: [0, 0], low: [0, 0] };
for (let y = y0; y < y1; y++)
  for (let x = 0; x < w; x++) {
    const v = heat[y * w + x];
    sum += v;
    n++;
    if (v > 8) hot++;
    const band = y < y0 + (y1 - y0) / 3 ? 'top' : y < y0 + (2 * (y1 - y0)) / 3 ? 'mid' : 'low';
    bands[band][0] += v;
    bands[band][1]++;
  }
const png = Buffer.alloc(w * h * 3);
for (let i = 0; i < w * h; i++) {
  const v = Math.min(255, heat[i] * 12);
  png[i * 3] = v;
  png[i * 3 + 1] = v * 0.4;
  png[i * 3 + 2] = 255 - v;
}
const name = `${at.replace(':', '-')}-${quality}-${process.env.GPU ?? 'webgl'}${process.env.TAG ? `-${process.env.TAG}` : ''}`;
await sharp(png, { raw: { width: w, height: h, channels: 3 } }).png().toFile(`${out}/shimmer-${name}.png`);
await sharp(shots[0]).toFile(`${out}/shimmer-frame-${name}.png`);
const backend = await page.evaluate(() => window.__RUNTIME__?.gfx?.backend ?? null);
console.log(JSON.stringify({ at, quality, mean: +(sum / n).toFixed(2), hot: +((hot / n) * 100).toFixed(2), bands: Object.fromEntries(Object.entries(bands).map(([k, [s, c]]) => [k, +(s / c).toFixed(2)])), backend, errors: errors.slice(0, 2) }));
await b.close();
