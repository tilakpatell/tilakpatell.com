/* global window, document */
// Mocked controller check for the Invincible page. Start Vite on port 5193,
// then run this script; CHROME and BASE may select a browser and server.
import { chromium } from 'playwright-core';
const browserPath = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : '/opt/pw-browsers/chromium');
const browser = await chromium.launch({ executablePath: browserPath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
await ctx.addInitScript(() => {
  localStorage.setItem('tp-intro', '1'); localStorage.setItem('tp-start', '"classic"'); localStorage.setItem('tp-tour', '"skipped"'); localStorage.setItem('tp-worlds', '"load"'); localStorage.setItem('tp-software', '"on"');
  window.pad = { connected: true, index: 0, id: 'Xbox Wireless Controller', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.pad] });
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const tap = async (i) => { await page.evaluate((n) => { window.pad.buttons[n] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(200); await page.evaluate((n) => { window.pad.buttons[n] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(200); };
try {
  await page.goto(`${process.env.BASE || 'http://127.0.0.1:5193'}/#/invincible`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.dispatchEvent(new Event('gamepadconnected')));
  await page.waitForSelector('.inv-page .inv-actions button', { timeout: 60000 });
  await page.waitForTimeout(400);
  for (let i = 0; i < 15; i++) {
    if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Hit it') break;
    await tap(13);
  }
  if ((await page.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Hit it') throw new Error('Could not focus Hit it with the controller');
  await tap(0);
  if ((await page.locator('.inv-count-n').textContent()).trim() !== '1') throw new Error('Controller activation did not hit the title');
  // Focus the range to check its control-specific action; navigation to the
  // page's first action is exercised above.
  await page.locator('.inv-run-range-input').focus();
  await tap(15);
  if (await page.locator('.inv-run-range-input').inputValue() !== '2') throw new Error('D-pad right did not advance the issue');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Invincible controller focus, activation and issue slider passed.');
} finally { await browser.close(); }
