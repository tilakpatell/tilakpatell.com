/* global window */
// Astra's own sea, for setting beside the site's (scripts/flight-sea-shot.mjs):
// the build bundled at public/astra/explorer/, on its home ocean world, from a
// walker's eye and from low flight over open water. Through the dev server
// (npx vite --port 5188). The camera is put by the build's own handle,
// window.astra: the spot is the first of a ring of spots round the world
// that Astra's climate calls open salt water, on its sunlit side.
//
//   OUT=docs/superpowers/evidence/ocean node scripts/flight-sea-astra.mjs [u1:mw:0:2]
//   WAIT=<ms> …   (how long each view settles before the shot, 20000 by default: the
//                  wave tiles and their foam need frames, and software GL is slow)
//
// Written as astra-<noon|dusk>-open-eye.jpg and -open-low.jpg, with what Astra
// says of the sea there (its seaState). This is Astra's world, not a site planet: the
// same kind of sea, never the same address. Software GL here.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const out = process.env.OUT ?? 'lab/sea';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const id = process.argv[2] ?? 'u1:mw:0:2';
const wait = Number(process.env.WAIT ?? 20000);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e.message).slice(0, 300)));
await page.goto(`${base}/astra/explorer/index.html`, { timeout: 300000 });
if (!(await page.waitForFunction(() => window.astra?.ready, null, { timeout: 900000, polling: 1000 }).then(() => true).catch(() => false))) throw new Error('Astra never came up');
await page.addStyleTag({ content: '#hud,#chart,#shade,#veil,#return,#toast,#leave,#backdrop{display:none!important}' });
const put = (o) => page.evaluate(([id, o]) => {
  const a = window.astra, s = a.state;
  s.jump = null;
  a.nav.reset(a.lookup(id), o);
  Object.assign(s, { fov: 60, offset: 0, labels: false, orbits: false, rate: 1, graphics: 'Ultra' });
}, [id, o]);
const read = () => page.evaluate(() => {
  const s = window.astra.state, v = s.last ?? {};
  const pick = (o, keys) => o && Object.fromEntries(keys.filter((k) => typeof o[k] === 'number' || typeof o[k] === 'boolean' || typeof o[k] === 'string').map((k) => [k, typeof o[k] === 'number' ? Math.round(o[k] * 1000) / 1000 : o[k]]));
  return { a: s.a, b: s.b, h: s.h, look: s.look, heading: s.heading, lastKeys: Object.keys(v).slice(0, 80), climate: pick(v.climate, ['water', 'biomeId', 'wind', 'precipitation', 'temp']), sea: pick(v.seaState, ['significant', 'strength', 'breaking', 'windHeight', 'waveLength', 'roughness', 'depth', 'fresh']), clearance: v.clearance, tide: v.tide };
});
// (the star's azimuth in the body's frame: the build's own default view stands 1.04 round from it,
// as scripts/orbit-planet-astra-side.mjs reads it)
await put(undefined);
const lightAz = (await read()).a - 1.04;
// a spot of open salt water for each hour: noon under the star, dusk most of a quarter turn round
// from it; of a fan of spots there, the first that Astra's own climate calls deep salt water
for (const [hour, round] of [['noon', 0.25], ['dusk', 1.42]]) {
  let spot = null;
  for (let k = 0; k < 16 && !spot; k++) {
    const o = { a: lightAz + round + 0.02 * (k % 4), b: 0.12 * (k >> 2) * (k % 2 ? 1 : -1) + 0.05, h: 0.035 };
    await put(o);
    await page.waitForTimeout(4000);
    const r = await read();
    console.log(hour, 'spot', k, JSON.stringify({ a: r.a, b: r.b, climate: r.climate, depth: r.sea?.depth }));
    if (r.climate?.water && r.climate.biomeId !== 'freshwater' && (r.sea?.depth === undefined || r.sea.depth > 15)) spot = o;
  }
  if (!spot) { console.log(`FAIL ${hour}: no open water found`); continue; }
  for (const [view, h] of [['open-low', 0.035], ['open-eye', 0.0017]]) {
    await put({ ...spot, h });
    await page.waitForTimeout(wait);
    const r = await read();
    const file = `${out}/astra-${hour}-${view}.jpg`;
    const ok = await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 300000 }).then(() => true, () => false);
    console.log(`${ok ? '' : 'FAIL (no frame in time) '}${file}`, JSON.stringify({ h: r.h, look: r.look, heading: r.heading, climate: r.climate, sea: r.sea, tide: r.tide }));
  }
}
await browser.close();
