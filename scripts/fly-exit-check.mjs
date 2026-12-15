#!/usr/bin/env node
/* global window, document, getComputedStyle */
// The way up out of a generated planet, checked in a browser: the flight is
// opened straight in (dev only, as if dived into from the map), the ship is
// landed and takes off again, and from take-off until the map has the
// controls the page is sampled every 100 ms: which world draws, how many
// ships are visible in it, whether a loading card or a cover is up, and how
// far the map's first ship is from the planet. scripts/lib/fly-exit.mjs
// judges the samples (one flight: one ship at every step, no card, no cover,
// the map over the planet); four frames of the way out are written for the
// pull request.
//
//   node scripts/fly-exit-check.mjs [--url http://127.0.0.1:5173] [--planet e:1,0:0:1]
//     [--quality low] [--out .scratch/fly-exit] [--most 600]
// Needs the dev server (npx vite --port 5173 --host 127.0.0.1). Software GL
// takes minutes: the map is made behind the climb.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { exitVerdict } from './lib/fly-exit.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const url = arg('url', 'http://127.0.0.1:5173');
const planet = arg('planet', 'e:1,0:0:1');
const quality = arg('quality', 'low');
const out = arg('out', '.scratch/fly-exit');
const most = Number(arg('most', 600)) * 1000;
mkdirSync(out, { recursive: true });

const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor() }) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const keep = { 'tp-tour': 'skipped', 'tp-sound': 'off', 'tp-worlds': 'load', 'tp-start': 'universe', 'tp-universe-ship': 'falcon' };
  window.localStorage.setItem('tp-intro', '1');
  for (const [k, v] of Object.entries(keep)) window.localStorage.setItem(k, JSON.stringify(v));
});
await page.goto(`${url}/?quality=${quality}#/fly/${planet}?arrival=smooth`, { waitUntil: 'commit', timeout: most });
await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on', null, { timeout: most, polling: 500 });
await page.evaluate(() => window.__FLIGHT__.landing.land());
await page.waitForFunction(() => window.__FLIGHT__.landing.phase === 'down', null, { timeout: most, polling: 250 });
await page.evaluate(() => window.__FLIGHT__.landing.takeoff());

// (one sample, in the page: which world draws, its visible ships, a card or a cover, the map's ship from the planet)
const sample = () =>
  page.evaluate((id) => {
    const seen = (o) => {
      for (let p = o; p; p = p.parent) if (!p.visible) return false;
      return true;
    };
    const shown = (sel) => [...document.querySelectorAll(sel)].some((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && Number(getComputedStyle(e).opacity) > 0.05 && getComputedStyle(e).visibility !== 'hidden';
    });
    const rt = window.__RUNTIME__;
    // (the world that has the canvas: under a handover's fade the old world's last frame is over it, so a world is up throughout)
    const scene = rt?.current?.module?.id ?? null;
    let ships = 0;
    let from = null;
    if (scene === 'flight') {
      const f = window.__FLIGHT__;
      // (the ship, not the model it wears inside it, 'flight-ship-worn')
      f?.scene?.traverse?.((o) => o.name === 'flight-ship' && seen(o) && ships++);
    } else if (scene === 'universe') {
      const u = window.__universeDebug;
      const m = u?.state?.model?.group;
      ships = m && m.parent && seen(m) ? 1 : 0;
      const d = u?.places?.resolve?.(id) ?? null;
      const s = u?.state?.ship;
      const at = d?.at ?? d?.src?.at ?? null;
      if (s && at && d.r > 0) from = Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) / d.r;
    }
    // (the map has stepped a frame of its own once it has carried its ship: before, the flight's last frame is over it)
    return { scene, ships, from, drawn: scene !== 'universe' || window.__universeDebug?.state?.carryT != null, card: shown('.universe-loading, .fly-loading, .loading-veil:not(.is-done), .way-card'), cover: Boolean(document.querySelector('.fly-cover[data-on]')) || shown('.way-cover'), flightPage: Boolean(document.querySelector('.fly-gauge')), hash: window.location.hash };
  }, planet.toUpperCase());

const samples = [];
const t0 = Date.now();
let shots = 0;
const shot = async (name) => page.screenshot({ path: join(out, `${String(++shots)}-${name}.png`) });
let mapAt = null;
let shotAtClimb = false;
let shotBefore = false;
while (Date.now() - t0 < most) {
  const s = { t: Date.now() - t0, ...(await sample()) };
  samples.push(s);
  if (!shotAtClimb && s.t > 3000) (shotAtClimb = true), await shot('climb');
  if (!shotBefore && s.scene === 'flight' && (await page.evaluate(() => Boolean(window.__RUNTIME__?.loading)))) (shotBefore = true), await shot('climbing-map-made-behind');
  if (s.scene === 'universe' && mapAt == null) (mapAt = s.t), await shot('handed-over');
  // (the controls are the map's once the page is the universe's, its own HUD up, and the fade is done)
  if (mapAt != null && s.hash.startsWith('#/universe') && !s.flightPage && s.t - mapAt > 3000) {
    await shot('on-the-map');
    break;
  }
  await page.waitForTimeout(100);
}
await browser.close();

const verdict = exitVerdict(samples, { reach: 3 });
writeFileSync(join(out, 'samples.json'), JSON.stringify({ planet, quality, samples, verdict, errors }, null, 1));
console.log(`fly-exit: ${samples.length} samples, ${verdict.scenes.join(' → ')}; ${verdict.ok ? 'one flight' : `${verdict.faults.length} faults`}`);
for (const f of verdict.faults.slice(0, 20)) console.log(`  ${f}`);
for (const e of errors) console.log(`  page error: ${e}`);
process.exit(verdict.ok && errors.length === 0 ? 0 : 1);
