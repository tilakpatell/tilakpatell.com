/* global window, document */
// Over a fight (scripts/combat-ui-shots.mjs): the universe map with a pack after you, then the Esc menu and each of
// its tabs (read off the page: every [role=tab] in it, in order), the flight settings where a tab or a section names
// them, and the controls as the site’s guide shows them (the ? key), with keys, with a pad in use (a standard pad put
// in navigator.getGamepads, as galaxy-pad-check.mjs does) and by touch (the size’s own).
import { openUniverse } from '../../flight-open.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

const said = () => ({
  dialog: [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getBoundingClientRect().width > 0).length,
  tab: [...document.querySelectorAll('[role=tab][aria-selected="true"]')].map((t) => t.getAttribute('id') ?? t.getAttribute('aria-controls') ?? 'tab').join(' '),
});

export async function run(ctx) {
  const { view, quality } = ctx;
  const opened = await openUniverse(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  await page.evaluate(async () => {
    const d = window.__universeDebug;
    await window.__universe().pose('far-rim');
    d.state.auto = d.state.pending = null;
    d.hunters.clear();
    d.hunters.pack('empire', d.state.ship, { size: 3, ace: false, kinds: ['tie', 'tie', 'tie'], more: 0 });
    for (let i = 0; i < 120; i++) {
      d.state.shield = 100;
      await window.__universe().frames(1);
    }
  });
  await ctx.shot('fight-behind-the-menu', said);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  const opened2 = await page.evaluate(() => [...document.querySelectorAll('[role=dialog], .universe-pause, .hud-menu-sheet')].some((e) => e.getBoundingClientRect().width > 0));
  if (!opened2) {
    ctx.absent('esc-menu', 'Escape opened no dialog over the fight');
  } else {
    await ctx.shot('esc-menu', said);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].filter((t) => t.getBoundingClientRect().width > 0).length);
    for (let i = 0; i < tabs; i++) {
      await page.evaluate((i) => [...document.querySelectorAll('[role=tab]')].filter((t) => t.getBoundingClientRect().width > 0)[i]?.click(), i);
      await page.waitForTimeout(700);
      await ctx.shot(`esc-tab-${i + 1}`, said);
    }
    if (!tabs) ctx.absent('esc-tabs', 'the menu has no tabs on the page');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  }
  // the controls, as the guide shows them: with keys; then with a pad in use
  for (const how of view.touch ? ['touch'] : ['keys', 'pad']) {
    if (how === 'pad')
      await page.evaluate(async () => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
        const pad = { id: 'Standard pad (combat-ui-shots)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, -0.8, 0, 0], buttons };
        window.navigator.getGamepads = () => [pad, null, null, null];
        window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad }));
        await window.__universe().frames(10);
        pad.axes[1] = 0;
        pad.timestamp++;
        await window.__universe().frames(10);
      });
    await page.keyboard.press('Shift+Slash');
    await page.waitForTimeout(1200);
    const guide = await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].some((e) => e.getBoundingClientRect().width > 0));
    if (guide) await ctx.shot(`controls-${how}`, said);
    else ctx.absent(`controls-${how}`, 'the ? key opened no guide over the fight');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  }
}
