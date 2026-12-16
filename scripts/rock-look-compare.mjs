/* global window */
// The belt's hero rocks two ways, side by side: their surface as it is (the noise's cracks and grit over the baked
// maps) and from scratch (rock.js's regolith: craters at every scale, boulders, an all but even colour), the same rock
// in the same light: full phase, 60° and a boulder at 60° (scripts/lib/rock-views.mjs). One sheet, a row a view.
//
//   node scripts/rock-look-compare.mjs [--url http://127.0.0.1:5199] [--quality low] [--out lab/universe/rock-look]
//
// Needs a dev server (the look is a development key, tp-rock-look, heroRocks.js's ROCK_LOOK). Headless Chromium draws
// in software: the pictures are the picture's, the times say nothing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { ROCK_VIEWS, rockViewScript } from './lib/rock-views.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const base = arg('url', 'http://127.0.0.1:5199');
const quality = arg('quality', 'low');
const out = resolve(arg('out', `lab/universe/rock-look/${quality}`));
const VIEWS = (arg('views', 'belt-rock,belt-rock-p60,belt-boulder-p60')).split(',');
const LOOKS = ['current', 'regolith'];
const W = 960;
const H = 540;
mkdirSync(out, { recursive: true });
const exe = (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).flatMap((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).find(existsSync);

const shots = {};
for (const look of LOOKS) {
  const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.addInitScript((lk) => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-universe-ship', '"falcon"');
    localStorage.setItem('tp-rock-look', lk);
  }, look);
  const page = await ctx.newPage();
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
  // (the hero rocks worn: a close batch with its baked normal map)
  await page.waitForFunction(() => {
    let worn = false;
    window.__universeDebug.rockFields.find((f) => f.id === 'main-belt').field.group.traverse((o) => (worn ||= Boolean(o.material?.normalMap)));
    return worn;
  }, null, { timeout: 300000, polling: 500 });
  await page.addScriptTag({ content: rockViewScript() });
  for (const name of VIEWS) {
    await page.evaluate(async () => {
      window.__universe().pose('belt');
      await window.__universe().frames(3);
    });
    await page.evaluate((v) => window.__rockView(v), ROCK_VIEWS[name]);
    const png = await page.screenshot({ type: 'png' });
    writeFileSync(join(out, `${name}-${look}.png`), png);
    (shots[name] ??= {})[look] = png;
    console.log(look, name);
  }
  await browser.close();
}

// the sheet: a row a view, the two looks side by side, each labelled
const label = (text) => Buffer.from(`<svg width="${W}" height="44"><rect width="100%" height="100%" fill="black" fill-opacity="0.6"/><text x="16" y="30" font-family="sans-serif" font-size="24" fill="white">${text}</text></svg>`);
const tiles = [];
VIEWS.forEach((name, r) =>
  LOOKS.forEach((look, c) => {
    tiles.push({ input: shots[name][look], left: c * W, top: r * H });
    tiles.push({ input: label(`${name} · ${look === 'current' ? 'as it is (cracks and grit)' : 'from scratch (regolith: craters, boulders)'}`), left: c * W, top: r * H });
  }),
);
await sharp({ create: { width: W * LOOKS.length, height: H * VIEWS.length, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 88 }).toFile(join(out, 'sheet.jpg'));
console.log(join(out, 'sheet.jpg'));
