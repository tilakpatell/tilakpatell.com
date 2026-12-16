/* global window, document */
// The hull's weathering, shot for a sheet: NASA's photographs of the ISS and Mir (the reference), the
// built station before it was weathered (old: every hull material's grime at nought, which is main's
// hull before HullMaterial) and as it is (new), from the same cameras under the same sun, in
// scripts/preview/station-kit.html, which draws the map's own picture in space.
//
//   node scripts/station-grime-shots.mjs [--only refs,stills,film] [--levels ultra,low]
//     [--out docs/superpowers/evidence/space-exteriors] [--film scripts/.cache/station-grime-orbit.mp4]
//     [--port 5334] [--model st-sw-mining]
//
// Every frame is drawn at 3,840 × 2,160 from a desktop view, and the capture fails when the scene's own
// target or the canvas is smaller (the preview's info(): `target`, `buffer`). Nothing is enlarged and
// nothing is shrunk: a frame is the canvas's own pixels, saved as a JPEG whose quality (never its size)
// comes down until the file is under the megabyte a file under docs/ may be (scripts/health/doc-binaries.mjs).
// A photograph keeps its own resolution the same way.
//
//   refs    the photographs, fetched from images-assets.nasa.gov into <out>/grime-ref-<id>.jpg
//   stills  <out>/grime-<view>-<level>-<old|new>.jpg for each view below
//   film    a slow orbit of the station through its own shadow, stepped a frame at a time at a fixed
//           step (FILM.fps), each frame the canvas's pixels piped to ffmpeg as H.264, BT.709, and
//           read back with ffprobe. Never a screen recording: this machine may draw in software.
//
// The numbers beside the pictures are in <out>/grime-numbers.json: for each frame, of the pixels that
// are hull (the same camera drawn again with no sky, what is not black), the mean and spread of their
// luma, how warm they are (red over blue), how much is clipped white or lost to black, and `texture`:
// the spread of luma inside 32-pixel blocks, the median block's, which is what a clean model lacks. A
// photograph has no such mask: its numbers are of what is brighter than REF_LEAST of 255, which leaves out
// its sky and its deepest shade (and, in two of the four, takes in a little of the Earth or a suit).
//
// Headless Chromium draws in software where there is no graphics chip: a frame takes most of a minute,
// and no time read here says anything of a chip.
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const only = String(args.only ?? 'refs,stills,film').split(',');
const levels = String(args.levels ?? 'ultra,low').split(',');
const out = resolve(ROOT, String(args.out ?? 'docs/superpowers/evidence/space-exteriors'));
const filmPath = resolve(ROOT, String(args.film ?? 'scripts/.cache/station-grime-orbit.mp4'));
const port = Number(args.port ?? 5334);
const model = String(args.model ?? 'st-sw-mining');

export const SIZE = [3840, 2160];
export const LIMIT = 1_000_000; // (bytes: under scripts/health/doc-binaries.mjs's megabyte)
// The cameras (the preview's view(): az and el in degrees round the station, dist in its sizes, sun where the
// star is, look the point looked at). `low`: shot at Low too, beside Ultra.
export const VIEWS = [
  { id: 'whole-hard-sun', title: 'the whole station under a hard sun, half of it in its own shade', view: { az: 200, el: 18, dist: 1.3, sun: [150, 50] }, low: true },
  { id: 'whole-front', title: 'the whole station from off its hangar mouth', view: { az: 30, el: 14, dist: 1.35, sun: [60, 35] } },
  { id: 'roof', title: 'the hangar roof and the hub, the mast’s shadow across them', view: { az: 30, el: 14, dist: 0.45, sun: [60, 35], look: [0.1, 0.02, 0.2] } },
  { id: 'roof-low-sun', title: 'the roof with the sun low ahead: the plating’s sheen', view: { az: 30, el: 10, dist: 0.16, sun: [200, 12], look: [0.12, 0.05, 0.3] }, low: true },
  { id: 'panel', title: 'a roof panel close, the plating at its true scale', view: { az: 20, el: 38, dist: 0.07, sun: [75, 30], look: [0.1, 0.045, 0.3] } },
  { id: 'wall', title: 'the ring’s outer wall close, where runs and soot gather', view: { az: 150, el: 4, dist: 0.6, sun: [120, 28], look: [0.2, 0, 0.25] } },
];
export const FILM = { fps: 30, seconds: 6, from: 95, to: 275, el: 16, dist: 1.25, sun: [150, 40] };
export const REF_LEAST = 32;
export const REFS = [
  { id: 's89e5165', title: 'Mir from Endeavour on approach, STS-89, 24 January 1998' },
  { id: 'iss054e027048', title: 'a spacewalk outside Zvezda, the ISS, 2 February 2018' },
  { id: 'iss032e021028', title: 'a spacewalk on the ISS’s Russian segment, 20 August 2012' },
  { id: 's131e011058', title: 'the ISS whole from Discovery, STS-131, 17 April 2010' },
];

// ── the numbers ──
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// (px: RGB bytes; `mask`: the same camera with no sky, where what is not black is hull; none: all that is not black)
export function numbersOf(px, w, h, mask = px, least = 6) {
  let n = 0;
  let sum = 0;
  let sq = 0;
  let red = 0;
  let blue = 0;
  let white = 0;
  let black = 0;
  const B = 32;
  const blocks = [];
  for (let by = 0; by + B <= h; by += B) {
    for (let bx = 0; bx + B <= w; bx += B) {
      let bn = 0;
      let bs = 0;
      let bq = 0;
      for (let y = by; y < by + B; y++) {
        for (let x = bx; x < bx + B; x++) {
          const k = (y * w + x) * 3;
          if (luma(mask[k], mask[k + 1], mask[k + 2]) <= least) continue;
          const l = luma(px[k], px[k + 1], px[k + 2]);
          bn++;
          bs += l;
          bq += l * l;
          red += px[k];
          blue += px[k + 2];
          if (l >= 250) white++;
          if (l <= 8) black++;
        }
      }
      n += bn;
      sum += bs;
      sq += bq;
      // (a block that is all hull: its own spread, the surface's texture with no edge of the thing in it)
      if (bn === B * B) blocks.push(Math.sqrt(Math.max(0, bq / bn - (bs / bn) ** 2)));
    }
  }
  if (!n) return { share: 0 };
  blocks.sort((a, b) => a - b);
  const mean = sum / n;
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    share: r2(n / (Math.floor(w / B) * Math.floor(h / B) * B * B)),
    mean: r2(mean),
    spread: r2(Math.sqrt(Math.max(0, sq / n - mean * mean))),
    warmth: r2(red / Math.max(1, blue)),
    white: r2((100 * white) / n),
    black: r2((100 * black) / n),
    texture: r2(blocks.length ? blocks[Math.floor(blocks.length / 2)] : 0),
  };
}

// a picture's own pixels as a JPEG under LIMIT: the quality comes down, never the size
export async function saveUnder(png, file, { w, h }) {
  for (const quality of [92, 88, 84, 80, 76, 72, 68, 64, 60]) {
    const jpg = await sharp(png).jpeg({ quality, chromaSubsampling: quality >= 88 ? '4:4:4' : '4:2:0', mozjpeg: true }).toBuffer();
    if (jpg.length <= LIMIT) {
      const meta = await sharp(jpg).metadata();
      if (meta.width !== w || meta.height !== h) throw new Error(`${file}: saved at ${meta.width} × ${meta.height}, not ${w} × ${h}`);
      await writeFile(file, jpg);
      return { bytes: jpg.length, quality };
    }
  }
  throw new Error(`${file}: over ${LIMIT} bytes at every quality tried`);
}

export const rgbOf = async (png) => {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: data, w: info.width, h: info.height };
};

async function refs(numbers) {
  for (const ref of REFS) {
    const url = `https://images-assets.nasa.gov/image/${ref.id}/${ref.id}~orig.jpg`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const orig = Buffer.from(await res.arrayBuffer());
    const { px, w, h } = await rgbOf(orig);
    const file = `grime-ref-${ref.id}.jpg`;
    // (its own file where that is under the limit; else its own pixels at a lower quality)
    let saved = { bytes: orig.length, quality: 'as fetched' };
    if (orig.length <= LIMIT) await writeFile(join(out, file), orig);
    else saved = await saveUnder(orig, join(out, file), { w, h });
    numbers[file] = { kind: 'reference', title: ref.title, source: url, size: [w, h], ...saved, ...numbersOf(px, w, h, px, REF_LEAST) };
    console.log(file, w, '×', h, saved.bytes, 'bytes');
  }
}

// the canvas's own pixels (the drawing buffer kept: the preview's preserveDrawingBuffer), as a PNG
const canvasPng = async (page) => Buffer.from((await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))).split(',')[1], 'base64');

export async function open(browser, query, at = port) {
  const page = await browser.newPage({ viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 600)));
  page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.error('[console]', m.text().slice(0, 600)));
  await page.goto(`http://127.0.0.1:${at}/scripts/preview/station-kit.html?${query}&w=${SIZE[0]}&h=${SIZE[1]}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 600000 });
  await page.waitForTimeout(3000); // (the maps' last uploads)
  return page;
}

// one view drawn, and held to its size: the scene's own target and the canvas, both 3,840 × 2,160
export async function draw(page, view) {
  // (twice: the first draw of a view compiles and uploads, the second is the picture)
  const info = await page.evaluate((v) => (window.__kit.view(v), window.__kit.view(v), window.__kit.info()), view);
  for (const key of ['target', 'buffer']) if (info[key][0] < SIZE[0] || info[key][1] < SIZE[1]) throw new Error(`the ${key} is ${info[key].join(' × ')}, under ${SIZE.join(' × ')}`);
  const png = await canvasPng(page);
  const meta = await sharp(png).metadata();
  if (meta.width !== SIZE[0] || meta.height !== SIZE[1]) throw new Error(`the frame is ${meta.width} × ${meta.height}, not ${SIZE.join(' × ')}`);
  return { png, info };
}

async function stills(browser, numbers) {
  for (const level of levels) {
    for (const [tag, grime] of [['old', '&grime=0'], ['new', '']]) {
      const page = await open(browser, `model=${model}&level=${level}${grime}`);
      for (const v of VIEWS) {
        if (level !== 'ultra' && !v.low) continue;
        const t0 = Date.now();
        const { png, info } = await draw(page, v.view);
        // (the same camera with no sky: what is hull)
        await page.evaluate(() => window.__kit.sky(false));
        const hull = await rgbOf((await draw(page, v.view)).png);
        await page.evaluate(() => window.__kit.sky(true));
        const { px, w, h } = await rgbOf(png);
        const file = `grime-${v.id}-${level}-${tag}.jpg`;
        const saved = await saveUnder(png, join(out, file), { w, h });
        numbers[file] = { kind: tag, title: v.title, model, level, view: v.view, size: [w, h], target: info.target, buffer: info.buffer, shadow: info.shadow, ...saved, ...numbersOf(px, w, h, hull.px) };
        console.log(file, saved.bytes, 'bytes, quality', saved.quality, `${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(numbersOf(px, w, h, hull.px)));
      }
      await page.close();
    }
  }
}

const run = (cmd, argsOf, input = null) =>
  new Promise((done, fail) => {
    const p = spawn(cmd, argsOf, { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let so = '';
    let se = '';
    p.stdout.on('data', (d) => (so += d));
    p.stderr.on('data', (d) => (se = (se + d).slice(-4000)));
    p.on('error', fail);
    p.on('close', (code) => (code === 0 ? done(so) : fail(new Error(`${cmd} ${code}: ${se}`))));
    if (input) input(p.stdin);
  });

async function film(browser, numbers) {
  await mkdir(dirname(filmPath), { recursive: true });
  const page = await open(browser, `model=${model}&level=ultra`);
  const frames = FILM.fps * FILM.seconds;
  const t0 = Date.now();
  // (H.264 from the frames' own pixels, tagged and converted as BT.709, 4:2:0 so any player takes it)
  const ff = ['-y', '-f', 'image2pipe', '-framerate', String(FILM.fps), '-c:v', 'png', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', filmPath];
  await run('ffmpeg', ff, async (stdin) => {
    for (let i = 0; i < frames; i++) {
      // (a fixed step: frame i is the orbit at i / fps seconds, however long it took to draw)
      const az = FILM.from + ((FILM.to - FILM.from) * i) / (frames - 1);
      const { png } = await draw(page, { az, el: FILM.el, dist: FILM.dist, sun: FILM.sun });
      if (!stdin.write(png)) await new Promise((r) => stdin.once('drain', r));
      if (i % 10 === 0) console.log(`film: frame ${i + 1} of ${frames}, ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    stdin.end();
  });
  await page.close();
  const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,profile,width,height,pix_fmt,color_space,color_primaries,color_transfer,color_range,r_frame_rate,nb_read_frames,bit_rate', '-of', 'json', filmPath])).streams[0];
  const want = { codec_name: 'h264', width: SIZE[0], height: SIZE[1], color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709', nb_read_frames: String(frames) };
  for (const [k, v] of Object.entries(want)) if (probe[k] !== v) throw new Error(`the film's ${k} is ${probe[k]}, not ${v}`);
  numbers['station-grime-orbit.mp4'] = { kind: 'film', model, level: 'ultra', ...FILM, frames, bytes: (await stat(filmPath)).size, ...probe };
  console.log('film:', filmPath, JSON.stringify(probe));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(out, { recursive: true });
  const numbersFile = join(out, 'grime-numbers.json');
  const numbers = await readFile(numbersFile, 'utf8').then(JSON.parse, () => ({}));
  if (only.includes('refs')) await refs(numbers);
  if (only.includes('stills') || only.includes('film')) {
    const { createServer } = await import('vite');
    const server = await createServer({ root: ROOT, server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
    await server.listen();
    const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
    try {
      if (only.includes('stills')) await stills(browser, numbers);
      if (only.includes('film')) await film(browser, numbers);
    } finally {
      await browser.close();
      await server.close();
    }
  }
  await writeFile(numbersFile, `${JSON.stringify(Object.fromEntries(Object.entries(numbers).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);
}
