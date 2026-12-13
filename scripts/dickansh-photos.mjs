/* global window, document */
// His photos in Dickansh's world, looked at and counted: it seals a made-up
// museum with pictures drawn here (a flat colour with a number on it, no
// person's photo), opens the world, and takes a picture and the renderer's
// counts at the places that hang them: the menu's His trail, the gate and the
// island with the trail's pins, the friendship wall, the net centre's
// sticker, the mansion's frames up its stairs and in its rooms, and the
// Tiffin House's hall and kitchen, on foot.
//
//   node scripts/dickansh-photos.mjs [--tiers low,mid] [--none] [--shots <dir>] [--out <file.json>]
//
// --none seals the museum with no photos, so the frames show their stand-ins:
// the before to compare the counts with. It puts the real sealed.json and
// public/dickansh/sealed/ back when it ends, however it ends. With BASE unset
// it starts its own Vite (on 5198). Software GL: counts and pictures, not
// frame times.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiers = opt('tiers', 'low,mid').split(',');
const none = args.includes('--none');
const shots = opt('shots', null);
const out = opt('out', null);
const PORT = 5198;
const PASS = 'test pass';
let base = process.env.BASE;

// ── the made-up museum, its photos drawn here ──
const SEALED = 'src/components/dickansh/sealed.json';
const PHOTOS = 'public/dickansh/sealed';
const original = readFileSync(SEALED);
const kept = existsSync(PHOTOS) ? `${PHOTOS}.kept-${process.pid}` : null;
if (kept) renameSync(PHOTOS, kept);
const work = mkdtempSync(join(tmpdir(), 'dk-photos-'));
const restore = () => {
  writeFileSync(SEALED, original);
  rmSync(PHOTOS, { recursive: true, force: true });
  if (kept && existsSync(kept)) renameSync(kept, PHOTOS);
  rmSync(work, { recursive: true, force: true });
};
process.on('exit', restore);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));

const museum = {
  museum: 'The Measuring Museum',
  motto: 'Counted, not guessed',
  exhibits: ['glasses', 'snacks', 'reel'].map((prop, i) => ({ id: `ex${i}`, wing: 'The friends', title: `Exhibit ${i + 1}, the ${prop}`, blurb: 'A made-up plaque.', items: ['One thing'], prop })),
  doc: { title: 'The list', lines: [{ t: '1. A line', x: 0 }] },
  tribute: { title: 'For a friend', lines: ['A line', 'And another'], from: 'The measure' },
};
writeFileSync(join(work, 'museum.json'), JSON.stringify(museum));
const dir = join(work, 'photos');
mkdirSync(dir);
// ten pictures the shapes of the owner's: portraits, full length, a kitchen, a sticker, one cropped
const SHAPES = [
  ['portrait', 900, 1200, '#b33a3a'],
  ['portrait', 1000, 1250, '#3a6bb3'],
  ['portrait', 1200, 1200, '#3a9b5a'],
  ['standing', 700, 1400, '#8a3ab3'],
  ['standing', 650, 1400, '#b3803a'],
  ['standing', 800, 1400, '#3aa3a3'],
  ['kitchen', 1400, 1000, '#a35a2a'],
  ['portrait', 900, 1300, '#5a5a8a'],
  ['sticker', 800, 800, '#c04a8a'],
  ['wall', 1400, 900, '#4a8a3a'],
];
const captions = {};
for (const [i, [use, w, h, colour]] of SHAPES.entries()) {
  const n = i + 1;
  // the number where the focus is, a ring round it, so a cut face would show
  const fy = use === 'standing' ? 0.18 : 0.38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${colour}"/><circle cx="${w / 2}" cy="${h * fy}" r="${Math.min(w, h) * 0.16}" fill="none" stroke="#fff" stroke-width="${Math.min(w, h) * 0.02}"/><text x="${w / 2}" y="${h * fy + Math.min(w, h) * 0.07}" font-size="${Math.min(w, h) * 0.2}" font-family="sans-serif" text-anchor="middle" fill="#fff">${n}</text><text x="${w / 2}" y="${h * 0.92}" font-size="${Math.min(w, h) * 0.06}" font-family="sans-serif" text-anchor="middle" fill="#fff">${use}</text></svg>`;
  writeFileSync(join(dir, `${String(n).padStart(2, '0')}.jpg`), await sharp(Buffer.from(svg)).jpeg().toBuffer());
  captions[`${String(n).padStart(2, '0')}.jpg`] = { caption: `Made-up ${n}`, use: use === 'wall' ? ['wall'] : [use, ...(use === 'portrait' || use === 'standing' ? ['wall'] : [])], focus: [0.5, fy] };
}
writeFileSync(join(dir, 'captions.json'), JSON.stringify(captions));
const sealed = spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', join(work, 'museum.json'), PASS, ...(none ? [] : [dir])], { stdio: 'inherit' });
if (sealed.status !== 0) throw new Error('the made-up museum would not seal');

// ── the server ──
let vite = null;
if (!base) {
  base = `http://localhost:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 240; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

// where the mansion's frames are seen from, on foot (./mansioninside.js's frames)
const VIEWS = [
  ['house-stairs', 'up the stairs, the landing’s frame', { x: 0, z: -37.5, yaw: 0 }],
  ['house-side', 'the stairs’ side wall’s frames', { x: 4.5, z: -39.5, yaw: Math.PI / 2 }],
  ['house-hall', 'the living hall’s frames (not on low)', { x: -16, z: -40, yaw: 0 }],
];

// (./tiffin/photos.js FRAMES: the hall's frame on the wall between at z 82.75, the kitchen's over the pass at z 78)
const TIFFIN_VIEWS = [
  ['tiffin-hall', 'the Tiffin House’s hall, his frame left of the pass', { x: 30.2, z: 81.6, yaw: -Math.PI / 2 }],
  ['tiffin-kitchen', 'the kitchen, his frame over the pass', { x: 36.6, z: 78, yaw: Math.PI / 2 }],
];

async function run(browser, tier) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(([pass]) => {
    sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
    let view = null;
    Object.defineProperty(window, '__dickansh', {
      configurable: true,
      get: () => view,
      set(v) {
        if (v) v.lowerQuality = () => {};
        view = v;
      },
    });
  }, [PASS]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  const d = (fn, a) => page.evaluate(fn, a);
  const frames = (n) => d(async (k) => {
    const v = window.__dickansh;
    const f = v.frames + k;
    const t0 = performance.now();
    while (v.frames < f && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 30));
  }, n);
  const rows = [];
  const shot = async (id, what) => {
    await page.waitForTimeout(1500);
    await frames(4);
    const c = await d(() => ({ ...window.__dickansh.cost }));
    rows.push({ tier, id, what, calls: c.calls, triangles: c.triangles, textures: c.textures, geometries: c.geometries });
    if (shots) await page.screenshot({ path: join(shots, `${tier}-${none ? 'none-' : ''}${id}.png`), timeout: 90000 }).catch(() => {});
    console.log(`  ${tier} ${id.padEnd(13)} ${String(c.calls).padStart(4)} draws ${String(Math.round(c.triangles / 1000)).padStart(5)}k tris ${String(c.textures).padStart(4)} tex`);
  };

  await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 240000 });
  await shot('gate', 'the gate, its trail pin over the portal');
  await d(() => window.__dickansh.enter());
  await page.waitForFunction(() => window.__dickansh?.mode === 'universe', null, { timeout: 120000 });
  await frames(4);
  await d(() => window.__dickansh.snap());
  await shot('island', 'the island, its pins and the near ring of stills');
  // the menu's trail, over the island
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'His trail' }).click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);
  if (shots) await page.screenshot({ path: join(shots, `${tier}-${none ? 'none-' : ''}trail.png`) }).catch(() => {});
  await page.keyboard.press('Escape');
  await d(() => window.__dickansh.friends());
  await d(() => window.__dickansh.snap());
  await shot('friends', 'the friendship wall');
  await d(() => window.__dickansh.stop('net'));
  await d(() => window.__dickansh.snap());
  await shot('net', 'the net centre, the sticker on the computer');
  // the party, then on foot in the house
  await d(() => window.__dickansh.leave());
  await page.waitForFunction(() => window.__dickansh?.mode === 'gate', null, { timeout: 120000 });
  await d(() => (window.__dkGate = window.__dickansh.scene));
  await d(() => window.__dickansh.hero(true));
  await page.waitForFunction(() => window.__dickansh?.mode === 'party', null, { timeout: 120000 });
  await page.waitForFunction(() => window.__dickansh.scene !== window.__dkGate && window.__dickansh.scene?.children.length > 20 && !document.querySelector('.dkl-party'), null, { timeout: 300000 }).catch(() => {});
  for (const [id, what, at] of VIEWS) {
    await d((p) => window.__dickansh.party.walk(true, p), at);
    await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
    await shot(id, what);
  }
  // the Tiffin House: its hall's frame, then the kitchen's over the pass
  for (const [id, what, at] of TIFFIN_VIEWS) {
    await d((p) => window.__dickansh.party.walk(true, p), at);
    await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await shot(id, what);
  }
  await ctx.close();
  return { rows, errors };
}

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ uncapped: true }) });
const all = [];
const errs = [];
try {
  for (const tier of tiers) {
    console.log(`${tier}${none ? ' (no photos: the stand-ins)' : ''}`);
    const { rows, errors } = await run(browser, tier);
    all.push(...rows);
    errs.push(...errors.map((e) => `${tier}: ${e}`));
  }
} finally {
  await browser.close();
}
if (errs.length) console.log(`errors:\n  ${errs.join('\n  ')}`);
if (out) writeFileSync(out, `${JSON.stringify({ photos: !none, rows: all, errors: errs }, null, 2)}\n`);
process.exit(0);
