/* global window, document, requestAnimationFrame */
// A browser check of the universe's crossings, as a visitor meets them, on
// one quality level: the map's hyperspace jump (it must arrive, the ride
// gone), the Curve Rift (the ride must take the page to /curve and clear
// onto it, the visitor's own ship flying there), the portal home out of the
// Curve (the page must come back to the map) and the Star Wars gate (the
// ride must take the page to the galaxy, held forward into the gate as a
// visitor flies it), and in the Curve in an X-wing (`curvejump`), J to Bird
// World by its own drive, arriving with no green portal drawn (Rick's is the
// cruiser's alone). With the dev server up (its hooks: __universeDebug,
// __CURVE__, __galaxyDebug):
//   npx vite --port 5199 --strictPort --host 127.0.0.1
//   node scripts/crossings-check.mjs --url http://127.0.0.1:5199 --quality high --only jump,rift,curvejump,gate --out <dir>
// A frame every ten seconds and at each end (in --out, else a folder of its
// own in the system's temp, never the checkout), each crossing's result and
// any page errors; it exits 1 if one failed. Headless Chromium draws in
// software, slowly: a crossing takes minutes, Ultra many.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const arg = (n, f) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : f;
};
const BASE = arg('url', 'http://127.0.0.1:5199').replace(/\/$/, '');
const QUALITY = arg('quality', 'high');
const SHIP = arg('ship', 'falcon'); // (the visitor's ship: a crossing must not change it)
const OUT = arg('out', join(tmpdir(), 'crossings-check'));
const ONLY = arg('only', 'jump,rift,gate').split(',');
mkdirSync(OUT, { recursive: true });
console.log('frames in', OUT);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const results = [];
const verdict = (name, ok, why = '') => {
  results.push({ name, ok, why });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${why ? `: ${why}` : ''}`);
};

const fresh = async (ship = SHIP) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([q, ship]) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-tour', '"skipped"');
      window.localStorage.setItem('tp-universe-ship', JSON.stringify(ship));
      window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
      window.localStorage.setItem('tp-software', JSON.stringify('on'));
      window.localStorage.setItem('tp-quality', JSON.stringify(q));
    },
    [QUALITY, ship],
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300)));
  return { ctx, page, errors };
};
const shot = async (page, name) => {
  await page.screenshot({ path: join(OUT, `${name}-${QUALITY}.png`), timeout: 300000 }).catch(() => {});
};
const upMap = async (page) => {
  await page.goto(`${BASE}/?quality=${QUALITY}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded', timeout: 600000 });
  await page.waitForFunction(() => Boolean(window.__universeDebug?.state?.ship), null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, { timeout: 600000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(5000);
};
const look = (page) =>
  page.evaluate(() => {
    const s = window.__universeDebug?.state?.ship;
    let jump = null;
    try {
      jump = window.__universe?.()?.jump ?? null;
    } catch {
      /* the map going */
    }
    return {
      hash: window.location.hash,
      ride: Boolean(document.querySelector('canvas.hyperspace-canvas')),
      ship: s ? [s.x, s.y, s.z] : null,
      jump: Boolean(jump),
      curve: window.__CURVE__ ? (window.__CURVE__.kind ?? 'unknown') : null,
      galaxy: Boolean(window.__galaxyDebug?.state),
      veilUp: Boolean(document.querySelector('.loading-veil') && !document.querySelector('.loading-veil.is-done')),
      stored: JSON.parse(window.localStorage.getItem('tp-universe-ship') ?? 'null'),
    };
  });
// waits up to `secs` of the page's time for `done`, a frame every ten seconds
const until = async (page, label, secs, done) => {
  for (let t = 0; t <= secs; t += 2) {
    const s = await look(page).catch(() => null);
    if (t % 10 === 0) await shot(page, `${label}-${String(t).padStart(3, '0')}`);
    if (s && done(s)) {
      await page.waitForTimeout(3000);
      await shot(page, `${label}-end`);
      return s;
    }
    await page.waitForTimeout(2000);
  }
  return null;
};

if (ONLY.includes('jump')) {
  const { ctx, page, errors } = await fresh();
  await upMap(page);
  const to = await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const far = d.wonders.map((w) => ({ id: w.id, at: w.at, d: Math.hypot(w.at[0] - s.x, w.at[1] - s.y, w.at[2] - s.z) })).sort((a, b) => b.d - a.d);
    return far.find((w) => w.d < 30000) ?? far.at(-1);
  });
  await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), to.id);
  const end = await until(page, 'jump', 240, (s) => s.ship && !s.jump && !s.ride && Math.hypot(s.ship[0] - to.at[0], s.ship[1] - to.at[1], s.ship[2] - to.at[2]) < 1500);
  verdict('the hyperspace jump arrives', Boolean(end), end ? '' : `never came out at ${to.id}`);
  if (errors.length) verdict('the jump throws nothing', false, errors[0]);
  await ctx.close();
}

if (ONLY.includes('rift')) {
  const { ctx, page, errors } = await fresh();
  await upMap(page);
  await page.evaluate(() => {
    const d = window.__universeDebug;
    const w = d.wonders.find((x) => x.id === 'rmportal');
    d.teleport(w.at[0] + 260, w.at[1] + 10, w.at[2] + 200, 0, 0);
  });
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.__universeDebug.travel('rmportal'));
  const end = await until(page, 'rift', 600, (s) => /#\/curve/.test(s.hash) && s.curve && !s.ride && !s.veilUp);
  verdict('the Rift takes the ship into the Curve', Boolean(end), end ? '' : 'never cleared onto the Curve');
  if (end) verdict('the Curve flies the visitor’s own ship', end.curve === SHIP && end.stored === SHIP, `${end.curve}, kept ${end.stored}`);
  if (end) {
    await page.waitForTimeout(8000); // (the arrival shot hands the stick back)
    const said = await page.evaluate(() => window.__CURVE__.home());
    const home = await until(page, 'home', 400, (s) => /#\/universe/.test(s.hash) && s.ship && !s.ride);
    verdict('the portal home brings the ship back to the map', Boolean(said && home), said ? '' : 'home() refused');
    if (home) verdict('the map flies the same ship after', home.stored === SHIP, home.stored);
  }
  if (errors.length) verdict('the Rift throws nothing', false, errors[0]);
  await ctx.close();
}

if (ONLY.includes('curvejump')) {
  // in the Curve in a ship not Rick's (an X-wing): J to Bird World goes by its own drive, no green portal drawn
  const { ctx, page, errors } = await fresh('xwing');
  await page.goto(`${BASE}/?quality=${QUALITY}&calibrate=off#/curve?at=citadel`, { waitUntil: 'domcontentloaded', timeout: 600000 });
  await page.waitForFunction(() => Boolean(window.__CURVE__?.state?.ship), null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => !document.querySelector('.loading-veil') || document.querySelector('.loading-veil.is-done'), null, { timeout: 600000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(5000);
  const before = await page.evaluate(() => ({ kind: window.__CURVE__.kind, gun: window.__CURVE__.gun }));
  verdict('the Curve flies the X-wing, with no gun of Rick’s', before.kind === 'xwing' && before.gun === false, JSON.stringify(before));
  // (a portal seen at any moment of the hop counts against it)
  await page.evaluate(() => {
    window.__portalSeen = false;
    const watch = () => {
      if (window.__CURVE__?.state?.portal) window.__portalSeen = true;
      window.__portalWatch = requestAnimationFrame(watch);
    };
    watch();
  });
  const said = await page.evaluate(() => window.__CURVE__.jump('birdworld'));
  await shot(page, 'curvejump-000');
  // (out beside it, as a portal's arrival is: flown on, its landing is offered, as scripts/curve-check.mjs flies it)
  const from = await page.evaluate(() => window.__CURVE__.where());
  await page.waitForFunction((a) => Math.hypot(window.__CURVE__.where().x - a.x, window.__CURVE__.where().z - a.z) > 200, from, { timeout: 600000, polling: 1000 }).catch(() => {});
  await page.mouse.click(640, 400).catch(() => {});
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__CURVE__?.where()?.near === 'birdworld', null, { timeout: 600000, polling: 1000 }).catch(() => {});
  await page.keyboard.up('w');
  await page.waitForTimeout(3000);
  await shot(page, 'curvejump-end');
  const there = await page.evaluate(() => ({ near: window.__CURVE__.where()?.near ?? null, portal: window.__portalSeen }));
  verdict('J to Bird World by the X-wing’s own drive arrives', Boolean(said) && there.near === 'birdworld', JSON.stringify(there));
  verdict('no green portal is drawn for it', there.portal === false);
  if (errors.length) verdict('the hop throws nothing', false, errors[0]);
  await ctx.close();
}

if (ONLY.includes('gate')) {
  const { ctx, page, errors } = await fresh();
  await upMap(page);
  await page.evaluate(() => window.__universeDebug.travel('starwars'));
  const parked = await until(page, 'gatejump', 120, (s) => s.ship && !s.jump && !s.ride && Math.abs(s.ship[0]) > 100000);
  verdict('the jump to the gate arrives', Boolean(parked));
  // (parked facing it, as a visitor is: flown forward, the gate draws it in)
  await page.mouse.click(640, 400).catch(() => {});
  await page.keyboard.down('w');
  const end = parked ? await until(page, 'gate', 900, (s) => /#\/galaxy/.test(s.hash) && s.galaxy && !s.ride && !s.veilUp) : null;
  await page.keyboard.up('w').catch(() => {});
  verdict('the gate takes the ship into the galaxy', Boolean(end), end ? '' : 'never cleared onto the galaxy');
  if (end) verdict('the galaxy keeps the visitor’s own ship', end.stored === SHIP, end.stored);
  if (errors.length) verdict('the gate throws nothing', false, errors[0]);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
