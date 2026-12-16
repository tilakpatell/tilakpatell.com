/* global window */
// A world new to the site, pictured place by place (a named row with its own `site`:
// src/lib/land/flight/namedAstra.js): the arrival as the flight opens, then each of its places from the air and
// from close to the ground, the ship posed short of the place and turned to face it, and one titled sheet of them
// all. In a container the frames are drawn in software and each takes minutes; on the owner's desktop
// (scripts/desktop/proof.mjs script --script own-world-shots) a frame is the graphics chip's.
//
//   node scripts/own-world-shots.mjs WORLD=kelvane [LEVEL=low] [SIZE=960x540] [OUT=lab/own-world-shots]
//     [VIEWS=arrival,air,near] [PLACES=id,id] [SETTLE=20]
//   (settings as NAME=value arguments or in the environment; BASE the page's server, CHROME the browser)
//   posesOf(spec) → [{ name, title, ship }]: where the ship is put for each picture (pure)
//
// Writes <OUT>/<world>.<view>.<level>.png and <OUT>/<world>-sheet.<level>.jpg.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightOn } from '../src/lib/land/flight/hosted.js';
import { namedRow } from '../src/lib/land/flight/namedAstra.js';
import { planetSpecOf } from '../src/lib/land/flight/planetSpec.js';
import { chartOf } from '../src/lib/land/flight/sphere.js';

// the ship short of a place by `back` metres along a bearing, `up` over the place's ground, nose on the place
function poseAt(spec, p, { back, up, bearing = 0.6, pitch }) {
  const chart = chartOf(spec.round.at, spec.round.radius);
  const ground = heightOn(spec.hosted, chart.toDir(p.at[0], p.at[1]));
  const x = p.at[0] + Math.sin(bearing) * back, z = p.at[1] + Math.cos(bearing) * back;
  const here = heightOn(spec.hosted, chart.toDir(x, z));
  return { x, y: Math.max(ground, here) + up, z, yaw: Math.atan2(x - p.at[0], z - p.at[1]), pitch: pitch ?? -Math.atan2(up * 0.55, back), roll: 0, speed: 12 };
}

export function posesOf(spec, { views = ['arrival', 'air', 'near'], places = null } = {}) {
  const out = views.includes('arrival') ? [{ name: 'arrival', title: 'as the flight opens', ship: null }] : [];
  for (const p of spec.pois.filter((q) => !places || places.includes(q.id))) {
    if (views.includes('air')) out.push({ name: `${p.id}-air`, title: `${p.name}, from the air`, ship: poseAt(spec, p, { back: Math.max(420, p.r * 2.6), up: Math.max(90, p.r * 0.6) }) });
    if (views.includes('near')) out.push({ name: `${p.id}-near`, title: `${p.name}, close`, ship: poseAt(spec, p, { back: Math.max(110, p.r * 0.8), up: 14, bearing: 2.2, pitch: 0.02 }) });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { chromium } = await import('playwright-core');
  const { default: sharp } = await import('sharp');
  const set = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split(/=(.*)/s).slice(0, 2)));
  const opt = (k, d) => set[k] ?? process.env[k] ?? d;
  const world = opt('WORLD');
  const row = namedRow(world);
  if (!row?.site) throw new Error(`${world} is no world with a site of its own`);
  const spec = planetSpecOf(world, { asAstra: true });
  const level = opt('LEVEL', 'low');
  const [width, height] = opt('SIZE', '960x540').split('x').map(Number);
  const out = opt('OUT', 'lab/own-world-shots');
  const settle = Number(opt('SETTLE', 20)) * 1000;
  const poses = posesOf(spec, { views: opt('VIEWS', 'arrival,air,near').split(','), places: opt('PLACES', '') ? opt('PLACES').split(',') : null });
  mkdirSync(out, { recursive: true });

  const browser = await chromium.launch({ executablePath: opt('CHROME', '/opt/pw-browsers/chromium'), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => {
    for (const [k, v] of [['tp-intro', '1'], ['tp-quality', q], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-worlds', JSON.stringify('load')]]) window.localStorage.setItem(k, v);
  }, level);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error', String(e.message ?? e).split('\n')[0]));
  await page.goto(`${opt('BASE', 'http://127.0.0.1:5173')}/?quality=${level}#/fly/${world}?named=1`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__RUNTIME__?.status === 'on' && window.__FLIGHT__?.hosted?.drawn(), null, { timeout: 1500000, polling: 1000 });
  const shots = [];
  for (const pose of poses) {
    const file = join(out, `${world}.${pose.name}.${level}.png`);
    try {
      const put = () => (pose.ship ? page.evaluate((s) => { window.__FLIGHT__.ship = s; }, pose.ship) : null);
      await put();
      await page.waitForTimeout(pose.ship ? settle : 6000);
      // (posed again, so the frame is from where it was asked, whatever the ship flew meanwhile; two frames to draw it)
      await put();
      await page.evaluate(() => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done))));
      await page.screenshot({ path: file, timeout: 300000 });
      shots.push({ file, title: pose.title });
      console.log('shot', pose.name);
    } catch (e) {
      console.log('no shot', pose.name, String(e.message ?? e).split('\n')[0]);
    }
  }
  await browser.close();

  // the sheet: its title, then the frames two across, each under its own line
  const cols = 2, bar = 34, head = 56;
  const rows = Math.ceil(shots.length / cols);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const label = (text, w, h, size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0b1118"/><text x="14" y="${Math.round(h * 0.66)}" font-family="sans-serif" font-size="${size}" fill="#e8eef4">${esc(text)}</text></svg>`);
  const tiles = [{ input: label(`${row.site.name}: a ${row.site.type} world of the site’s own on Astra’s ground (base ${row.base}), ${level}, ${width}×${height}, ${opt('DRAWN', 'software drawing')}`, width * cols, head, 22), left: 0, top: 0 }];
  shots.forEach((s, i) => {
    const left = (i % cols) * width, top = head + Math.floor(i / cols) * (height + bar);
    tiles.push({ input: label(s.title, width, bar, 18), left, top }, { input: s.file, left, top: top + bar });
  });
  const sheet = join(out, `${world}-sheet.${level}.jpg`);
  await sharp({ create: { width: width * cols, height: head + rows * (height + bar), channels: 3, background: '#0b1118' } }).composite(tiles).jpeg({ quality: 88 }).toFile(sheet);
  console.log('sheet', sheet);
  process.exit(shots.length === poses.length ? 0 : 1);
}
