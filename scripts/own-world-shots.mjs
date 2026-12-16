/* global window */
// A world new to the site, pictured place by place (a named row with its own `site`:
// src/lib/land/flight/namedAstra.js): the arrival as the flight opens, then each of its places from the air and
// from close to the ground, the ship posed short of the place and turned to face it, and one titled sheet of them
// all. In a container the frames are drawn in software and each takes minutes; on the owner's desktop
// (scripts/desktop/proof.mjs script --script own-world-shots) a frame is the graphics chip's.
//
//   node scripts/own-world-shots.mjs WORLD=kelvane [LEVEL=low] [SIZE=960x540] [OUT=lab/own-world-shots]
//     [VIEWS=arrival,air,near] [PLACES=id,id] [SETTLE=20] [WARM=75] [DEVELOP=1]
//     [ELEVATE=cover+relief+air]   Astra's lifted picture (its switches, src/astra/elevate.js, joined by +), as
//     scripts/named-world-shots.mjs asks for it: the ground Astra can already draw, on no level yet
//   (settings as NAME=value arguments or in the environment; BASE the page's server, CHROME the browser, ANGLE its GL)
//   posesOf(spec) → [{ name, title, ship }]: where the ship is put for each picture (pure)
//
// Writes <OUT>/<world>.<view>.<level>.png and <OUT>/<world>-sheet.<level>.jpg.

// (Astra's switches first, as every site file that reaches Astra: the ground measured is the ground the site draws)
import '../src/lib/space/astraSwitches.js';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { heightOn } from '../src/lib/land/flight/hosted.js';
import { namedRow } from '../src/lib/land/flight/namedAstra.js';
import { planetSpecOf } from '../src/lib/land/flight/planetSpec.js';
import { chartOf } from '../src/lib/land/flight/sphere.js';

// the ship short of a place by `back` metres along a bearing, `up` over the place's ground, nose on the place
// (and a little to one side of it, `aside` radians, so the ship the camera follows does not stand in front of the place)
function poseAt(spec, p, { back, up, bearing = 2.2, pitch, aside = 0.2 }) {
  const chart = chartOf(spec.round.at, spec.round.radius);
  const ground = heightOn(spec.hosted, chart.toDir(p.at[0], p.at[1]));
  const x = p.at[0] + Math.sin(bearing) * back, z = p.at[1] + Math.cos(bearing) * back;
  const here = heightOn(spec.hosted, chart.toDir(x, z));
  return { x, y: Math.max(ground, here) + up, z, yaw: Math.atan2(x - p.at[0], z - p.at[1]) + aside, pitch: pitch ?? -Math.atan2(up * 0.55, back), roll: 0, speed: 12 };
}

// a bearing from a place's middle and a distance along it where the ship stands clearest of what is laid out there
// (`spots`, [east, south] with each thing's own reach): the "inside" picture's, so the ship is in no mast or wall
const CLEAR = 12;
export function clearSpot(parts, { from, near, far }) {
  // (what stands in the place's middle is a thing too)
  const things = parts.flatMap((q) => (q.spots ?? (q.centre ? [[0, 0]] : [])).map(([x, z]) => ({ x, z, r: q.metres / 2 })));
  let best = { bearing: from, back: near, clear: -Infinity };
  for (let i = 0; i < 24; i++) {
    for (const back of [near, (near + far) / 2, far]) {
      const bearing = from + (i * Math.PI) / 12;
      const x = Math.sin(bearing) * back, z = Math.cos(bearing) * back;
      const clear = Math.min(Infinity, ...things.map((t) => Math.hypot(t.x - x, t.z - z) - t.r));
      if (clear > best.clear + 1e-9) best = { bearing, back, clear };
    }
  }
  return best;
}

// (`sunward`: the bearing from a place toward the sun, radians from south round to east, the flight's frame: the
// camera stands on the lit side of what it pictures; none given, a fixed bearing)
export function posesOf(spec, { views = ['arrival', 'air', 'near'], places = null, sunward = 2.2 } = {}) {
  const out = views.includes('arrival') ? [{ name: 'arrival', title: 'as the flight opens', ship: null }] : [];
  for (const p of spec.pois.filter((q) => !places || places.includes(q.id))) {
    // (how far back: by the biggest thing standing in the place's middle, so it fills a third of the frame; a place
    // laid out by hand, by how far its things reach from its middle, and one more picture from inside it, low)
    const here = (spec.landmarks ?? []).filter((l) => l.at === p.id).flatMap((l) => l.parts);
    const reach = Math.max(0, ...here.flatMap((q) => (q.spots ?? []).map(([x, z]) => Math.hypot(x, z) + q.metres / 2)));
    const size = reach ? reach * 1.1 : Math.max(0, ...here.filter((q) => q.centre).map((q) => q.metres)) || p.r;
    if (views.includes('air')) out.push({ name: `${p.id}-air`, title: `${p.name}, from the air`, ship: poseAt(spec, p, { back: size * (reach ? 1.5 : 2.4), up: size * (reach ? 0.5 : 0.7), bearing: sunward + 0.45, aside: reach ? 0.12 : 0.3 }) });
    // (the ship two widths back from the biggest thing in the place's middle and well to one side, so that thing
    // is seen whole beside it; a place laid out by hand, from its edge)
    const middle = Math.max(0, ...here.filter((q) => q.centre).map((q) => q.metres));
    const back = reach ? Math.max(size * 0.75, middle * 2.1) : size * 2.1;
    if (views.includes('near')) out.push({ name: `${p.id}-near`, title: `${p.name}, close`, ship: poseAt(spec, p, { back, up: Math.max(8, back * 0.14), bearing: sunward - 0.4, pitch: 0.02, aside: reach && !middle ? 0.25 : 0.42 }) });
    // (from inside: only where there is room among its things for the ship, CLEAR metres from each)
    if (views.includes('near') && reach) {
      const at = clearSpot(here, { from: sunward + 1.2, near: size * 0.14, far: size * 0.3 });
      if (at.clear >= CLEAR) out.push({ name: `${p.id}-inside`, title: `${p.name}, from inside it, 6 m up`, ship: poseAt(spec, p, { back: at.back, up: 6, bearing: at.bearing, pitch: 0.03, aside: 0.5 }) });
    }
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
  mkdirSync(out, { recursive: true });

  // (the machine's own graphics chip where it has one: scripts/lib/chromium.mjs; the desktop's proofs set ANGLE and CHROME)
  const angle = angleFor();
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', headless: true, args: launchArgs({ angle }) });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => {
    for (const [k, v] of [['tp-intro', '1'], ['tp-quality', q], ['tp-sound', 'off'], ['tp-tour', 'skipped'], ['tp-worlds', JSON.stringify('load')]]) window.localStorage.setItem(k, v);
  }, level);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error', String(e.message ?? e).split('\n')[0]));
  // (`develop`: the frame developed on a software renderer too, as the checks' pictures are: flight/module.js)
  await page.goto(`${opt('BASE', 'http://127.0.0.1:5173')}/?quality=${level}${opt('DEVELOP', '1') === '1' ? '&develop' : ''}${opt('ELEVATE', '') ? `&elevate=${opt('ELEVATE').split('+').join(',')}` : ''}#/fly/${world}?named=1`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__RUNTIME__?.status === 'on' && window.__FLIGHT__?.hosted?.drawn(), null, { timeout: 1500000, polling: 1000 });
  // (the light on what stands there settles over the first minute of a visit: the pictures wait for it)
  await page.waitForTimeout(Number(opt('WARM', 75)) * 1000);
  // (where the sun stands, so each place is pictured from its lit side: the flight's own word, lib skyLook's frame)
  const sun = await page.evaluate(() => window.__FLIGHT__?.day?.sun?.()?.dir ?? null);
  const sunward = sun ? Math.atan2(sun[0], sun[2]) : undefined;
  console.log(sun ? `sun ${sun.map((v) => v.toFixed(2)).join(', ')}: pictured from bearing ${sunward.toFixed(2)}` : 'no sun told: a fixed bearing');
  const poses = posesOf(spec, { views: opt('VIEWS', 'arrival,air,near').split(','), places: opt('PLACES', '') ? opt('PLACES').split(',') : null, ...(sun ? { sunward } : {}) });
  const shots = [];
  for (const pose of poses) {
    const file = join(out, `${world}.${pose.name}.${level}.png`);
    try {
      // (the ship held where it was put, every frame: left to fly it is 240 m on by the picture, the camera behind
      // it still catching up, and low among a place's things it strikes one and sets down)
      await page.evaluate((s) => {
        window.clearInterval(window.__SHOT_HOLD__);
        if (!s) return;
        const hold = () => { window.__FLIGHT__.ship = s; };
        hold();
        window.__SHOT_HOLD__ = window.setInterval(hold, 30);
      }, pose.ship);
      await page.waitForTimeout(pose.ship ? settle : 6000);
      // (the light asked again where the ship now is: at a few seconds a frame the flight's own clock would take
      // minutes to, and everything standing stays the colour of the hour the visit opened at)
      await page.evaluate(() => { const d = window.__FLIGHT__?.day; d?.at?.(d.t); });
      // (and the frame's own meter given a moment to settle on the new view: flight/lightRules.js's frameExposure)
      if (pose.ship) await page.waitForTimeout(5000);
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
  const tiles = [{ input: label(`${row.site.name}: ${/^[aeiou]/.test(row.site.type) ? 'an' : 'a'} ${row.site.type} world of the site’s own on Astra’s ground (base ${row.base}), ${level}, ${width}×${height}, ${opt('DRAWN', angle === 'swiftshader' ? 'software drawing' : `drawn by the graphics chip (${angle})`)}${opt('ELEVATE', '') ? `, elevate ${opt('ELEVATE')}` : ''}`, width * cols, head, 22), left: 0, top: 0 }];
  shots.forEach((s, i) => {
    const left = (i % cols) * width, top = head + Math.floor(i / cols) * (height + bar);
    tiles.push({ input: label(s.title, width, bar, 18), left, top }, { input: s.file, left, top: top + bar });
  });
  const sheet = join(out, `${world}-sheet${opt('ELEVATE', '') ? `-${opt('ELEVATE').split('+').join('-')}` : ''}.${level}.jpg`);
  await sharp({ create: { width: width * cols, height: head + rows * (height + bar), channels: 3, background: '#0b1118' } }).composite(tiles).jpeg({ quality: 88 }).toFile(sheet);
  console.log('sheet', sheet);
  process.exit(shots.length === poses.length ? 0 : 1);
}
