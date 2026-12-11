/* global window, document */
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.BASE || 'http://127.0.0.1:5173';
const flat = process.env.FLAT === '1';
const only = process.env.ONLY?.split(',');
const profiles = ['Xbox One Controller', 'DualSense Wireless Controller'];
const games = [
  ['workshop', 'repulsor', 'Suit up'],
  ['lawn', 'lawn', 'Lift the hammer'],
  ['range', 'trickshot', 'Pick up the bow'],
  ['operations', 'widow', 'Go in'],
  ['training', 'ricochet', /Room 1,/],
  ['gate', 'thwip', 'Swing'],
  ['hangar', 'tesseract', 'Fly leg 1'],
  ['lab', 'smash', 'Hulk out'],
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME || chromium.executablePath(),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

function seed({ game, flat, id }) {
  const settings = {
    'tp-intro': 1, 'tp-start': 'classic', 'tp-tour': 'skipped', 'tp-worlds': 'load',
    'tp-software': 'on', ['tp-hq-3d-' + game]: flat ? 'off' : 'on',
  };
  for (const [name, value] of Object.entries(settings)) localStorage.setItem(name, JSON.stringify(value));
  window.testPad = {
    connected: true, mapping: 'standard', index: 0, id, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] });
  window.handledKeys = [];
  window.addEventListener('keydown', e => {
    if (e.target.matches('.hq-screen') && e.defaultPrevented) {
      window.handledKeys.push({ key: e.key, user: e.isTrusted });
    }
  });
}

function setButton(page, index, pressed) {
  return page.evaluate(([i, down]) => {
    window.testPad.buttons[i] = { pressed: down, value: Number(down) };
  }, [index, pressed]);
}

async function shootFlatTargets(page, room) {
  const right = room.getByRole('button', { name: 'Right target' });
  await right.waitFor();
  await right.focus();
  for (const [index, id] of profiles.entries()) {
    await page.evaluate(([i, name]) => Object.assign(window.testPad, { index: i, id: name }), [index, id]);
    await page.waitForTimeout(250);
    await setButton(page, 0, true);
    await room.locator('.range-arrow').nth(index).waitFor();
    await setButton(page, 0, false);
    await page.waitForTimeout(150);
  }
  await room.getByRole('button', { name: 'Middle target' }).press('Enter');
  await room.locator('.range-arrow').nth(2).waitFor();
  await room.getByRole('img', { name: 'An archery range with three targets' }).click({ position: { x: 20, y: 40 } });
  await room.locator('.range-arrow').nth(3).waitFor();
  console.log('PASS', 'simple archery range', 'both controllers, keyboard and mouse');
}

async function play(page, slug, game, start) {
  await page.addInitScript(seed, { game, flat, id: profiles[0] });
  await page.goto(base + '/?quality=low#/avengers/' + slug, { waitUntil: 'domcontentloaded' });
  const room = page.locator('.cw-place');
  if (flat && game === 'trickshot') return shootFlatTargets(page, room);
  const button = room.getByRole('button', { name: start, exact: typeof start === 'string' }).last();
  await button.waitFor({ timeout: 120000 });
  if (!flat) await room.locator('.hq-canvas[data-on]').waitFor({ timeout: 100000 });
  // Position focus at the named entrance. The real shell consumes the start press.
  await page.waitForTimeout(350);
  await button.focus();
  await setButton(page, 0, true);
  await room.locator('.hq-full[data-pad-keys]').waitFor({ timeout: 10000 });
  await setButton(page, 0, false);
  // The default throw can clear Ricochet's first room before the keyboard takes over.
  const action = game === 'ricochet' ? 'ArrowLeft' : game === 'smash' ? 'ArrowUp' : ' ';
  const actionButton = game === 'ricochet' ? 14 : 0;
  for (const [index, id] of profiles.entries()) {
    await page.evaluate(([i, name]) => {
      Object.assign(window.testPad, { index: i, id: name });
      window.handledKeys = [];
      window.dispatchEvent(new Event('gamepadconnected'));
    }, [index, id]);
    await page.waitForTimeout(300);
    await setButton(page, actionButton, true);
    await page.waitForFunction(key => window.handledKeys.some(e => e.key === key && !e.user), action, { timeout: 4500 });
    if (game === 'repulsor') assert.equal(await page.evaluate(() => window.__HQ__.repulsor.state.input.firing), true);
    await setButton(page, actionButton, false);
    await page.waitForTimeout(175);
    if (game === 'repulsor') assert.equal(await page.evaluate(() => window.__HQ__.repulsor.state.input.firing), false);
    await page.keyboard.press(game === 'smash' ? 'ArrowLeft' : 'ArrowRight');
    await page.waitForFunction(() => window.handledKeys.some(e => e.user), null, { timeout: 3000 });
    console.log('PASS', game, id, 'mission action and keyboard handoff');
  }
  const pause = room.locator('[data-pad-pause]');
  if (await pause.count()) {
    await setButton(page, 9, true);
    await room.locator('[data-pad-pause][aria-pressed="true"]').waitFor({ timeout: 5000 });
    await setButton(page, 9, false);
    await pause.click();
    await room.locator('[data-pad-pause][aria-pressed="false"]').waitFor();
    console.log('PASS', game, 'controller pause and mouse resume');
  }
  if (flat && game === 'ricochet') {
    await page.keyboard.press('r');
    // The resumed stage arms after its first neutral controller poll.
    await page.waitForTimeout(180);
    await setButton(page, 0, true);
    await room.getByText('Room 1 clear', { exact: true }).waitFor({ timeout: 12000 });
    await setButton(page, 0, false);
    console.log('PASS', game, 'first room cleared with a controller throw');
  }
}

const failed = [];
try {
  for (const [slug, game, start] of games) {
    if ((only && !only.includes(game)) || (flat && !['widow', 'ricochet', 'trickshot'].includes(game))) continue;
    const page = await browser.newPage({ viewport: { width: 1100, height: 780 } });
    try {
      await play(page, slug, game, start);
    } catch (error) {
      failed.push(game);
      const details = await page.evaluate(() => ({
        focus: document.activeElement.outerHTML.slice(0, 180),
        room: document.querySelector('.cw-place')?.innerText.slice(-850),
        bindings: document.querySelector('.hq-full')?.dataset.padKeys,
      }));
      console.error('FAIL', game, error.message, details);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(failed, []);
