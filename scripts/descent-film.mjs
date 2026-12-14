/* global window, document */
// A film of the way down onto a generated planet, from the map's dive to the planet flight's first
// seconds: a picture every so often, each named by its time, and a log of what was up when (the
// page, the dive, the loading veil, the cover, the flight's world). With the dev server up
// (npx vite --port 5173):
//   OUT=/tmp/film node scripts/descent-film.mjs [--quality mid|low|high] [--speed 5.5] [--for 40] [--kind rock|rogue]
// It fails when a loading card was ever shown between the dive and the flight (the descent is to be one
// shot: docs/decisions/2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md), or the flight
// never came. Headless Chromium draws in software, slowly: the times are the wall's, not a real chip's.
import { chromium } from 'playwright-core';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const quality = flag('--quality', 'mid');
const speed = Number(flag('--speed', '5.5'));
const span = Number(flag('--for', '40')) * 1000;
const kind = flag('--kind', 'rock');
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
});
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);

await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model), 'the map came up');
await page.waitForTimeout(2000);
await page.keyboard.press('w');
await until(() => window.__universeDebug.state.clock > 0.5);
await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
ok(await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), 'E:1,0 loaded');
const { intoSystem } = bodyFinder({ page, until });
let body = null;
for (let k = 0; k < 5 && !body; k++) {
  const { found } = await intoSystem(k, kind);
  if (found && (kind !== 'rock' || found.split(':').length === 4)) body = found;
}
ok(Boolean(body), `a ${kind} found (${body})`);
if (body) {
  ok(await page.evaluate(([id, v]) => window.__universeDebug.landing.diveAt(id, v), [body, speed]), `${body}: put just off its air at ${speed}`);
  await page.keyboard.down('w');
  const taken = await until(() => Boolean(window.__universe().diving));
  await page.keyboard.up('w');
  ok(taken, `${body}: its air takes the ship`);
  const t0 = Date.now();
  const log = [];
  let card = 0;
  let flew = null;
  let n = 0;
  while (Date.now() - t0 < span) {
    const s = await page.evaluate(() => {
      const veil = document.querySelector('.loading-veil:not(.is-done)');
      const shown = (el) => Boolean(el) && Number(window.getComputedStyle(el).opacity) > 0.02;
      const f = window.__FLIGHT__;
      return {
        hash: window.location.hash.replace(/\?.*$/, ''),
        dive: window.__universeDebug?.landing?.state?.() ?? null,
        veil: Boolean(veil),
        card: Boolean(veil && veil.querySelector('.loading-veil-card')?.getClientRects().length),
        cover: shown(document.querySelector('.fly-cover')),
        way: shown(document.querySelector('.way-cover')),
        gl: document.querySelector('main [data-gl]')?.dataset.gl ?? null,
        flight: f ? { phase: f.landing?.phase ?? null, arriving: f.landing?.arriving?.() ?? null, arrival: f.landing?.arrival?.() ?? null, alt: f.ship ? Math.round(f.ship.alt ?? f.ship.y ?? 0) : null } : null,
      };
    }).catch(() => null);
    const at = Date.now() - t0;
    if (s) {
      if (s.card) card++;
      if (!flew && /#\/fly\//.test(s.hash) && s.gl === 'on' && !s.veil && !s.cover && s.flight) flew = at;
      log.push({ at, ...s });
      console.log(String(at).padStart(6), JSON.stringify(s));
    }
    await page.screenshot({ path: `${out}/film-${String(n++).padStart(3, '0')}-${String(at).padStart(6, '0')}.jpg`, type: 'jpeg', quality: 70, timeout: 60000 }).catch(() => {});
    if (flew && at - flew > 14000) break;
  }
  ok(flew != null, `${body}: the flight came (${flew} ms after the air took the ship)`);
  ok(card === 0, `${body}: no loading card between the dive and the flight (seen in ${card} looks)`);
}
console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
