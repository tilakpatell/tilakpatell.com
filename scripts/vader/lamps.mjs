/* global window */
// Darth Vader’s lamps, put back in his paint. bake.py deepens the suit’s
// blacks by how dark the map is round a texel, and a lamp is a few bright
// texels in a black box: the chest box’s blue and dim red buttons and the
// belt’s green lamps came out at a third of their light, where the game’s
// own map has them lit (docs/assets/vader-paint.md). This reads the game’s
// map from his file and lays its coloured texels back over the paint’s
// colour maps, 8,192 and 4,096; small-cuts.mjs then makes the small cuts
// from the 4,096 one.
//
//   VITE_ASSET_BASE=https://assets.tilakpatell.com node scripts/vader/lamps.mjs [--dir public/models/galaxy/paint/vader] [--look <dir>] [--port 5294]
//
// A lamp is a patch of the game’s map with colour in it (the suit is black,
// grey and silver, none of which has): the mask is that colour’s strength,
// lone texels of fringe dropped and a lamp’s edge softened by a texel. Outside
// the mask not a texel changes value; the file is written again at the
// bake’s quality. --look writes the game’s map and the mask as pictures and
// changes nothing.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { parseArgs } from "../lib/args.mjs";
import {
  adapterFor,
  angleFor,
  findChromium,
  launchArgs,
} from "../lib/chromium.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = parseArgs(process.argv.slice(2));
const dir = resolve(
  ROOT,
  String(args.dir ?? "public/models/galaxy/paint/vader"),
);
const port = Number(args.port ?? 5294);
const look = args.look ? resolve(ROOT, String(args.look)) : null;
const CUTS = { 8192: "8k", 4096: "4k" };
const QUALITY = 96; // (over bake.py’s 93: the map is written a second time, and at this it is 53.6 dB from the first outside the lamps, at the first’s size)
// how much colour makes a lamp: a texel’s brightest channel over its dullest, of 255. The suit has none (four
// texels in five are under 4, and its compressed map’s fringes reach 8 or so); a dim lamp’s glow starts at 12.
const CHROMA = { from: 10, to: 22 };
const PURE = { from: 0.45, to: 0.7 };
// (a fringe is a texel or two and a lamp is a patch: what is left of a texel after a blur this wide says which)
const PATCH = { blur: 2, from: 0.35, to: 0.6, edge: 1 };

// the game’s own colour map of the lamps’ material, the suit’s sheet, from his fullest file
async function ownMap() {
  const { createServer } = await import("vite");
  process.chdir(ROOT);
  const server = await createServer({
    root: ROOT,
    server: {
      host: "127.0.0.1",
      port,
      strictPort: true,
      hmr: false,
      watch: null,
    },
    logLevel: "error",
  });
  await server.listen();
  const browser = await chromium.launch({
    executablePath: findChromium(),
    args: launchArgs({
      angle: angleFor(),
      webgpu: false,
      adapter: adapterFor(),
      uncapped: false,
    }),
  });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 640, height: 360 },
    });
    await ctx.addInitScript(() =>
      window.localStorage.setItem("tp-quality", "ultra"),
    );
    const page = await ctx.newPage();
    await page.goto(
      `http://127.0.0.1:${port}/scripts/preview/crew-paint.html?kind=vader&tier=ultra&paint=0&dump=mat_beltEmGreen&w=320&h=360`,
    );
    await page.waitForFunction(() => window.__done, null, { timeout: 300000 });
    const url = await page.evaluate(() => window.__dump);
    if (!url)
      throw new Error(
        `no map came: ${await page.evaluate(() => window.__report?.error)}`,
      );
    return Buffer.from(url.split(",")[1], "base64");
  } finally {
    await browser.close();
    await server.close();
  }
}

const smooth = (v, a, b) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const png = await ownMap();
const own = sharp(png).removeAlpha();
const { width: side } = await own.metadata();
// the mask at the game’s own size: its colour, and a texel wider
const { data: raw } = await own
  .clone()
  .raw()
  .toBuffer({ resolveWithObject: true });
const mask = Buffer.alloc(side * side);
let lit = 0;
for (let i = 0; i < side * side; i++) {
  const r = raw[i * 3];
  const g = raw[i * 3 + 1];
  const b = raw[i * 3 + 2];
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b);
  const middle = r + g + b - most - least;
  // (a lamp is one colour, red, green or blue, its other two channels low together; the brass plate on the same
  // sheet has colour too, but red over green over blue in steps, and keeps the bake's shading)
  const pure = most > least ? (most - middle) / (most - least) : 0;
  const m =
    smooth(most - least, CHROMA.from, CHROMA.to) *
    smooth(pure, PURE.from, PURE.to);
  mask[i] = Math.round(m * 255);
  if (m > 0.5) lit++;
}
console.log(
  `  the game’s map ${side}, ${lit} texels of lamp (${((lit / (side * side)) * 100).toFixed(3)}%)`,
);
const gain = 1 / (PATCH.to - PATCH.from);
const wide = await sharp(mask, {
  raw: { width: side, height: side, channels: 1 },
})
  .blur(PATCH.blur)
  .linear(gain, -PATCH.from * gain * 255)
  .blur(PATCH.edge)
  .extractChannel(0) // (one channel out: a grey picture comes back as three)
  .raw()
  .toBuffer();

if (look) {
  await mkdir(look, { recursive: true });
  await writeFile(join(look, "own.png"), png);
  await sharp(wide, { raw: { width: side, height: side, channels: 1 } })
    .png()
    .toFile(join(look, "mask.png"));
  console.log(`  looked: ${look}`);
  process.exit(0);
}

for (const [size, cut] of Object.entries(CUTS)) {
  const S = Number(size);
  const file = join(dir, `body-color.${cut}.webp`);
  const { data: paint, info } = await sharp(file, { limitInputPixels: false })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const up = await own
    .clone()
    .resize(S, S, { kernel: "cubic" })
    .raw()
    .toBuffer();
  const m = await sharp(wide, {
    raw: { width: side, height: side, channels: 1 },
  })
    .resize(S, S, { kernel: "cubic" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  let changed = 0;
  for (let i = 0; i < S * S; i++) {
    const k = m[i] / 255;
    if (!k) continue;
    changed++;
    for (let c = 0; c < 3; c++)
      paint[i * 3 + c] = Math.round(
        paint[i * 3 + c] * (1 - k) + up[i * 3 + c] * k,
      );
  }
  await sharp(paint, {
    raw: { width: S, height: S, channels: info.channels },
    limitInputPixels: false,
  })
    .webp({ quality: QUALITY, effort: 6 })
    .toFile(file);
  console.log(
    `  body-color.${cut}.webp ${changed} texels (${((changed / (S * S)) * 100).toFixed(3)}%)`,
  );
}
