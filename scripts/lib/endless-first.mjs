/* global window */
// The endless check's first-minute steps (universe-endless-check.mjs, lane
// 4c's: src/components/universe/arrival/firstMinute.js).
//
// `portal`: the cockpit's launch of Rick's cruiser through his portal, on a
// fresh page. Its init script sets the ship to the cruiser and the portal's
// sector in the session as the cockpit's flash leaves it (lib/arrival.js),
// ten minutes ahead: lib/arrival.js keeps it 20 s, and in software the scene
// is made a minute or more after the page starts, so it's still fresh as the
// scene is made, which is the path at risk (the first minute takes it there,
// where the scene's own clock is still to come). The page starts as a first
// visit's (no link, no save: the arrival), and the cruiser comes out in Rick's
// dimension as soon as it flies, waited for on the wall's clock (120 s at
// most); the arrival gives way, so no line and no crossing all the while. A
// scene that throws as it's made shows as no __universeDebug, and the wait
// for the ship fails, naming it. Shot as `portal.jpg`.
//
// Before it parks the route's own page, it shoots that page as
// `arrival-first.jpg` while it's still where it started, at the arrival (the
// `start` step's page, run first): a desktop's first look.
//
// portalStep({ page, freshPage, quiet, base, quality, fail, shots }) → { at, wall } | undefined

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const WALL = 120000; // (the wait for his dimension, ms of the wall's)
const UP = 600000; // (the wait for the page and its ship: a minute or more in software)

// the route's page, still at the arrival it started at: shot once
async function shootArrival(page, shots) {
  const still = await page
    .evaluate(() => {
      const d = window.__universeDebug;
      const a = d?.first?.arrival?.();
      const s = d?.state?.ship;
      return Boolean(a && s && window.__universe?.().start === 'arrival' && Math.hypot(s.x - a.ship.x, s.y - a.ship.y, s.z - a.ship.z) < 1);
    })
    .catch(() => false);
  if (!still) return false;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, 'arrival-first.jpg'), type: 'jpeg', quality: 80 });
  console.log('arrival   shot at the arrival, as the route started (arrival-first.jpg)');
  return true;
}

export async function portalStep({ page = null, freshPage, quiet, base, quality, fail, shots }) {
  if (page) await shootArrival(page, shots);
  await quiet(); // (the route's own page parked: one scene drawn at a time)
  const p = await freshPage({ 'tp-universe-ship': '"cruiser"' });
  await p.addInitScript(() => window.sessionStorage.setItem('tp-arrive-sector', JSON.stringify({ sector: 'rickmorty', at: Date.now() + 600000 })));
  const t0 = Date.now();
  try {
    await p.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const up = await p
      .waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: UP, polling: 500 })
      .then(() => true)
      .catch(() => false);
    if (!up) return fail(`portal: the ship never came (${(await p.evaluate(() => Boolean(window.__universeDebug)).catch(() => false)) ? 'the scene is up' : 'no scene: it threw as it was made?'})`);
    const kind = await p.evaluate(() => window.__universeDebug.first.plan()?.kind ?? null);
    if (kind !== 'arrival') fail(`portal: started as ${kind}, not the arrival`);
    await p.evaluate(async () => {
      window.__mapSectorOf = (await import('/src/components/universe/layout.js')).mapSectorOf;
    });
    // (in his dimension, the line and the crossing watched all the while)
    let gave = true;
    let there = false;
    const until = Date.now() + WALL;
    while (Date.now() < until) {
      const r = await p.evaluate(() => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        return { there: Boolean(s) && window.__mapSectorOf(s.x, s.y, s.z) === 'rickmorty', line: d.first.line(), lane: d.first.lane() };
      });
      if (r.line || r.lane) gave = false;
      if (r.there) {
        there = true;
        break;
      }
      await p.waitForTimeout(500);
    }
    const wall = Math.round((Date.now() - t0) / 1000);
    const at = await p.evaluate(() => {
      const s = window.__universeDebug.state.ship;
      return [s.x, s.y, s.z].map(Math.round);
    });
    mkdirSync(shots, { recursive: true });
    await p.screenshot({ path: join(shots, 'portal.jpg'), type: 'jpeg', quality: 80 });
    if (!there) return fail(`portal: the cruiser never came out in Rick’s dimension (at ${at})`);
    const after = await p.evaluate(() => ({ line: window.__universeDebug.first.line(), lane: window.__universeDebug.first.lane() }));
    if (!gave || after.line || after.lane) return fail(`portal: the arrival didn’t give way (${JSON.stringify(after)})`);
    console.log(`portal    the cruiser out in Rick’s dimension at ${at}, ${wall} s of the wall’s from the page’s start; no line, no crossing`);
    return { at, wall };
  } finally {
    await p.context().close();
  }
}
