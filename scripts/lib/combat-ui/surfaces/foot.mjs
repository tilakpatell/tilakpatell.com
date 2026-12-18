/* global window, document */
// On foot (scripts/combat-ui-shots.mjs). What main has: Vader’s training room in the Star Destroyer’s tour
// (runtime/imperial/training.js, opened at `room=training`), and a gun in the hand on a universe ground (the flight
// cluster’s on-foot face, `.fc-foot`: health, the hand’s heat and vent, the abilities’ tiles, the crosshair),
// reached through __universeDebug.startFoot. The saber fight being drawn on another lane’s branch (#3285) is not
// main’s, and is left out.
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from '../../chromium.mjs';
import { openUniverse } from '../../flight-open.mjs';

let browsers = [];
export const close = async () => {
  for (const b of browsers) await b.close();
  browsers = [];
};

const shownCount = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0).length;

export async function run(ctx) {
  const { view, quality } = ctx;
  // the training room
  const screen = { width: view.width, height: view.height };
  const b = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  browsers.push(b);
  const c = await b.newContext({ viewport: screen, screen, ...(view.touch ? { deviceScaleFactor: 1, hasTouch: true, isMobile: true } : {}) });
  await c.addInitScript(() => {
    for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-sound': 'off', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-tour': 'skipped' })) window.localStorage.setItem(k, v);
    window.__tpNoShaderChecks = true;
    window.__tpKeepFrames = true;
  });
  const page = await c.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${ctx.url}/?quality=${quality}#/deathstar/inside?ship=destroyer&room=training`, { waitUntil: 'domcontentloaded', timeout: 300000 });
  const inRoom = await page.waitForFunction(() => window.__imperialTour?.room?.()?.id === 'training' && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
  if (inRoom) {
    await ctx.use(page, errors);
    await page.waitForTimeout(2000);
    await ctx.shot('training-room', () => ({ room: window.__imperialTour.room().id, prompts: [...document.querySelectorAll('.hud-prompt')].length }));
  } else ctx.absent('training-room', 'the tour’s training room never loaded at room=training');

  // a gun in the hand on a universe ground
  const opened = await openUniverse(ctx.url, { viewport: screen, touch: view.touch, quality, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browsers.push(opened.browser);
  await ctx.use(opened.page, opened.errors);
  const afoot = await opened.page.evaluate(async () => {
    const d = window.__universeDebug;
    try {
      await d.startFoot({});
    } catch (e) {
      return `startFoot threw: ${String(e?.message ?? e).slice(0, 100)}`;
    }
    for (let i = 0; i < 600; i++) {
      await window.__universe().frames(1);
      if (document.querySelector('.fc-foot')) return true;
    }
    return 'no on-foot cluster (.fc-foot) after 600 frames';
  });
  if (afoot === true) {
    await ctx.shot('ground-gun', () => ({ foot: Boolean(document.querySelector('.fc-foot')), tiles: shownCount('.fc-foot .hud-power, .fc-foot [data-power]') }));
  } else ctx.absent('ground-gun', `startFoot({}) with no planet named, away from any: ${afoot}; a ground needs a landing the map’s debug cannot make in software GL in reasonable time`);
}
