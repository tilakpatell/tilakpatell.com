/* global window, document */
// Other worlds’ fight HUDs, one frame each for the count and no states (scripts/combat-ui-shots.mjs): nobody is
// redesigning these now; they are counted so the lane’s numbers have neighbours. Each is opened by its address and
// shot once it has drawn; one that has not drawn in two minutes is written absent.
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from '../../chromium.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const PLACES = [
  ['galaxy-surface-battle', '#/galaxy/tatooine/surface'],
  ['deathstar-trench', '#/deathstar'],
  ['hogwarts', '#/hogwarts'],
  ['cybertron', '#/cybertron'],
  ['avengers-training', '#/avengers/compound/training'],
];

export async function run(ctx) {
  const { view, quality } = ctx;
  const screen = { width: view.width, height: view.height };
  browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
  for (const [name, hash] of PLACES) {
    const c = await browser.newContext({ viewport: screen, screen, ...(view.touch ? { deviceScaleFactor: 1, hasTouch: true, isMobile: true } : {}) });
    await c.addInitScript(() => {
      for (const [k, v] of Object.entries({ 'tp-intro': '1', 'tp-sound': 'off', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-tour': '"skipped"', 'tp-3d': 'on' })) window.localStorage.setItem(k, v);
      window.sessionStorage.setItem('tp-gl-anyway', 'true');
      window.__tpKeepFrames = true;
    });
    const page = await c.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    try {
      await page.goto(`${ctx.url}/?quality=${quality}${hash}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      const drew = await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((cv) => cv.width * cv.height > 0.25 * window.innerWidth * window.innerHeight), null, { timeout: 120000, polling: 500 }).then(() => true, () => false);
      if (!drew) ctx.absent(name, `${hash} drew no canvas in two minutes`);
      else {
        await page.waitForTimeout(8000);
        await ctx.use(page, errors);
        await ctx.shot(name, () => ({ hash: window.location.hash }));
      }
    } catch (e) {
      ctx.absent(name, `${hash}: ${String(e?.message ?? e).slice(0, 120)}`);
    }
    await c.close();
  }
}
