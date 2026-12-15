/* global window, document */
// The pocket universes' space, shot from fixed cameras.
//   node shots.mjs --set curve|galaxy|map --quality high|low --out <dir> [--tag before] [--only a,b]
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/tilakpatell.com/');
const { chromium } = require('playwright-core');
const sharp = require('sharp');

const arg = (n, f) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : f;
};
const SET = arg('set', 'curve');
const QUALITY = arg('quality', 'high');
const OUT = arg('out', '/tmp/claude-0/s/170352604307/scratchpad/before');
const TAG = arg('tag', 'before');
const ONLY = arg('only', null)?.split(',') ?? null;
const BASE = arg('url', 'http://localhost:5173');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await ctx.addInitScript((q) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-tour', '"skipped"');
  window.localStorage.setItem('tp-universe-ship', '"falcon"');
  window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
  window.localStorage.setItem('tp-software', JSON.stringify('on'));
  window.localStorage.setItem('tp-quality', JSON.stringify(q));
  window.__tpKeepFrames = true;
}, QUALITY);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/i.test(m.text()) && errors.push(m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const until = (fn, a, timeout = 600000) => page.waitForFunction(fn, a, { timeout, polling: 500 }).then(() => true).catch(() => false);
const want = (n) => !ONLY || ONLY.includes(n);
const suffix = QUALITY === 'high' ? '' : `-${QUALITY}`;
const shot = async (name, { hud = false } = {}) => {
  if (!hud) await page.addStyleTag({ content: '.hud, .hud-root, [class*="hud"], [class*="Hud"], .loading-veil, nav, header, .toast, [class*="toast"], [class*="chip"], [class*="prompt"], [role="dialog"], [class*="labels"], [class*="tags"], [class*="back"], [class*="switch"], [class*="help"], a[href], button { opacity: 0 !important; }' }).catch(() => {});
  const png = await page.screenshot({ timeout: 300000 });
  const file = `${OUT}/${name}${suffix}-${TAG}.jpg`;
  await sharp(png).jpeg({ quality: 88 }).toFile(file);
  console.log('shot', file);
};
const open = (path) => page.goto(`${BASE}/?quality=${QUALITY}&calibrate=off#${path}`, { waitUntil: 'domcontentloaded' });

if (SET === 'curve') {
  await open('/curve');
  if (!(await until(() => window.__CURVE__?.state && document.querySelector('.loading-veil.is-done'), null))) throw new Error('the Curve never came up');
  await wait(6000);
  const tp = (...a) => page.evaluate((a) => window.__CURVE__.teleport(...a), a);
  // the place's lit side, facing it, `off` radii away
  const at = (id, off, round = 0.6, up = 0.15) =>
    page.evaluate(async ([id, off, round, up]) => {
      const { placeById, SUN } = await import('/src/components/curve/places.js');
      const p = placeById(id);
      const a = Math.atan2(SUN.at[2] - p.at[2], SUN.at[0] - p.at[0]) + round;
      const d = p.r * off;
      const x = p.at[0] + Math.cos(a) * d * Math.cos(up);
      const z = p.at[2] + Math.sin(a) * d * Math.cos(up);
      const y = p.at[1] + d * Math.sin(up);
      window.__CURVE__.teleport(x, y, z, Math.atan2(-(p.at[0] - x), -(p.at[2] - z)), -Math.atan2(y - p.at[1], Math.hypot(p.at[0] - x, p.at[2] - z)));
    }, [id, off, round, up]);
  if (want('curve-citadel')) {
    await at('citadel', 4.2, 0.7, 0.12);
    await wait(4000);
    await shot('curve-citadel');
  }
  if (want('curve-sun')) {
    await tp(300, 600, 300, Math.atan2(300, 300), 0.9);
    await wait(4000);
    await shot('curve-sun');
  }
  if (want('curve-world')) {
    await at('gazorpazorp', 3.4, 0.75, 0.18);
    await wait(4000);
    await shot('curve-world');
  }
  if (want('curve-night')) {
    await at('birdworld', 3.2, 2.6, 0.1);
    await wait(4000);
    await shot('curve-night');
  }
  if (want('curve-window')) {
    await tp(-2243, 84, -2684, 0.696, 0.02);
    await wait(4000);
    await shot('curve-window');
  }
  if (want('curve-wall')) {
    await tp(0, 0, -5200, 0, 0.1);
    await wait(4000);
    await shot('curve-wall');
  }
  if (want('curve-portal')) {
    await tp(0, 40, 420, 0, 0);
    await wait(500);
    await page.evaluate(() => window.__CURVE__.jump('birdworld'));
    await wait(3500);
    await shot('curve-portal');
  }
}

if (SET === 'galaxy') {
  const systems = (arg('systems', 'tatooine,endor,coruscant,hoth')).split(',');
  for (const id of systems) {
    if (!want(`galaxy-${id}`)) continue;
    await page.goto('about:blank');
    await open(`/galaxy/${id}`);
    if (!(await until(() => typeof window.__galaxy === 'function' && Boolean(window.__galaxy().system), null))) {
      console.log('FAIL', id, 'never came up', errors.slice(-3));
      continue;
    }
    await until(() => !window.__RUNTIME__ || window.__RUNTIME__.status === 'on', null, 600000);
    await until(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, 600000);
    await until(() => Boolean(window.__galaxyDebug?.state?.ship) && !window.__galaxy().jump, null, 240000);
    console.log(id, 'is', await page.evaluate(() => window.__galaxyDebug.state.sys?.id));
    await wait(5000);
    // off the planet, `round` radians from the sun's side, facing it, stopped
    const pin = async (round, up = 0.12, off = 3.2) => {
      await until(() => Boolean(window.__galaxyDebug?.state?.ship && window.__galaxyDebug.state.world), null, 240000);
      return page.evaluate(([round, up, off]) => {
        const { state } = window.__galaxyDebug;
        const r = state.world?.body?.radius ?? 30;
        const sun = state.sys.suns[0].dir;
        const a = Math.atan2(sun[2], sun[0]) + round;
        const d = r * off + 26;
        const [sx, sz] = [Math.cos(a), Math.sin(a)];
        window.__galaxyDebug.pin({ x: sx * d, y: d * up, z: sz * d, heading: Math.atan2(sx, sz), pitch: -Math.atan(up), bank: 0 });
      }, [round, up, off]);
    };
    await pin(0.55);
    await wait(6000);
    await pin(0.55);
    await wait(1500);
    await shot(`galaxy-${id}`);
    await pin(2.5);
    await wait(5000);
    await pin(2.5);
    await wait(1500);
    await shot(`galaxy-${id}-night`);
  }
}

if (SET === 'map') {
  await open(arg('path', '/universe'));
  if (!(await until(() => Boolean(window.__universeDebug?.state?.ship && window.__universe), null))) throw new Error('the map never came up');
  await until(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, 600000);
  await wait(5000);
  const face = (id, off, round = 0.6, up = 0.12) =>
    page.evaluate(([id, off, round, up]) => {
      const d = window.__universeDebug;
      const w = d.wonders.find((x) => x.id === id);
      if (!w) return false;
      const a = round;
      const x = w.at[0] + Math.cos(a) * off * Math.cos(up);
      const z = w.at[2] + Math.sin(a) * off * Math.cos(up);
      const y = w.at[1] + off * Math.sin(up);
      d.teleport(x, y, z, Math.atan2(-(w.at[0] - x), -(w.at[2] - z)), -Math.atan2(y - w.at[1], Math.hypot(w.at[0] - x, w.at[2] - z)));
      return true;
    }, [id, off, round, up]);
  const views = [
    ['map-home', null],
    ['map-vault', ['vault', 560, 0.9, 0.1]],
    ['map-vault-far', ['vault', 2400, 0.9, 0.02]],
    ['map-vault-hoop', ['vault', 215, 2.2, 0.32]],
    ['map-rift', ['rmportal', 190, 0.4, 0.06]],
    ['map-rift-far', ['rmportal', 700, 0.4, 0.05]],
    ['map-rift-side', ['rmportal', 260, 1.4, 0.12]],
    ['map-rift-close', ['rmportal', 110, 0.15, 0.0]],
  ];
  for (const [name, v] of views) {
    if (!want(name)) continue;
    if (v && !(await face(...v))) {
      console.log('FAIL', name);
      continue;
    }
    await wait(v ? 7000 : 1000);
    if (v) await face(...v);
    await wait(2500);
    await shot(name);
  }
}

if (errors.length) console.log('errors', [...new Set(errors)].slice(0, 8));
await browser.close();
