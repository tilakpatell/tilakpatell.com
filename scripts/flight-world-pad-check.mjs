/* global window, document, location, requestAnimationFrame, MutationObserver */
// PORT=5173 CHROME=/path/to/chrome node scripts/flight-world-pad-check.mjs xbox earth
// Repeat with ps5. The browser permissions and selectors are the site's own.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const [, , device = 'xbox', scenario = 'mission'] = process.argv;
const ps = device === 'ps5';
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : process.platform === 'win32' ? { channel: 'msedge' } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript((playstation) => {
  const saved = { 'tp-intro': 1, 'tp-start': 'classic', 'tp-worlds': 'load', 'tp-software': 'on', 'tp-tour': 'skipped', 'tp-universe-online': 'off', 'tp-universe-ship': 'xwing' };
  for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value));
  sessionStorage.setItem('tp-gl-anyway', 'true');
  sessionStorage.setItem('tp-galaxy-intro', '1');
  window.probePad = { buttons: Array(17).fill(0), axes: [0, 0, 0, 0] };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [{
    connected: true, mapping: 'standard', index: 0, id: playstation ? 'DualSense Wireless Controller' : 'Xbox One Controller',
    axes: window.probePad.axes, buttons: window.probePad.buttons.map(value => ({ value, pressed: !!value, touched: !!value })),
  }] });
}, ps);
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 100000, polling: 100 });
const go = route => page.goto(`http://127.0.0.1:${process.env.PORT || '5173'}/?quality=low&gpu=webgl#${route}`, { waitUntil: 'commit', timeout: 100000 });
async function key(i, down) {
  await page.evaluate(([index, value]) => { window.probePad.buttons[index] = value; }, [i, Number(down)]);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.waitForTimeout(200);
}
async function tap(i) { await key(i, true); await key(i, false); }
async function mission() {
  await go('/galaxy/dagobah/mission');
  const brief = page.locator('.mission-page[data-pad-menu]');
  await brief.waitFor();
  await page.waitForTimeout(400);
  await tap(13);
  await wait(() => !!document.activeElement.closest('.mission-page'));
  const crawl = brief.getByRole('button', { name: /play its opening crawl/i });
  await crawl.focus(); // keyboard can hand the selected briefing control to the pad
  await tap(0);
  await page.getByRole('dialog', { name: 'Opening crawl' }).waitFor();
  await tap(1);
  await page.getByRole('dialog', { name: 'Opening crawl' }).waitFor({ state: 'detached' });
  await page.waitForTimeout(250);
  await tap(1);
  await wait(() => location.hash === '#/galaxy/dagobah');
}
async function earth() {
  await go('/earth');
  await wait(() => window.__RUNTIME__?.current?.module?.id === 'earth' && !!window.__RUNTIME__.current.world);
  await page.waitForTimeout(500);
  await tap(3);
  const passport = page.locator('.earth-passport');
  await passport.waitFor();
  const fly = passport.getByRole('button', { name: 'Fly here', exact: true }).first();
  await fly.focus();
  await tap(0);
  await passport.waitFor({ state: 'detached' });
  await page.keyboard.press('p');
  await passport.waitFor();
  await tap(1);
  await passport.waitFor({ state: 'detached' });
}
async function curve() {
  await go('/curve');
  await wait(() => window.__RUNTIME__?.status === 'on' && !!window.__CURVE__);
  await page.waitForTimeout(400);
  await tap(12);
  const picker = page.locator('.curve-picker');
  await picker.waitFor();
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  await page.keyboard.press('j');
  await picker.waitFor();
  await page.keyboard.down('w');
  assert.ok(!await page.evaluate(() => window.__CURVE__.keys.up), 'picker owns the keyboard');
  await page.keyboard.up('w');
  await page.waitForTimeout(450);
  await tap(1);
  await picker.waitFor({ state: 'detached' });
}
async function galaxy() {
  await go('/galaxy/dagobah');
  await wait(() => window.__galaxyDebug?.state?.ship && !document.querySelector('.loading-veil:not(.is-done)'));
  await page.evaluate(() => { window.probePad.axes[1] = -1; });
  await wait(() => window.__galaxyDebug.state.ship.speed > 2);
  await page.evaluate(() => { window.probePad.axes[1] = 0; });
  await tap(15);
  const map = page.locator('.holomap[role="dialog"]');
  await map.waitFor();
  await page.keyboard.press('m');
  await map.waitFor({ state: 'detached' });
}
async function surface() {
  await go('/galaxy/tatooine/surface');
  const deadline = Date.now() + 210000;
  while (Date.now() < deadline) {
    if (await page.evaluate(() => window.__surface?.()?.t > 2 && !!window.__surfaceScene?.life.find('owen'))) break;
    for (const name of ['Skip the basics', 'Go in anyway']) {
      // Either card may disappear on its own while the renderer finishes.
      const button = page.getByRole('button', { name, exact: true }).first();
      if (await button.isVisible()) await button.click({ timeout: 1000 }).catch(() => {});
    }
    if (await page.getByText('Any key to skip', { exact: true }).first().isVisible()) await page.keyboard.press('Space');
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => {
    const a = window.__surfaceScene.life.find('owen');
    window.__surfaceScene.put(a.b.x + 2, a.b.z);
  });
  await wait(() => !!window.__surfaceScene.life.find('owen').fig);
  const near = async () => {
    await page.evaluate(() => {
      const a = window.__surfaceScene.life.find('owen');
      window.__surfaceDo('teleport', a.b.x + 1.8, a.b.z, Math.PI * 1.5, a.holder.position.y, 0.2);
    });
    await page.locator('[data-npc-social-open]').waitFor();
  };
  await near();
  await tap(3);
  const panel = page.locator('.surface-social-choices');
  await panel.waitFor();
  await panel.getByRole('button', { name: 'Greet' }).click();
  await panel.waitFor({ state: 'detached' });
  await near();
  await page.keyboard.press('e');
  await wait(() => window.__surface()?.quest?.id === 'converters');
  // Only positioning uses the dev hook. Physical pickup and conversation
  // events go through the same frame and input paths as ordinary walking.
  for (const [index, position] of [[-30, 322], [-8, 342], [-12, 318]].entries()) {
    await page.evaluate(([x, z]) => window.__surfaceDo('teleport', x, z), position);
    await page.waitForFunction((count) => {
      const quest = window.__surface()?.quest;
      return quest?.step === 1 || quest?.count >= count;
    }, index + 1);
  }
  await page.evaluate(() => window.__surfaceDo('teleport', -154, 144));
  await wait(() => /Fit the power converters/.test(window.__surface()?.prompt));
  await tap(2);
  await wait(() => window.__surface()?.quest == null && window.__surfaceScene.life.find('owen').disposition.save().helped.includes('converters'));
}
async function universe() {
  await go('/universe');
  await wait(() => window.__universeDebug?.state?.model && !document.querySelector('.loading-veil:not(.is-done)'));
  await page.evaluate(() => window.__universeDebug.startFoot({ id: 'middleearth' }));
  await wait(() => window.__universeDebug.foot.debug?.me && window.__universeDebug.foot.spots.some(s => s.resident?.name === 'Gandalf'));
  await page.evaluate(() => {
    const foot = window.__universeDebug.foot, s = foot.spots.find(s => s.resident?.name === 'Gandalf');
    foot.debug.phase = 'walk';
    foot.debug.me = { ...foot.debug.me, n: s.n, h: 0, vh: 0, speed: 0, side: 0 };
  });
  await wait(() => window.__universeDebug.foot.nearbyResident()?.name === 'Gandalf');
  await wait(() => /Gandalf/.test(document.querySelector('.universe-prompt')?.textContent));
  await page.waitForTimeout(500);
  await key(6, true); await wait(() => document.querySelector('.universe-prompt')?.textContent.includes('Challenge'));
  await tap(3); await key(6, false);
  await wait(() => /ask|step|space|distance|turn|away/i.test(document.querySelector('.universe-prompt')?.textContent || ''));
  await page.keyboard.down('AltLeft'); await page.keyboard.press('1'); await page.keyboard.up('AltLeft');
  await wait(() => document.querySelector('.universe-prompt')?.textContent.includes('declines to talk'));
}
async function music() {
  await go('/music');
  const drums = page.locator('.tabla-play').first();
  await drums.waitFor();
  // A real keyboard gesture grants audio permission in browsers with
  // autoplay gating. The following notes and group switches are all on pad.
  const focus = async (el) => { await el.focus(); await page.waitForTimeout(250); };
  const strokes = () => page.evaluate(() => window.probeStrokes);
  await focus(drums);
  await page.keyboard.press('h');
  await drums.evaluate(el => {
    window.probeStrokes = 0;
    new MutationObserver(records => {
      for (const record of records) for (const item of record.addedNodes) {
        if (item.matches?.('.tb2-drum[data-struck]')) window.probeStrokes++;
      }
    }).observe(el, { childList: true, subtree: true });
  });
  await focus(drums);
  await tap(0);
  await wait(() => window.probeStrokes > 0);
  await tap(5);
  await wait(() => document.querySelector('.tabla-play')?.innerText.includes('group (2)'));
  const previous = await strokes();
  await focus(drums.locator('.tabla-pad').first());
  await tap(0);
  await wait(n => window.probeStrokes > n, previous);
  const reeds = page.locator('.harmonium-keys').first();
  await focus(reeds);
  await key(2, true);
  await wait(() => !!document.querySelector('.harmonium-keys [data-down]'));
  await key(2, false);
  await wait(() => !document.querySelector('.harmonium-keys [data-down]'));
  await focus(page.locator('.sitar-neck-svg').first());
  await tap(2);
  await wait(() => !!document.querySelector('.sitar-neck-svg [data-lit]'));
  await focus(page.locator('.jal-svg').first());
  await tap(3);
  await wait(() => !!document.querySelector('.jal-svg .jal-ripple'));
}
async function invincible() {
  await go('/invincible');
  await page.locator('.inv-actions button').first().waitFor();
  await page.waitForTimeout(400);
  const files = page.locator('.inv-file');
  await files.first().focus();
  await tap(0);
  await tap(15);
  if (!await files.nth(1).evaluate(el => document.activeElement === el)) await files.nth(1).focus();
  await tap(0);
  await page.locator('.inv-fight').focus();
  await tap(0);
  await wait(() => !!document.querySelector('.inv-round[data-winner]'));
  await page.locator('.inv-quiz-option').first().focus();
  for (let n = 0; n < 8; n++) {
    await wait(() => document.activeElement?.matches('.inv-quiz-option'));
    await tap(0);
    await page.locator('.inv-quiz-after button').focus();
    await tap(0);
  }
  await page.locator('.inv-quiz-score').waitFor();
  await wait(() => document.activeElement?.matches('.inv-quiz[data-done] button'));
  await tap(0);
  await wait(() => document.querySelector('.inv-quiz-n')?.textContent.includes('Question 1'));
  await wait(() => document.activeElement?.matches('.inv-quiz-option'));
}
async function courtyard() {
  await go('/music');
  const stage = page.locator('.mw-stage');
  await stage.focus();
  await wait(() => !!window.__MUSIC_WORLD__?.sim && !!document.querySelector('.mw-canvas[data-on]'));
  // Place the player in reach. Use the normal contextual action to sit down.
  await page.evaluate(() => {
    const s = window.__MUSIC_WORLD__.sim;
    s.h = { ...s.h, x: -1.4, z: -3, vx: 0, vz: 0 };
    s.yaw = 0;
  });
  await wait(() => window.__MUSIC_WORLD__.sim.near === 'tabla');
  await page.keyboard.press('Shift');
  await tap(2);
  const panel = page.locator('#mw-panel-tabla');
  await panel.waitFor();
  await wait(() => document.activeElement?.matches('#mw-panel-tabla .tabla-play'));
  await tap(0);
  await wait(() => !!document.querySelector('#mw-panel-tabla .tb2-drum[data-struck]'));
  await tap(1);
  await panel.waitFor({ state: 'hidden' });
  await wait(() => document.activeElement?.matches('.mw-stage'));
}
const checks = { mission, earth, curve, galaxy, surface, universe, music, courtyard, invincible };
// planet flight: begin
checks.fly = async function fly() {
  await go('/fly/e:1,0:0:1');
  await wait(() => !!window.__FLIGHT__?.ship);
  // Place the real ship above streamed terrain, then use its real landing
  // and disembark transitions. Walk to a real streamed settler.
  await wait(() => {
    const f = window.__FLIGHT__, y = f.groundUnder();
    if (f.landing.phase !== 'fly') return true;
    if (!Number.isFinite(y)) return false;
    f.ship = { ...f.ship, y: y + 15, speed: 0 };
    f.landing.land();
    return f.landing.phase === 'land';
  });
  await wait(() => window.__FLIGHT__.landing.phase === 'down');
  await page.evaluate(() => window.__FLIGHT__.landing.out());
  await wait(() => [...window.__FLIGHT_LIFE__.actors.values()].some(a => a.role === 'settler'));
  await page.evaluate(() => {
    const actor = [...window.__FLIGHT_LIFE__.actors.values()].find(a => a.role === 'settler');
    window.probeSubject = actor.id;
    window.__FLIGHT__.landing.walker.teleport(actor.b.x + 0.7, actor.b.z);
  });
  await wait(() => /Hold .* to speak/.test(document.body.textContent));
  await key(6, true); await wait(() => document.body.textContent.includes('Challenge'));
  await tap(2); await key(6, false);
  await wait(() => [...window.__FLIGHT_LIFE__.actors.values()].find(a => a.id === window.probeSubject)?.recognizes);
  await page.keyboard.down('AltLeft'); await page.keyboard.press('1'); await page.keyboard.up('AltLeft');
  await wait(() => /recognizes you and stops/.test(document.body.textContent));
  await page.mouse.move(500, 380);
  await page.mouse.down({ button: 'right' }); await page.mouse.wheel(0, 120); await page.mouse.up({ button: 'right' });
  await wait(() => [...window.__FLIGHT_LIFE__.actors.values()].find(a => a.id === window.probeSubject)?.contact?.mode === 'withdraw');
};
// planet flight: end
try {
  assert.ok(checks[scenario], `Unknown scenario ${scenario}`);
  await checks[scenario]();
  assert.deepEqual(errors, []);
  console.log(`PASS ${device} ${scenario}`);
} catch (error) {
  console.error(await page.locator('body').innerText().then(s => s.slice(0, 450)), errors);
  console.error(await page.evaluate(() => ({
    prompt: document.querySelector('.universe-prompt')?.textContent, foot: window.__universeDebug?.foot.phase,
    surface: window.__surface?.()?.phase, speaker: document.querySelector('[data-npc-social-open]')?.textContent,
    dialogs: [...document.querySelectorAll('[data-pad-menu], [aria-modal="true"]')].filter(el => el.getClientRects().length).map(el => el.className),
  })));
  throw error;
} finally {
  await browser.close();
}
