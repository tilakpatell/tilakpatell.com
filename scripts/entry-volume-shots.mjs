/* global window, document */
// Pictures of the way into a generated planet's air, at chosen moments of the dive: the burn at its
// height, the cloud deck passed through, and the dive held in its cloud while the world is made
// (reentry.js's shell and volume, landing/sceneLanding.js's dive). The page's clock is Playwright's,
// paused as the air takes the ship and stepped a sixtieth of a second a frame, so each picture is of
// the moment named however slowly the software renderer draws. With the dev server up
// (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/entry-volume-shots.mjs [--quality low|mid|high|ultra] [--size 1280x720]
//     [--ship rv] [--at burn:1.0,cloud:1.75,held:3.4] [--tag before] [--speed 5.5] [--kind rock]
// Writes <OUT>/<tag>-<quality>-<w>x<h>-<name>.png and prints a line of what the dive's show was at each.
// It fails when the map never came, no body was found, the air never took the ship, or the page threw.
import { chromium } from 'playwright-core';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const quality = flag('--quality', 'mid');
const [w, h] = flag('--size', '1280x720').split('x').map(Number);
const ship = flag('--ship', 'rv');
const tag = flag('--tag', 'shot');
const speed = Number(flag('--speed', '5.5'));
const kind = flag('--kind', 'rock');
const moments = flag('--at', 'burn:1.0,cloud:1.75,held:3.4')
  .split(',')
  .map((s) => s.split(':'))
  .map(([name, t]) => ({ name, t: Number(t) }))
  .sort((a, b) => a.t - b.t);
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: w, height: h } });
await ctx.addInitScript((kind) => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify(kind));
}, ship);
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
await page.clock.install();
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);

await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model), 'the map came up');
// (the map's own loading, its chart and first light, done: the hooks are made again as it settles)
ok(await until(() => window.__universeDebug?.state?.model && !document.querySelector('.loading-veil:not(.is-done)'), null, 600000), 'the map has loaded');
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug?.state?.clock > 0.5);
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
ok(await until(() => window.__universeDebug?.expanse?.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), 'E:1,0 loaded');
const { intoSystem } = bodyFinder({ page, until });
let body = null;
for (let k = 0; k < 5 && !body; k++) {
  const { found } = await intoSystem(k, kind);
  if (found && (kind !== 'rock' || found.split(':').length === 4)) body = found;
}
ok(Boolean(body), `a ${kind} found (${body})`);
if (body) {
  // (a few seconds for the orbit maps and the ship's model to settle before the dive)
  await page.waitForTimeout(4000);
  ok(await page.evaluate(([id, v]) => window.__universeDebug.landing.diveAt(id, v), [body, speed]), `${body}: put just off its air at ${speed}`);
  // (the clock paused before the press, and stepped a sixtieth of a second a frame from here on)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500));
  await page.keyboard.down('w');
  let taken = false;
  for (let n = 0; n < 600 && !taken; n++) {
    await page.clock.runFor(17);
    taken = await page.evaluate(() => Boolean(window.__universe().diving));
  }
  await page.keyboard.up('w');
  ok(taken, `${body}: its air takes the ship`);
  if (taken) {
    const tauOf = () => page.evaluate(() => window.__universeDebug.landing.state().tau);
    for (const m of moments) {
      // a sixtieth of a second a frame till the dive is at the moment asked (the page draws each)
      for (let n = 0; n < 900 && (await tauOf()) < m.t; n++) await page.clock.runFor(17);
      const s = await page.evaluate(() => {
        const st = window.__universeDebug.landing.state();
        return { tau: st.tau, fx: st.fx ?? null, held: st.held };
      });
      const path = `${out}/${tag}-${quality}-${w}x${h}-${m.name}.png`;
      await page.screenshot({ path, timeout: 120000 });
      console.log(m.name.padEnd(6), path, JSON.stringify(s));
    }
  }
}
console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
