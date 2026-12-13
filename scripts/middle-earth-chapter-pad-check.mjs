import assert from 'node:assert/strict';
/* global window, document */
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const base = process.argv[2] ?? 'http://localhost:5422';
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const family of ['Xbox Controller', 'Sony DualSense']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(id => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', 'low'); localStorage.setItem('tp-map3d', 'force');
      localStorage.setItem('tp-worlds', '"load"');
      const pad = { index: 0, id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    }, family);
    const button = async (index, on) => page.evaluate(([i, pressed]) => {
      navigator.getGamepads()[0].buttons[i] = { pressed, value: Number(pressed) };
    }, [index, on]);
    async function pressUntil(index, condition) {
      await button(index, true);
      try { await page.waitForFunction(condition, null, {timeout: 15000}); }
      finally { await button(index, false); }
      await page.waitForTimeout(350);
    }
    async function focusChoice(index, selector) {
      for (let attempt = 0; attempt < 4; attempt++) {
        await button(index, true);
        const selected = await page.waitForFunction(s => document.activeElement?.matches(s), selector, {timeout: 2500}).then(() => true, () => false);
        await button(index, false);
        await page.waitForTimeout(350);
        if (selected) return;
      }
      throw new Error(await page.evaluate(() => JSON.stringify({
        focus: document.activeElement?.outerHTML.slice(0,180), modal: [...document.querySelectorAll('[data-pad-menu], [aria-modal=true], #guide-panel, .hud-menu-list')].filter(el => el.getClientRects().length).map(el=>el.className), foreground: document.hasFocus()
      })));
    }
    await page.goto(base + '/?calibrate=off#/middle-earth/bree', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__BREE__?.sim.t > 0, null, { timeout: 90000 });
    await pressUntil(3, () => document.querySelector('.shire-list'));
    const quests = page.locator('.shire-list[role=dialog]');
    await quests.waitFor();
    await focusChoice(13, '.shire-list button');
    await pressUntil(1, () => !document.querySelector('.shire-list'));
    await quests.waitFor({state:'hidden'});
    await page.evaluate(() => {
      const s = window.__BREE__.sim;
      s.mode = 'inside'; s.beat = 'room'; s.talk = null;
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    const room = page.getByRole('dialog', { name: 'The Prancing Pony' });
    await room.waitFor();
    await room.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await focusChoice(13, '.bree-room button');
    await page.evaluate(async () => {
      const { newPour } = await import('/src/components/middleearth/towns/bree/pints.js');
      Object.assign(window.__BREE__.sim, { beat: 'pints', pour: newPour() });
    });
    await page.waitForSelector('.bree-pints');
    await button(0, true);
    await page.waitForFunction(() => window.__BREE__.sim.pour.pouring);
    await button(0, false);
    await page.waitForFunction(() => !window.__BREE__.sim.pour.pouring);
    console.log(family + ' passed Bree quest-list open/cancel, tavern navigation and press/release pouring');
    await page.goto(base + '/?calibrate=off#/middle-earth/rivendell', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__RIVENDELL__?.sim.t > 0, null, { timeout: 90000 });
    await page.evaluate(async () => {
      const { newShards } = await import('/src/components/middleearth/towns/rivendell/rules.js');
      Object.assign(window.__RIVENDELL__.sim, { talk: null, talking: null, mode: 'narsil', shards: newShards(1) });
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    await page.waitForSelector('.riv-shard');
    await page.waitForTimeout(900);
    await focusChoice(15, '.riv-shard');
    const shard = await page.evaluate(() => [...document.querySelectorAll('.riv-shard')].indexOf(document.activeElement));
    assert(shard >= 0, 'D-pad focuses a shard');
    await pressUntil(0, () => window.__RIVENDELL__.sim.shards.held != null);
    assert.equal(await page.evaluate(() => window.__RIVENDELL__.sim.shards.held), shard);
    await page.keyboard.press(String(shard + 1));
    await page.waitForFunction(() => window.__RIVENDELL__.sim.shards.held == null || window.__RIVENDELL__.sim.shards.held < 0);
    console.log(family + ' passed Narsil shard selection and immediate keyboard handoff');
    await page.close();
  }
} finally {
  await browser.close();
}
