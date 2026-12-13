/* global window, document */
// Controller smoke for the Minecraft tribute: from its gate through the
// title to play, then inventory navigation and slot actions. Start Vite on
// port 5189 and run with CHROME set to a Chromium executable on this machine.
import { chromium } from 'playwright-core';

const browserPath = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : '/opt/pw-browsers/chromium');
const browser = await chromium.launch({ executablePath: browserPath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const context = await browser.newContext({ viewport: { width: 1100, height: 700 } });
await context.addInitScript((id) => {
  localStorage.setItem('tp-intro', '1');
  localStorage.setItem('tp-worlds', JSON.stringify('load'));
  localStorage.setItem('tp-software', JSON.stringify('on'));
  localStorage.setItem('tp-guide-seen', JSON.stringify(['/dot-matrix/minecraft']));
  window.__testPad = { connected: true, index: 0, id, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__testPad] });
}, process.env.PAD_ID || 'Xbox Wireless Controller');
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const button = async (index, down) => page.evaluate(([i, on]) => { window.__testPad.buttons[i] = { pressed: on, value: Number(on) }; }, [index, down]);
const tap = async (index) => { await button(index, true); await page.waitForTimeout(220); await button(index, false); await page.waitForTimeout(220); };
const focus = () => page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), area: document.activeElement?.dataset?.area, index: document.activeElement?.dataset?.index }));
const until = async (predicate, message, timeout = 300000) => page.waitForFunction(predicate, null, { timeout }).catch(() => { throw new Error(message); });
try {
  await page.goto(`${process.env.BASE || 'http://127.0.0.1:5189'}/#/dot-matrix/minecraft`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await until(() => Boolean([...document.querySelectorAll('button')].find((b) => /Walk the tribute/.test(b.textContent))), 'The tribute gate did not open');
  for (let i = 0; i < 12; i++) {
    if (/Walk the tribute/.test((await focus()).text || '')) break;
    await tap(13);
  }
  if (!/Walk the tribute/.test((await focus()).text || '')) throw new Error(`Could not focus tribute: ${JSON.stringify(await focus())}`);
  await tap(0);
  await until(() => Boolean(document.querySelector('.mc-title .mc-btn')), 'The tribute title did not open');
  await until(() => document.activeElement?.matches('.mc-title .mc-btn'), 'Play was not focused');
  await tap(0);
  await until(() => Boolean(document.querySelector('.mc-hotbar')) && window.__RUNTIME__?.current?.module?.id === 'minecraft', 'The game did not start');
  await tap(3);
  await until(() => Boolean(document.querySelector('.mc-screen[data-pad-menu] .mc-slot')), 'The inventory did not open');
  for (let i = 0; i < 15; i++) {
    const f = await focus();
    if (f.area === 'inv') break;
    await tap(13);
  }
  if ((await focus()).area !== 'inv') throw new Error(`Could not navigate to inventory: ${JSON.stringify(await focus())}`);
  const selected = Number((await focus()).index);
  await page.evaluate((i) => { window.__RUNTIME__.current.world.game.inventory.slots[i] = { item: 'dirt', count: 7, damage: 0 }; }, selected);
  await page.waitForTimeout(400);
  await tap(2);
  const count = () => page.evaluate((i) => window.__RUNTIME__.current.world.game.inventory.slots[i]?.count ?? 0, selected);
  if (await count() !== 3 || !(await page.locator('.mc-held').count())) throw new Error('Square/X did not split the focused stack');
  await tap(0);
  if (await count() !== 7 || (await page.locator('.mc-held').count())) throw new Error('Cross/A did not return the carried stack');
  await tap(1);
  await until(() => !document.querySelector('.mc-screen[data-pad-menu] .mc-slot'), 'The inventory did not close');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Controller gate, title, inventory navigation, split, place and close passed.');
} finally {
  await browser.close();
}
