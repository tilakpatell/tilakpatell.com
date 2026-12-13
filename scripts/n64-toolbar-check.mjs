/* global window, document */
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';
import assert from 'node:assert/strict';

const [rom, base = 'http://localhost:5422'] = process.argv.slice(2);
if (!rom) throw new Error('Supply the path to an N64 homebrew ROM');
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const id of ['Xbox Controller', 'Sony DualSense']) {
    const page = await browser.newPage();
    await page.addInitScript(id => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-worlds', '"load"');
      const pad = { id, connected: true, index: 0, mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, 'getGamepads', { value: () => window === window.top ? [pad] : window.top.navigator.getGamepads() });
    }, id);
    await page.goto(base + '/?calibrate=off#/dot-matrix', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__DMG__?.sim.g.hero, null, { timeout: 120000 });
    await page.evaluate(async () => {
      const { N64 } = await import('/src/components/dotmatrix/rules.js');
      const hero = window.__DMG__.sim.g.hero;
      Object.assign(hero, {x: (N64.x0 + N64.x1) / 2, y: 0, z: N64.z1 + 1});
      document.querySelector('.dm-stage')?.scrollIntoView();
    });
    await page.getByRole('button', {name: /Play the N64/i}).click();
    await page.locator('.n64[data-mode="overlay"] input[type=file]').setInputFiles(rom);
    await page.waitForSelector('.n64-frame');
    await page.frameLocator('.n64-frame').locator('#game').waitFor({state:'attached'});
    const frame = await (await page.locator('.n64-frame').elementHandle()).contentFrame();
    await frame.waitForFunction(() => document.querySelector('.ejs_gamepad_dropdown')?.selectedOptions[0]?.textContent.toLowerCase().includes(navigator.getGamepads()[0].id.toLowerCase()), null, { timeout: 120000 });
    await frame.locator('canvas').first().click({ position: { x: 5, y: 5 } });
    const before = await frame.evaluate(() => document.activeElement?.className);
    for (const i of [13, 15, 0, 9]) {
      await frame.evaluate(i => { navigator.getGamepads()[0].buttons[i] = { pressed: true, value: 1 }; }, i);
      await page.waitForTimeout(230);
      await frame.evaluate(i => { navigator.getGamepads()[0].buttons[i] = { pressed: false, value: 0 }; }, i);
      await page.waitForTimeout(200);
    }
    const after = await frame.evaluate(() => document.activeElement?.className);
    assert.equal(after, before);
    const native = frame.locator('.ejs_menu_bar .ejs_menu_button');
    const pause = native.filter({hasText: /^Pause$/});
    const play = native.filter({hasText: /^Play$/});
    await pause.click({force:true});
    await play.waitFor({state:'visible'});
    await frame.waitForFunction(() => window.EJS_emulator.paused === true);
    await play.focus();
    await page.keyboard.press('Enter');
    await pause.waitFor({state:'visible'});
    await frame.waitForFunction(() => window.EJS_emulator.paused === false);
    assert(await pause.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Space');
    await play.waitFor({state:'visible'});
    await frame.waitForFunction(() => window.EJS_emulator.paused === true);
    assert(await play.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Space');
    await pause.waitFor({state:'visible'});
    await frame.waitForFunction(() => window.EJS_emulator.paused === false);
    await frame.locator('canvas').first().click({position: {x: 5, y: 5}});
    const set = (indices, pressed) => page.evaluate(([keys, down]) => {
      const pad = navigator.getGamepads()[0];
      for (const k of keys) pad.buttons[k] = {pressed: down, value: Number(down)};
    }, [indices, pressed]);
    await page.waitForTimeout(350);
    await set([8], true);
    await page.waitForTimeout(500);
    assert(await page.evaluate(() => document.activeElement?.matches('.n64-frame')), 'View/Back gave up emulator focus');
    await set([8], false);
    await page.waitForTimeout(350);
    await set([10, 11], true);
    await page.locator('.n64-frame').waitFor({state:'detached', timeout: 10000});
    await set([10, 11], false);
    assert.equal(new URL(page.url()).hash, '#/dot-matrix');
    console.log(id, 'island overlay retained focus on View/Back; both sticks returned to the island; pointer Pause, Enter resume and Space pause/resume passed.');
    await page.close();
  }
} finally { await browser.close(); }
