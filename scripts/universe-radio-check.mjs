/* global window, document */
// Exercise the normal flight frame with a reproducible nearby visitor.
// BASE points to Vite. CHROME optionally selects a Chromium executable.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: process.env.CHROME || chromium.executablePath(),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    for (const [key, value] of Object.entries({ 'tp-intro': 1, 'tp-start': 'universe', 'tp-universe-ship': 'xwing', 'tp-software': 'on', 'tp-worlds': 'load', 'tp-tour': 'skipped' })) localStorage.setItem(key, JSON.stringify(value));
    const pad = { id: 'DualSense Wireless Controller', connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.radioButton = (i, held) => { pad.buttons[i] = { pressed: held, value: Number(held) }; };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  });
  await page.goto((process.env.BASE || 'http://localhost:5173') + '/?quality=low#/universe');
  await page.waitForFunction(() => window.__universeDebug?.npcs && window.__universeDebug.state.ship, null, { timeout: 90000 });
  await page.evaluate(() => {
    const d = window.__universeDebug;
    d.state.auto = null;
    d.teleport(0, 60, 340, 0, 0);
    // A stationary merchant remains here until the player acts.
    d.npcs.clear();
    d.npcs.add(d.NPCS.lando, { x: 0, y: 60, z: 316 }, { established: true });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const button = (i, on) => page.evaluate(([index, held]) => window.radioButton(index, held), [i, on]);
  // A short look wakes the flight HUD and selects controller prompts.
  // Wait for the scene to finish its entry and offer a reachable contact.
  await page.evaluate(() => { navigator.getGamepads()[0].axes[0] = 0.2; });
  await page.waitForFunction(() => document.body.textContent.includes('Hold L2 to hail'), null, { timeout: 45000 });
  await page.evaluate(() => { navigator.getGamepads()[0].axes[0] = 0; });
  await page.waitForTimeout(300);
  await button(6, true);
  await page.waitForFunction(() => document.body.textContent.includes('Request standby'), null, { timeout: 20000 }).catch(async err => {
    console.error(await page.evaluate(() => {
      const { state, npcs } = window.__universeDebug;
      return { focused: document.hasFocus(), ship: state.ship, at: state.at, view: state.view, held: state.held,
        visitors: npcs.live.map(m => ({ id: m.n, pos: m.pos, leaving: m.leaving })), note: state.note,
        prompt: document.querySelector('.universe-prompt')?.textContent, dialogs: [...document.querySelectorAll('[role=dialog]')].map(el => el.getAttribute('aria-label')) };
    }));
    throw err;
  });
  await button(2, true);
  await page.waitForFunction(() => window.__universeDebug.npcs.live.some(m => m.memory.radioFamiliar));
  await button(2, false);
  await button(3, true);
  await page.waitForFunction(() => window.__universeDebug.npcs.live.some(m => m.leaving && m.memory.radioWary));
  assert.deepEqual(errors, []);
  console.log('DualSense layout: held L2 hailed Lando, Square greeted him and Triangle caused his retreat.');
} finally {
  await browser.close();
}
