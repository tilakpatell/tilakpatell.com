/* global window, document */
// A browser check of the ways home: the galaxy's gate home (galaxy/homeGate.js) and the Curve's portal home (universe/nav.js's
// wayHome), each by its key or its button. With the dev server up (npx vite --port 5188 --strictPort --host 127.0.0.1),
//   OUT=/tmp/shots node scripts/home-check.mjs [system]          a keyboard's: U
//   PHONE=1 OUT=/tmp/shots node scripts/home-check.mjs [system]  a touch phone's: the Home button
//   WIDTH=820 …                                                  a narrow window's strip
// In the galaxy it arrives, says where the gate hangs and how far it is from everything, looks at it from far, near and in its
// mouth (the prompt), then takes the way home from 260 out and waits for the universe map's route. On the universe map it puts
// the ship in the Curve, waits for the HUD's mark, takes the way home and waits for the ship back on the main map with the mark
// gone. It fails on a page error, a missing mark, or a way home that doesn't end at home. Headless Chromium draws in software:
// the waits are long.
import { chromium } from 'playwright-core';

const sysId = process.argv[2] ?? 'tatooine';
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const phone = process.env.PHONE === '1';
const width = Number(process.env.WIDTH) || 1280;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width, height: 760 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-quality', 'low');
  window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
  window.localStorage.setItem('tp-software', JSON.stringify('on')); // (past the Star Wars worlds' GPU gate, lib/fit: a software GL is the point here)
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing'));
  window.sessionStorage.setItem('tp-galaxy-intro', '1');
});
const page = await ctx.newPage();
const errors = [];
const failed = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const tag = phone ? 'phone-' : width !== 1280 ? `w${width}-` : '';
const shot = (name) => page.screenshot({ path: `${out}/home-${tag}${name}.png`, timeout: 120000 }).catch(() => {});
const say = (label, what) => console.log(JSON.stringify({ label, ...what }));
const mark = phone ? '.fc-home-touch' : '.fc-home';
const takeHome = () => (phone ? page.tap(mark) : page.keyboard.press('u'));

// ── the galaxy: the gate home ──
await page.goto(`${base}/?universe=on#/galaxy/${sysId}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__galaxyDebug?.state?.ship && window.__galaxyDebug.state.gate && window.__RUNTIME__?.status === 'on', null, { timeout: 240000 });
await page.waitForTimeout(4000);
const hung = await page.evaluate(() => {
  const { state } = window.__galaxyDebug;
  const g = state.gate;
  const room = Math.min(...state.world.solids.filter((o) => o !== g).map((o) => Math.hypot(g.at[0] - o.at[0], g.at[1] - o.at[1], g.at[2] - o.at[2]) - (o.reach ?? o.r) - g.reach));
  return { at: g.at.map(Math.round), room: Math.round(room), solids: state.world.solids.length };
});
const note = await page.evaluate(() => window.getComputedStyle(document.querySelector('.galaxy-note[data-home]') ?? document.body).display !== 'none' && (document.querySelector('.galaxy-note[data-home]')?.textContent ?? null));
say('gate', { system: sysId, ...hung, note, mark: await page.locator(mark).isVisible(), says: await page.locator(mark).textContent().catch(() => null) });
if (hung.room < 60) failed.push(`the gate has ${hung.room} of room in ${sysId}`);
if (!(await page.locator(mark).isVisible())) failed.push('no Home mark in the galaxy');
await shot('1-arrive');
// before the gate, nose on it, `d` out on the planet's side
const put = (d) =>
  page.evaluate((d) => {
    const { state } = window.__galaxyDebug;
    const g = state.gate.at;
    const l = Math.hypot(g[0], g[2]);
    const x = g[0] - (g[0] / l) * d;
    const z = g[2] - (g[2] / l) * d;
    Object.assign(state.ship, { x, y: g[1], z, heading: Math.atan2(-(g[0] - x), -(g[2] - z)), pitch: 0, bank: 0, speed: 0, vy: 0 });
    state.auto = null;
  }, d);
for (const [name, d] of [['2-far', 300], ['3-near', 70], ['4-mouth', 30]]) {
  await put(d);
  await page.waitForTimeout(2500);
  await shot(name);
}
const at = await page.evaluate(() => ({ at: window.__galaxyDebug.state.at, prompt: [...document.querySelectorAll('.galaxy-land')].map((el) => el.textContent) }));
say('at the gate', at);
if (at.at !== 'homegate' || !at.prompt.some((p) => /the universe/.test(p))) failed.push('no prompt in the gate’s mouth');
await put(260);
await page.waitForTimeout(800);
await takeHome();
await page.waitForTimeout(1500);
say('going', await page.evaluate(() => ({ auto: window.__galaxyDebug.state.auto?.id ?? null })));
await shot('5-going');
const home = await page.waitForFunction(() => window.location.hash.startsWith('#/universe'), null, { timeout: 180000 }).then(() => true, () => false);
say('home', { route: await page.evaluate(() => window.location.hash) });
if (!home) failed.push('the gate never led to the universe map');

// ── the universe map: the Curve's portal home ──
await page.waitForFunction(() => window.__universeDebug?.state?.ship, null, { timeout: 300000 });
await page.waitForTimeout(4000);
const where = () => page.evaluate(() => ({ z: Math.round(window.__universeDebug.state.ship.z), going: window.__universeDebug.state.jump?.id ?? window.__universeDebug.state.auto?.id ?? null }));
say('main map', { ...(await where()), mark: await page.locator(mark).isVisible() });
if (await page.locator(mark).isVisible()) failed.push('a Home mark in the universe’s own space');
await shot('6-universe');
await page.evaluate(() => window.__universeDebug.teleport(300, 20, -66000 + 900, 0)); // (in the Curve, 500 off its portal home)
await page.waitForSelector(mark, { state: 'visible', timeout: 20000 }).catch(() => failed.push('no Home mark in the Curve'));
await shot('7-curve');
await takeHome();
await page.waitForTimeout(1500);
say('curve', { ...(await where()), mark: await page.locator(mark).isVisible() });
const back = await page.waitForFunction(() => window.__universeDebug.state.ship.z > -60000, null, { timeout: 240000 }).then(() => true, () => false);
if (!back) failed.push('the portal home never led to the main map');
await page.waitForSelector(mark, { state: 'hidden', timeout: 20000 }).catch(() => failed.push('the Home mark stayed on the main map'));
say('back', { ...(await where()), mark: await page.locator(mark).isVisible() });
await shot('8-back');

await browser.close();
for (const e of errors) console.log('error:', e);
for (const f of failed) console.log('failed:', f);
process.exit(errors.length || failed.length ? 1 : 0);
