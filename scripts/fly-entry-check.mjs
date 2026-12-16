#!/usr/bin/env node
/* global window, document, getComputedStyle */
// The way down onto a generated planet, checked in a browser: never a loading cover after the
// commit (the owner, 2026-12-14: “the point of the animation into the planet is that on the
// background the world loads if there's a loading screen after that there's no point”). The map
// is opened, the ship taken into generated space (E:1,0) and to the nearest rocky planet there
// (lib/endless-gas.mjs's bodyFinder, as the descent check finds one), put just off its air at
// cruise, and dives; and from the dive's first frame until the flight hands the visitor the
// controls the page is sampled every 100 ms: which world draws, how many ships are visible in it,
// whether a loading card or a cover is up. scripts/lib/fly-entry.mjs judges the samples; four
// frames of the way down are written beside them.
//
//   node scripts/fly-entry-check.mjs [--url http://127.0.0.1:5173]
//     [--quality low] [--tablet] [--reduced] [--out .scratch/fly-entry] [--most 900]
// --tablet: an iPad Pro 11 held sideways, touch and all; --reduced: less motion asked for.
// Needs the dev server (npx vite --port 5173 --host 127.0.0.1). Software GL takes minutes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { entryVerdict } from './lib/fly-entry.mjs';
import { bodyFinder } from './lib/endless-gas.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const has = (name) => process.argv.includes(`--${name}`);
const url = arg('url', 'http://127.0.0.1:5173');
const quality = arg('quality', 'low');
const out = arg('out', '.scratch/fly-entry');
const most = Number(arg('most', 900)) * 1000;
mkdirSync(out, { recursive: true });

const { chromium, devices } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const ctx = await browser.newContext({ ...(has('tablet') ? devices['iPad Pro 11 landscape'] : { viewport: { width: 1280, height: 720 } }), reducedMotion: has('reduced') ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const keep = { 'tp-tour': 'skipped', 'tp-sound': 'off', 'tp-worlds': 'load', 'tp-start': 'universe', 'tp-universe-ship': 'falcon' };
  window.localStorage.setItem('tp-intro', '1');
  for (const [k, v] of Object.entries(keep)) window.localStorage.setItem(k, JSON.stringify(v));
});
await page.goto(`${url}/?quality=${quality}#/universe`, { waitUntil: 'commit', timeout: most });
await page.waitForFunction(() => window.__universeDebug?.state?.model && window.__RUNTIME__?.status === 'on', null, { timeout: most, polling: 500 });
const until = (fn, a, timeout = 300000) =>
  page
    .waitForFunction(fn, a, { timeout, polling: 100 })
    .then(() => true)
    .catch(() => false);
// (a key pressed starts the map's clock, as a visitor's first touch of the controls does)
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug.state.clock > 0.5, null, most);
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, most);
const { intoSystem } = bodyFinder({ page, until });
// (a planet, not a moon: E:sx,sz:system:planet)
let planet = null;
for (let k = 0; k < 5 && !planet; k++) {
  const { found } = await intoSystem(k, 'rock');
  if (found && found.split(':').length === 4) planet = found;
}
// (the throttle held, as a visitor flies in: put at cruise, the ship slows with none)
await page.keyboard.down('w');
const put = planet && (await page.evaluate((id) => window.__universeDebug.landing.diveAt(id, 5.5), planet));
if (!put) {
  console.log(`fly-entry: no rocky planet could be dived at (${planet})`);
  process.exit(1);
}
// (the commit: the air takes the ship)
if (!(await until((id) => window.__universe?.().diving === id || window.__universeDebug?.landing?.state?.()?.id === id, planet, 300000))) {
  const why = await page.evaluate(() => ({ landing: window.__universeDebug?.landing?.state?.(), clock: window.__universeDebug?.state?.clock, ship: window.__universeDebug?.state?.ship }));
  console.log(`fly-entry: ${planet}'s air never took the ship`, JSON.stringify(why).slice(0, 400));
  process.exit(1);
}
await page.keyboard.up('w');

const sample = () =>
  page.evaluate(() => {
    const seen = (o) => {
      for (let p = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    };
    const shown = (sel) =>
      [...document.querySelectorAll(sel)].some((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && Number(getComputedStyle(e).opacity) > 0.05 && getComputedStyle(e).visibility !== 'hidden';
      });
    const rt = window.__RUNTIME__;
    const scene = rt?.current?.module?.id ?? null;
    let ships = 0;
    let controls = false;
    if (scene === 'flight') {
      // planet flight: the flight's dev hook, its ship and whether its controls are the visitor's
      const f = window.__FLIGHT__;
      f?.scene?.traverse?.((o) => o.name === 'flight-ship' && seen(o) && ships++);
      const phase = f?.landing?.phase;
      controls = phase === 'fly' || phase === 'down' || phase === 'walk' || Boolean(f?.landing?.info?.()?.can?.take);
    } else if (scene === 'universe') {
      const m = window.__universeDebug?.state?.model?.group;
      ships = m && m.parent && seen(m) ? 1 : 0;
    }
    return { scene, ships, controls, card: shown('.universe-loading, .fly-loading, .loading-veil:not(.is-done), .way-card'), cover: Boolean(document.querySelector('.fly-cover[data-on]')) || shown('.way-cover'), hash: window.location.hash };
  });

const samples = [];
const t0 = Date.now();
let shots = 0;
const shot = (name) => page.screenshot({ path: join(out, `${String(++shots)}-${name}.png`) }).catch(() => {});
let flightAt = null;
while (Date.now() - t0 < most) {
  const s = { t: Date.now() - t0, ...(await sample()) };
  samples.push(s);
  if (shots === 0 && s.t > 1000) await shot('dive');
  if (shots === 1 && s.t > 6000 && s.scene === 'universe') await shot('held-in-cloud');
  if (s.scene === 'flight' && flightAt == null) (flightAt = s.t), await shot('handed-over');
  if (s.controls && s.scene === 'flight') {
    await page.waitForTimeout(1500);
    samples.push({ t: Date.now() - t0, ...(await sample()) });
    await shot('controls');
    break;
  }
  await page.waitForTimeout(100);
}
await browser.close();

const verdict = entryVerdict(samples);
writeFileSync(join(out, 'samples.json'), JSON.stringify({ planet, quality, tablet: has('tablet'), reduced: has('reduced'), samples, verdict, errors }, null, 1));
console.log(`fly-entry: ${samples.length} samples over ${Math.round(samples.at(-1).t / 1000)} s, ${verdict.scenes.join(' → ')}; ${verdict.ok ? 'no cover' : `${verdict.faults.length} faults`}${flightAt != null ? `; the flight took the canvas at ${Math.round(flightAt / 1000)} s` : ''}`);
for (const f of verdict.faults.slice(0, 20)) console.log(`  ${f}`);
for (const e of errors) console.log(`  page error: ${e}`);
process.exit(verdict.ok && errors.length === 0 ? 0 : 1);
