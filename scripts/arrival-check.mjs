/* global window, document, getComputedStyle, MutationObserver */
// A browser check of the way in from the universe map (jumps/WayCover.jsx, arrival.js,
// universe/playAs.js). With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/arrival-check.mjs [--world office] [--page projects]
// 1. A world, dived into from just off its air: under the cover the cloud goes on falling by, the card
//    says who you are there now (the crew's names giving way to theirs), and once the world has
//    drawn the cloud parts from the middle onto it.
// 2. A station, gone straight into from the nav map: its page flies up to the screen as the colour goes.
// 3. The card, still, over a light page (a picture of it for review; see the step).
// Pictures of each go to OUT. Headless Chromium draws in software, slowly: a picture is the
// frame nearest the moment asked for.
import { chromium } from 'playwright-core';
import { byId } from '../src/components/universe/universes.js';
import { PLAY_AS } from '../src/components/universe/playAs.js';
import { ARRIVAL } from '../src/components/jumps/arrival.js';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const world = flag('--world', 'office');
const station = flag('--page', 'projects');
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
await ctx.addInitScript(() => {
  window.__way = [];
  const note = (what) => window.__way.push({ what, at: performance.now() });
  new MutationObserver(() => {
    const c = document.querySelector('.way-cover');
    const now = c ? `${c.dataset.how ?? 'none'}${c.hasAttribute('data-on') ? ' on' : ''}${c.hasAttribute('data-part') ? ' part' : ''}` : 'gone';
    if (window.__way.at(-1)?.what !== now) note(now);
    const fly = document.documentElement.dataset.arrive ?? 'still';
    if (window.__flyWas !== fly) note(`page ${(window.__flyWas = fly)}`);
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-on', 'data-part', 'data-how', 'data-arrive'] });
});
const page = await ctx.newPage();
const log = () => page.evaluate(() => window.__way.map((e) => `${e.what}@${Math.round(e.at)}`));
const saw = (what) => page.evaluate((w) => window.__way.some((e) => e.what === w), what);
page.on('pageerror', (e) => errors.push(String(e)));
// (a host the sandbox's proxy refuses, that a page embeds — a GIF, a contributions chart — is
// the sandbox's, not the way in's)
page.on('console', (m) => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && errors.push(`${m.type()}: ${m.text()}`));
const shot = (name) => page.screenshot({ path: `${out}/arrival-${name}.png`, timeout: 180000 }).catch((e) => errors.push(`shot ${name}: ${e.message}`));
const until = (fn, arg, timeout = 300000) =>
  page
    .waitForFunction(fn, arg, { timeout, polling: 30 })
    .then(() => true)
    .catch(() => false);
const at = (route) => page.evaluate(() => window.location.hash.replace(/^#/, '').replace(/\?.*$/, '')).then((h) => h === route);
const open = async (id) => {
  await page.goto(`${base}/?quality=mid#/universe/${id}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const up = await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model);
  await until(() => !document.body.textContent.includes('Charting the universe'), null, 600000);
  await page.waitForTimeout(2000);
  return up;
};

// 1. Into a world
const u = byId(world);
ok(await open(world), `${world}: the map came up`);
await page.keyboard.press('w');
await until(() => window.__universeDebug.state.clock > 0.5);
ok(await page.evaluate((id) => window.__universeDebug.diveAt(id, 5.5), world), `${world}: put just off its air at cruise, and down`);
ok(await until((r) => window.location.hash.startsWith(`#${r}`), u.to), `${world}: on into ${u.to}`);
const covered = await until(() => document.querySelector('.way-cover[data-on][data-how="world"]'));
ok(covered, `${world}: its page came up under the cloud`);
const t0 = Date.now();
const wisps = await page.evaluate(() => document.querySelectorAll('.way-cover .way-wisp').length);
ok(wisps === ARRIVAL.wisps, `${world}: the cloud falling by (${wisps} wisps)`);
await page.waitForTimeout(250);
await shot(`${world}-1-cloud`);
const card = await page.evaluate(() => ({
  was: document.querySelector('.way-card-was')?.textContent ?? null,
  as: document.querySelector('.way-card-as')?.textContent ?? null,
  in: document.querySelector('.way-card-in')?.textContent ?? null,
}));
ok(card.as === (PLAY_AS[world] ?? null) && card.was === 'Han and Chewie', `${world}: the card (${JSON.stringify(card)})`);
// (the card whole, by the page's own clock: 1.05 s after the page came up under the cloud)
await until(() => {
  const on = window.__way.find((e) => e.what === 'world on');
  return on && performance.now() - on.at >= 1100;
}, null, 20000);
const whole = await page.evaluate(() => Boolean(document.querySelector('.way-cover[data-on]:not([data-part]) .way-card-as')));
await shot(`${world}-2-card`);
ok(whole, `${world}: the card whole under the cloud before it parts`);
const parted = await until(() => document.querySelector('.way-cover[data-part]') || !document.querySelector('.way-cover'), null, 60000);
const held = Date.now() - t0;
if (await page.evaluate(() => Boolean(document.querySelector('.way-cover[data-part]')))) await shot(`${world}-3-part`);
ok(await until(() => !document.querySelector('.way-cover'), null, 20000), `${world}: and is gone (held ${held} ms)`);
ok(parted && (await saw('world on part')), `${world}: the cloud parted onto it once it had drawn (${(await log()).join(', ')})`);
// (a world slower than the cover's wait shows its own loading line once the cloud has gone: in
// software GL, most are; its picture waits for the world)
await until(() => !document.querySelector('main .loading-veil:not(.is-done)'), null, 600000);
await page.waitForTimeout(1500);
await shot(`${world}-4-world`);
ok(await at(u.to), `${world}: in ${u.to}`);

// 2. Into a station's page
const s = byId(station);
ok(await open(station), `${station}: the map came up beside it`);
await page.keyboard.press('m');
await until(() => document.querySelector('.navmap'), null, 120000);
await page.locator('.navmap-place', { hasText: s.label }).first().click({ timeout: 60000 });
ok(await until(() => document.querySelector('.navmap-enter'), null, 120000), `${station}: the nav map’s way straight in`);
await page.click('.navmap-enter', { timeout: 60000 });
ok(await until((r) => window.location.hash.startsWith(`#${r}`), s.to), `${station}: on into ${s.to}`);
ok(await until(() => document.querySelector('.way-cover[data-how="page"]')), `${station}: under its colour`);
await until(() => document.documentElement.dataset.arrive === 'fly' || !document.querySelector('.way-cover'), null, 60000);
if (await page.evaluate(() => document.documentElement.dataset.arrive === 'fly')) await shot(`${station}-1-fly`);
ok(await until(() => !document.documentElement.dataset.arrive && !document.querySelector('.way-cover'), null, 20000), `${station}: and is itself`);
ok(await saw('page fly'), `${station}: its page flew up to the screen (${(await log()).slice(-6).join(', ')})`);
await shot(`${station}-2-page`);
const transform = await page.evaluate(() => getComputedStyle(document.querySelector('#main')).transform);
ok(transform === 'none', `${station}: nothing left on it (${transform})`);

// 3. The card, still: the same cover and card taken over a light page, as the map's dive takes it
// (the cover module the page itself runs, by the address it was loaded from: the dev server stamps
// a changed module's address, and another copy of it would hold a cover nobody shows), so software
// GL can shoot it while it is up; over Scranton being made, a picture takes longer than the card is
await page.evaluate(() => {
  window.location.hash = '#/experience';
});
await until(() => window.location.hash.startsWith('#/experience') && document.querySelector('main h1'), null, 120000);
await page.waitForTimeout(1500);
await page.evaluate(async (a) => {
  const url = performance
    .getEntriesByType('resource')
    .map((e) => e.name)
    .find((n) => /\/jumps\/wayCover\.js(\?|$)/.test(n));
  const m = await import(/* @vite-ignore */ url);
  m.coverWay('#9cc2f0', a);
  window.location.hash = '#/contact';
}, { how: 'world', was: 'Han and Chewie', as: PLAY_AS[world] ?? 'Jim Halpert', world: u.world ?? u.label });
ok(await until(() => document.querySelector('.way-cover[data-on] .way-card-as'), null, 30000), 'the card, still: up');
await page.waitForTimeout(900);
await shot(`${world}-5-card-still`);
ok(await page.evaluate(() => Boolean(document.querySelector('.way-cover[data-on]'))), 'the card, still: up as it was shot');
ok(await until(() => !document.querySelector('.way-cover'), null, 20000), 'the card, still: and gone once read');

ok(errors.length === 0, `no errors${errors.length ? `: ${errors.slice(0, 4).join(' | ')}` : ''}`);
await browser.close();
process.exit(failed ? 1 : 0);
