/* global window, document */
// How the flight checks open a map in a browser, against a dev server already up (scripts/flight-probe.mjs,
// scripts/incoming-check.mjs): the universe map as universe-check.mjs opens it, at low, and the galaxy straight
// into a system, as galaxy-pad-check.mjs does, each with the flight checks' hands put in the page
// (flight-probes.mjs's pageScript). `viewport` and `touch` (a tablet: touch events, a coarse pointer) for the
// checks that want a tablet; `store` (key → string) saves put in before the page opens; a Chromium: CHROMIUM (CHROME for the galaxy's), else the container's.
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { pageScript } from './flight-probes.mjs';

const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'];
const context = (browser, viewport, touch) => browser.newContext({ viewport, ...(touch ? { deviceScaleFactor: 1, hasTouch: true, isMobile: true } : {}) });

// ── the universe map, as universe-check.mjs opens it, at low ──
// (`quality`: the level, Low unless said)
export async function openUniverse(url, { viewport = { width: 1280, height: 720 }, touch = false, store = null, quality = 'low' } = {}) {
  const exe = process.env.CHROMIUM ?? ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ARGS });
  const ctx = await context(browser, viewport, touch);
  await ctx.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', '"falcon"');
    window.localStorage.setItem('tp-sound', 'off');
    window.__tpKeepFrames = true;
  });
  if (store) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) window.localStorage.setItem(k, v); }, store); // (the caller's saves, over the opener's own)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  await ctx.addInitScript((q) => window.localStorage.setItem('tp-quality', q), quality);
  await page.goto(`${url}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  await page.addScriptTag({ content: pageScript() });
  return { browser, page, errors };
}

// ── the galaxy, as galaxy-hud-check opens it ──
// (straight into a system, as galaxy-pad-check.mjs opens it: galaxy-hud-check's opener waits for a ship's
// button, "An X-wing", that the galaxy's page no longer shows, so every galaxy scenario here timed out)
export async function openGalaxy(url, { viewport = { width: 1440, height: 900 }, touch = false, store = null } = {}) {
  const exe = process.env.CHROME ?? process.env.CHROMIUM ?? ['/opt/pw-browsers/chromium'].find(existsSync);
  const browser = await chromium.launch({ executablePath: exe, args: ARGS });
  const ctx = await context(browser, viewport, touch);
  await ctx.addInitScript(() => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': '"xwing"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-3d': 'on' })) window.localStorage.setItem(k, v);
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
  });
  if (store) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) window.localStorage.setItem(k, v); }, store); // (the caller's saves, over the opener's own)
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/GPU stall|swiftshader|WebGL|403/i.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await page.goto(`${url}/?quality=low#/galaxy/tatooine`, { timeout: 300000 });
  await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump, null, { timeout: 300000, polling: 500 });
  await page.waitForFunction(() => !document.body.innerText.includes('Tuning for this screen'), null, { timeout: 200000, polling: 1000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.addScriptTag({ content: pageScript() });
  return { browser, page, errors };
}
