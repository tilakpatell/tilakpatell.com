/* global window, document */
// A browser check of every way down to a galaxy world (the decision:
// docs/decisions/2026-12-08-the-battlefront-worlds-go-to-the-engine.md). A
// world bf2-web's engine plays (Hoth) goes to the engine, a world built on a
// Battlefront level the engine doesn't play yet (Tatooine, Endor, …) has no
// way down at all, and a hand-made world (Yavin) keeps its surface. It loads
// each way fresh and says where it ended:
//   the surface's own address, its districts and missions (a bookmark, an old link);
//   the system panel's "Land on", which flying is the flight menu's Map tab (and what a closed world's says instead);
//   a briefing's links (a closed world's mission names no surface);
//   a crash into the planet (the galaxy's own way down, scene.js's onCrash);
//   E beside a closed world (it says so; the flight goes on).
// With the dev server up (npx vite --port 5188; the crash needs its debug
// hook, window.__galaxyDebug) and Chromium where Playwright keeps it:
//   node scripts/galaxy-land-check.mjs
//   TABLET=1 node scripts/galaxy-land-check.mjs (744 × 1133, touch: the menu tapped)
//   BASE=http://127.0.0.1:5194 … (another server), ANGLE=d3d11 … (the graphics chip)
// A line a way; exits 1 if any ended anywhere else. The engine's own site is
// never fetched: the check ends where the site hands over to it.
import { chromium } from 'playwright-core';
import { findChromium } from './lib/chromium.mjs';

const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const tablet = process.env.TABLET === '1';
const chrome = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'; // (CHROME, else the one Playwright keeps here: scripts/lib/chromium.mjs)
const angle = process.env.ANGLE ?? 'swiftshader';
const LOAD = Number(process.env.PHASE_WAIT ?? 240000); // (ms for a page to come up: the dev server's first build of a world, in software GL, is slow)
const origin = new URL(base).origin;

const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', `--use-angle=${angle}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// (a supported tablet, as jobs-check.mjs sizes one: touch, but not a phone's page)
const ctx = await browser.newContext(tablet ? { viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: false } : { viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => {
  window.localStorage.setItem('tp-intro', '1');
  window.localStorage.setItem('tp-start', '"universe"');
  window.localStorage.setItem('tp-universe-ship', JSON.stringify('xwing')); // (a ship with a crew: the panel's landing is the crew's)
  window.sessionStorage.setItem('tp-galaxy-intro', '1');
  window.localStorage.setItem('tp-galaxy-mode-ask', JSON.stringify('never'));
  window.localStorage.setItem('tp-worlds', JSON.stringify('load')); // (the 3D, without the gate's asking)
  window.localStorage.setItem('tp-software', JSON.stringify('on')); // (past the Star Wars worlds' GPU gate, lib/fit: a software GL is the point here)
});
// (the Battlefront page hands the browser to the engine's own site: that address is the end of the way, not fetched)
await ctx.route(
  (url) => url.origin !== origin,
  (route) => (route.request().isNavigationRequest() ? route.abort() : route.continue()),
);

const lines = [];
let failed = 0;
const say = (ok, way, found) => {
  if (!ok) failed++;
  lines.push(`${ok ? 'ok  ' : 'FAIL'} ${way}${ok ? '' : ` — found ${found}`}`);
  console.log(lines.at(-1));
};

// a fresh page at `path`, with every address it was at kept (a redirect is replaced, not pushed)
async function open(path) {
  const page = await ctx.newPage();
  const seen = [];
  page.on('framenavigated', (f) => f === page.mainFrame() && seen.push(f.url()));
  await page.goto(`${base}/?quality=low&calibrate=off#${path}`, { waitUntil: 'domcontentloaded' });
  return { page, seen };
}
const hashOf = (url) => {
  const i = url.indexOf('#');
  return i < 0 ? '' : url.slice(i + 1);
};
// where the page has got to: the engine's hand-over counts as the end even once it's gone on past it
const at = async (page, seen) => {
  const now = hashOf(await page.evaluate(() => window.location.href).catch(() => seen.at(-1) ?? ''));
  return { now, been: seen.map(hashOf) };
};
async function endsAt(page, seen, test, ms) {
  const until = Date.now() + ms;
  for (;;) {
    const { now, been } = await at(page, seen);
    if (test(now) || been.some(test)) return { ok: true, now };
    if (Date.now() > until) return { ok: false, now };
    await page.waitForTimeout(250);
  }
}
const engine = (h) => h.startsWith('/battlefront/hoth');
const exactly = (want) => (h) => h === want;
const tap = (loc) => (tablet ? loc.tap() : loc.click());
const within = (p) => p.then(() => true, () => false); // (a wait, as whether it came)
// (the galaxy up, and the ship flown in: it comes a few seconds after the scene, and the landing is the crew's)
const galaxyUp = (page) =>
  page.waitForFunction(() => typeof window.__galaxy === 'function' && Boolean(window.__galaxy().system) && !window.__galaxy().jump && Boolean(window.__galaxyDebug?.state?.ship), null, { timeout: LOAD, polling: 500 });

// 1. the surface's own address: a closed world back to its system, Hoth on to the engine, Yavin stays
for (const [path, test, want] of [
  ['/galaxy/tatooine/surface', exactly('/galaxy/tatooine'), '#/galaxy/tatooine'],
  ['/galaxy/tatooine/surface?district=jabba', exactly('/galaxy/tatooine'), '#/galaxy/tatooine'],
  ['/galaxy/endor/surface?mission=assault', exactly('/galaxy/endor'), '#/galaxy/endor'],
  ['/galaxy/hoth/surface', engine, '#/battlefront/hoth…'],
  ['/galaxy/hoth/surface?mode=free', engine, '#/battlefront/hoth…'],
]) {
  const { page, seen } = await open(path);
  const { ok, now } = await endsAt(page, seen, test, 30000);
  say(ok, `#${path} → ${want}`, `#${now}`);
  await page.close();
}
{
  const path = '/galaxy/yavin/surface';
  const { page, seen } = await open(path);
  const up = await within(page.waitForFunction(() => Boolean(window.__surfaceScene?.renderer && document.querySelector('canvas')), null, { timeout: LOAD, polling: 1000 }));
  const { now } = await at(page, seen);
  say(up && now.startsWith(path), `#${path} stays, its canvas up`, `#${now}${up ? '' : ', no canvas'}`);
  await page.close();
}

// 2. the system panel, which flying is the flight menu's Map tab (its chip, then the tab, as a person opens it):
// Hoth's "Land on" goes to the engine; Endor's says it's coming, with no landing
async function toPanel(page) {
  if (!(await within(galaxyUp(page)))) return 'the galaxy never came up';
  const chip = page.locator('.hud-pause-chip');
  if (!(await within(chip.waitFor({ timeout: 30000 })))) return 'no menu chip';
  await tap(chip);
  const map = page.getByRole('tab', { name: 'Map' });
  if (!(await within(map.waitFor({ timeout: 15000 })))) return 'no Map tab';
  await tap(map);
  return null;
}
{
  const { page, seen } = await open('/galaxy/hoth');
  const no = await toPanel(page);
  const land = page.getByRole('button', { name: /^Land on Hoth/ });
  const there = !no && (await within(land.waitFor({ timeout: 15000 })));
  if (there) await tap(land);
  const { ok, now } = there ? await endsAt(page, seen, engine, 15000) : { ok: false, now: '' };
  say(ok, `#/galaxy/hoth: ${tablet ? 'tap' : 'click'} the menu’s Map, "Land on Hoth" → #/battlefront/hoth…`, no ?? (there ? `#${now}` : 'no "Land on Hoth"'));
  await page.close();
}
{
  const { page } = await open('/galaxy/endor');
  const no = await toPanel(page);
  const coming = !no && (await within(page.getByText('Coming with Battlefront II').first().waitFor({ timeout: 15000 })));
  const lands = await page.getByRole('button', { name: /^Land (on|at) / }).count();
  say(coming && lands === 0, '#/galaxy/endor: the menu’s Map says "Coming with Battlefront II", no "Land on"', no ?? `${coming ? 'the line' : 'no line'}, ${lands} landing button(s)`);
  await page.close();
}

// 3. a closed world's briefing names no surface
{
  const { page } = await open('/galaxy/scarif/mission');
  await page.waitForSelector('.mission-title', { timeout: LOAD }).catch(() => {});
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
  const bad = hrefs.filter((h) => h.includes('/galaxy/scarif/surface'));
  const title = await page.$('.mission-title');
  say(Boolean(title) && bad.length === 0, '#/galaxy/scarif/mission: no link to its surface', title ? bad.join(', ') : 'no briefing');
  await page.close();
}

// 4. a crash: the ship put just off the planet, nose on to it at the boost (the
// ship's step makes it a crash, scene.js plays it out and asks the page, onCrash)
async function crash(page) {
  return page.evaluate(() => {
    const st = window.__galaxyDebug?.state;
    const p = st?.space?.solids?.find((o) => o.planet);
    if (!p || !st.ship) return false;
    st.auto = null;
    // (heading 0 is the nose on -z: lib/flight/orient's forward; the ship's radius is 0.15)
    Object.assign(st.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.r + 0.15 + 0.4, heading: 0, pitch: 0, bank: 0, speed: 12, vy: 0, lift: 0, touch: null });
    return true;
  });
}
{
  const { page, seen } = await open('/galaxy/hoth');
  const up = await within(galaxyUp(page));
  const set = up && (await crash(page));
  const { ok, now } = set ? await endsAt(page, seen, engine, 5000) : { ok: false, now: '' };
  say(ok, '#/galaxy/hoth: crash into the planet → #/battlefront/hoth… within 5 s', set ? `#${now}` : up ? 'no planet to fly at' : 'the galaxy never came up');
  await page.close();
}
{
  const { page, seen } = await open('/galaxy/endor');
  const up = await within(galaxyUp(page));
  const set = up && (await crash(page));
  const crashed = set && (await within(page.waitForFunction(() => Boolean(window.__galaxyDebug.state.crash), null, { timeout: 15000, polling: 100 })));
  const back = crashed && (await within(page.waitForFunction(() => !window.__galaxyDebug.state.crash, null, { timeout: 60000, polling: 250 })));
  const { now, been } = await at(page, seen);
  const stayed = now === '/galaxy/endor' && !been.some((h) => h.includes('/surface') || h.startsWith('/battlefront'));
  say(back && stayed, '#/galaxy/endor: crash into the planet → stays, flying again', !set ? (up ? 'no planet to fly at' : 'the galaxy never came up') : !crashed ? 'no crash' : !back ? 'still down' : `#${now} (been ${been.join(' → ')})`);
  await page.close();
}

// 5. E (the pad's X) beside a closed world: it says it's coming, and the flight goes on (no surface, no briefing)
{
  const { page, seen } = await open('/galaxy/endor');
  const up = await within(galaxyUp(page));
  const beside =
    up &&
    (await page.evaluate(() => {
      const st = window.__galaxyDebug?.state;
      const p = st?.space?.solids?.find((o) => o.planet);
      if (!p || !st.ship) return false;
      st.auto = null;
      // (stopped just off it, inside its reach: E's prompt is the planet's)
      Object.assign(st.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.r + 2, heading: Math.PI, pitch: 0, bank: 0, speed: 0, vy: 0, lift: 0, touch: null });
      return true;
    }));
  const atIt = beside && (await within(page.waitForFunction(() => window.__galaxy().at === 'planet', null, { timeout: 15000, polling: 100 })));
  if (atIt) await page.keyboard.press('e');
  const said = atIt && (await within(page.locator('.galaxy-pickup-note', { hasText: 'Coming with Battlefront II' }).waitFor({ timeout: 5000 }))); // (the flight's own note)
  await page.waitForTimeout(1500);
  const { now, been } = await at(page, seen);
  const stayed = now === '/galaxy/endor' && !been.some((h) => h.includes('/surface') || h.includes('/mission'));
  say(said && stayed, '#/galaxy/endor: E beside the planet → “Coming with Battlefront II”, still flying', !up ? 'the galaxy never came up' : !atIt ? 'never beside the planet' : `${said ? 'the line' : 'no line'}, #${now} (been ${been.join(' → ')})`);
  await page.close();
}

await browser.close();
console.log(`${lines.length - failed}/${lines.length} ways down end where they should${tablet ? ' (tablet, touch)' : ''}`);
process.exit(failed ? 1 : 0);
