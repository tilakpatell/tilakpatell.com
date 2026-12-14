/* global window, document */
// The materials in a browser: the Cargo tab's hold, a hull patch used from
// it, a fight's shield cell and ammo pack used from it (the HUD mid-fight
// before and after), the Hangar's Systems tab asking for a tier's parts, a dock's Market tab
// with its works (a count to make, what's missing), a galaxy port's works and a
// fight's aids in the galaxy's flight (materials-galaxy-aids.mjs)
// (src/components/universe/market/looks.js, manifest.js and works.js;
// ships/tiers.js's parts), and the exchange's wants and order (stations.js's
// needs, contracts.js's orderAt: the page's clock started in an hour it posts
// one, found by the app's own modules through Vite).
//
//   node scripts/materials-check.mjs [--url http://127.0.0.1:5173] [--out lab/materials] [--chromium /path] [--before]
//
// It starts the dev server unless --url names one, opens /universe flying the
// RV at a desktop's size and a tablet's, puts a mixed hold aboard (raw, salvage,
// refined, a hull patch, a hauled specialty, a pure rare, contraband) and a worn
// hull, and checks: the Cargo tab draws a card a good with its icon and its
// story; its patch takes the wear down; docked at the Core's exchange, the
// Market tab's goods have their icons and its works turn the scrap into
// components. --before only takes the pictures (main, before the change); --audit reads each touch screen into touch-audit.json
// (touch-audit.mjs); --only desktop (or laptop, tablet, tablet-landscape) checks the one size; --only pad the controller's stick clicks alone (materials-pad-aids.mjs, its own context);
// --only ports a galaxy port of each other kind (materials-galaxy-ports.mjs); --only charted a station the scan charts, known and flown to (materials-charted.mjs); --only pod the lost cargo pod found again (materials-pod.mjs); --only lone the rich lone rocks a scan graded, on the chart after a reload (materials-lone.mjs).
// Shots in lab/materials. Exit 1 on any miss.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { checkGalaxyAids } from './materials-galaxy-aids.mjs';
import { checkPadAids } from './materials-pad-aids.mjs';
import { touchFloor } from './materials-touch.mjs';
import { checkGalaxyPorts } from './materials-galaxy-ports.mjs';
import { checkShortage } from './materials-shortage.mjs';
import { checkCharted } from './materials-charted.mjs';
import { checkPod } from './materials-pod.mjs';
import { checkLone } from './materials-lone.mjs';
import { auditTouch } from './touch-audit.mjs';
import { checkShockDocked, checkShockFlight } from './materials-shock.mjs';
import { checkPanelEnd } from './materials-panel-end.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[++i];
}
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/materials');

// ── the server: the dev server, as universe-check.mjs starts it ──
const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  let down = null;
  server.on('exit', (code) => (down ??= `vite exited with ${code}`));
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (down || Date.now() - up > 60000) {
      server.kill();
      throw new Error(down ?? 'the dev server never answered');
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

// (an hour the Core's exchange posts an order in, contracts.js's orderAt worked out by the app's own modules,
// so the order's picture never waits on the hour's roll: the page's clock starts a minute into it)
const ORDER_T = await (async () => {
  const { createServer: vite } = await import('vite');
  const v = await vite({ root: ROOT, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  try {
    const { orderAt } = await v.ssrLoadModule('/src/components/universe/market/contracts.js');
    const { createMarket } = await v.ssrLoadModule('/src/components/universe/market/store.js');
    const { placeMarket } = await v.ssrLoadModule('/src/components/universe/market/trade.js');
    const H = 3600 * 1000;
    for (let h = 0; h < 48; h++) {
      const t = (Math.floor(Date.now() / H) + h) * H + 60000;
      if (orderAt({ market: createMarket(), station: placeMarket('home'), t })) return t;
    }
    return null;
  } finally {
    await v.close();
  }
})();

const exe = args.chromium ?? process.env.CHROMIUM ?? (await readdir('/opt/pw-browsers').catch(() => [])).filter((n) => /^chromium-\d+$/.test(n)).map((n) => [`/opt/pw-browsers/${n}/chrome-linux/chrome`, `/opt/pw-browsers/${n}/chrome-linux64/chrome`]).flat().find(existsSync);
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = auditTouch(await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] }), { out: OUT, on: Boolean(args.audit) }); // (--audit: each touch screen read before its picture, touch-audit.mjs)
await mkdir(OUT, { recursive: true });
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const pass = (what) => console.log(`ok   ${what}`);



const BEFORE = Boolean(args.before);
// H opens the flight menu on the Hangar's page; its Systems tab clicked if it opened on another (as signatures-check.mjs has it)
const openSystems = async (page) => {
  const menu = page.locator('[role="dialog"]').filter({ has: page.getByRole('tab', { name: 'Systems' }) }).first();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('h');
    if (await menu.waitFor({ timeout: 20000 }).then(() => true, () => false)) break;
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
  }
  const box = menu.locator('.hangar-systems');
  if (!(await box.isVisible().catch(() => false))) await menu.getByRole('tab', { name: 'Systems' }).click();
  await box.waitFor({ timeout: 30000 });
  return menu;
};
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true, () => false);
const check = (ok, what) => (ok ? pass(what) : BEFORE ? console.log(`--   ${what} (before)`) : fail(what));
// (an element in view, on top where it is, and clear of the HUD's hold gauge and the panel's exits)
const clear = (page, sel) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const r = el?.getBoundingClientRect();
    if (!r || !r.height) return { ok: false, why: 'unseen' };
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    // (another meets it where it's drawn over it: on top at the middle of where their boxes cross)
    const meets = (o) => {
      const q = o?.getBoundingClientRect();
      if (!q || !q.height) return false;
      const [l, rr, t, b] = [Math.max(q.left, r.left), Math.min(q.right, r.right), Math.max(q.top, r.top), Math.min(q.bottom, r.bottom)];
      if (!(l < rr && t < b)) return false;
      const hit = document.elementFromPoint((l + rr) / 2, (t + b) / 2);
      return Boolean(hit && o.contains(hit));
    };
    const gauge = meets(document.querySelector('.universe-cargo'));
    const exits = meets(document.querySelector('.universe-exits'));
    const inView = r.top >= 0 && r.bottom <= window.innerHeight;
    return { ok: inView && Boolean(top && el.contains(top)) && !gauge && !exits, why: `on top: ${top?.className || 'nothing'}${inView ? '' : ', out of view'}${gauge ? ', the gauge over it' : ''}${exits ? ', the exits over it' : ''}` };
  }, sel);

// (a sum as the page says it, in the money of the ship flown, and a pattern for any sum in it: src/lib/money.js's
// priced, the page's own module through Vite)
const priced = (page, n) => page.evaluate(async (v) => (await import('/src/lib/money.js')).priced(v), n);
const sumPattern = (page) => page.evaluate(async () => (await import('/src/lib/money.js')).priced(1234).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('1,234', '[\\d,]+'));

// (a press's answer in a dock's Market tab, MarketAnswer.jsx: in view, on top where it lies, and on no button)
const answer = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.universe-market-answer');
    if (!el) return { ok: false, why: 'none', text: '' };
    const r = el.getBoundingClientRect();
    // (it lets taps through, pointer-events: none, which elementFromPoint skips: read with them on a moment)
    el.style.pointerEvents = 'auto';
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    el.style.pointerEvents = '';
    const onButton = [...document.querySelectorAll('.universe-market button')].some((b) => {
      const q = b.getBoundingClientRect();
      return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
    });
    const inView = r.top >= 0 && r.bottom <= window.innerHeight;
    // (all its words seen where it lies: none cut off at its box's edge)
    const whole = el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
    const cut = whole ? '' : `, cut off (${el.scrollWidth}×${el.scrollHeight} in ${el.clientWidth}×${el.clientHeight})`;
    return { ok: inView && Boolean(top && el.contains(top)) && !onButton && whole, why: `${inView ? '' : 'out of view, '}${top && el.contains(top) ? 'on top' : `under ${top?.className || 'nothing'}`}${onButton ? ', on a button' : ''}${cut}`, text: el.textContent };
  });

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: 'laptop', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 },
  { name: 'tablet', viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'tablet-landscape', viewport: { width: 1133, height: 744 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, // (on its side)
];

try {
  for (const size of SIZES.filter((z) => !args.only || z.name === args.only)) {
    const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, isMobile: size.isMobile, hasTouch: size.hasTouch });
    await ctx.addInitScript(() => {
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-start', '"universe"');
      localStorage.setItem('tp-quality', 'low');
      localStorage.setItem('tp-universe-ship', '"rv"');
      localStorage.setItem('tp-worlds', '"load"');
      localStorage.setItem('tp-software', '"on"'); // (past the GPU gate: a software GL is the point here)
      sessionStorage.setItem('tp-galaxy-intro', '1'); // (the galaxy's opening crawl seen)
      window.__tpKeepFrames = true;
    });
    if (ORDER_T && !BEFORE) await ctx.clock.install({ time: ORDER_T });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    await page.goto(`${base}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__universeDebug?.state?.model && window.__universeDebug.market?.(), null, { timeout: 900000, polling: 250 });
    await until(page, () => Boolean(window.__universeDebug.economy), null, 60000);
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const m = d.market();
      const hold = m.hold('rv', d.state.core.hold);
      const add = (g, n, sector, pocket = null) => hold.add(g, n, { sector, pocket });
      add('iron', 4, [2, 0, 1]);
      add('scrap', 4, [6, -1, 3]);
      add('alloys', 1, [0, 0, 0]);
      add('components', 1, [0, 0, 0]);
      add('patches', 2, [0, 0, 0]);
      add('spice', 3, [0, 0, 0], 'starwars');
      add('voidcrystal-pure', 1, [31, -4, 2]);
      add('contraband', 1, [12, 3, -2]);
      m.know({ stationId: 'home', label: 'The Core’s exchange', sector: [0, 0, 0], pocket: null, type: 'industry', area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 0 } });
      m.setWear('rv', 0.6);
      d.economy?.credit?.(2000, 'check');
    });
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.waitForTimeout(1000);
    // (in flight, an event beside a station shocks its prices and the note line says so: materials-shock.mjs)
    if (!BEFORE) await checkShockFlight({ page, size, check, until, shot: (name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
    // the Cargo tab: I opens the menu on it
    const tab = page.locator('.fm-cargo');
    for (let i = 0; i < 3 && !(await tab.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('i');
      if (await tab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
      await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `cargo-${size.name}${BEFORE ? '-before' : ''}.png`) });
    const cards = await page.locator('.fm-good').count();
    check(cards >= 6, `${size.name}: the Cargo tab draws ${cards} cards`);
    // (a finger's floor on touch: every button the Cargo tab draws, at least 44 px each way: materials-touch.mjs)
    if (size.hasTouch && !BEFORE) await touchFloor({ page, scope: '.fm-cargo', what: 'the Cargo tab', size, check });
    const story = await page.locator('.fm-good[data-good="voidcrystal-pure"] .fm-good-story').innerText().catch(() => '');
    check(/31 sectors out/.test(story), `${size.name}: the pure void crystal’s story: ${story}`);
    if (!BEFORE) {
      // (where a good is paid more, the nearest station you know that pays it, wanted.js's bestKnown: a way there, a finger's size)
      const ways = await page.evaluate(() =>
        [...document.querySelectorAll('.fm-good-way')].map((p) => ({ good: p.closest('.fm-good')?.dataset.good, text: p.querySelector('span')?.textContent ?? '', to: p.dataset.to ?? null, go: p.querySelector('.fm-good-go')?.getBoundingClientRect().height ?? 0 })),
      );
      const iron = ways.find((w) => w.good === 'iron');
      check(iron && (iron.to ? /^Nearest you know: .+/.test(iron.text) && iron.go >= 44 : iron.text === 'Nearest you know: not charted yet'), `${size.name}: the iron card says the nearest station you know that pays more: “${iron?.text}”${iron?.to ? `, Fly there ${Math.round(iron.go)} px tall (${iron.to})` : ''}`);
      check(ways.length > 0 && ways.every((w) => !w.to || w.go >= 44), `${size.name}: every way there on a card is at least 44 px (${ways.map((w) => `${w.good} ${Math.round(w.go)}`).join(', ')})`);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(wide, `${size.name}: no sideways scroll`);
    // the hold's head at rest: the body opens at its top, no fade over it
    const rest = await page.evaluate(() => ({ top: document.querySelector('.hud-pause-body')?.scrollTop ?? -1, less: document.querySelector('.hud-pause-view')?.hasAttribute('data-less') }));
    check(rest.top === 0 && !rest.less, `${size.name}: the tab opens at its top with no fade over the head (scrollTop ${rest.top})`);
    if (!BEFORE) {
      // scrolled, the hold's head stays pinned at the body's top, over the fade
      const pinned = await page.evaluate(() => {
        const body = document.querySelector('.hud-pause-body');
        const top = document.querySelector('.fm-hold-top');
        body.scrollTop = 200;
        const b = body.getBoundingClientRect().top;
        const t = top.getBoundingClientRect().top;
        const z = window.getComputedStyle(top).zIndex;
        body.scrollTop = 0;
        return { gap: Math.round(t - b), z };
      });
      check(Math.abs(pinned.gap) <= 2 && Number(pinned.z) > 1, `${size.name}: scrolled, the hold's head stays pinned over the fade (${pinned.gap} px from the top, z ${pinned.z})`);
      // (where a good is paid more, market/wanted.js: the iron's card names the nearest forge and how far, once worked out
      // at idle; in view, on top, clear of the HUD's hold gauge and the panel's exits)
      const want = page.locator('.fm-good[data-good="iron"] .fm-good-wanted');
      await want.waitFor({ timeout: 5000 }).catch(() => {});
      // (the nearest is worked out at idle and said when ready: the line names the area first, its distance after)
      await until(page, () => /sectors? off|this sector/.test(document.querySelector('.fm-good[data-good="iron"] .fm-good-wanted')?.textContent ?? ''), null, 5000);
      const wantSaid = (await want.innerText().catch(() => '')).trim();
      check(/^Paid 1\.4× in .*Forge.*, \d+ sectors? off · 1\.25× at industry stations$/i.test(wantSaid), `${size.name}: the iron’s card says where it’s paid more: “${wantSaid}”`);
      await want.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(300);
      const seenWant = await clear(page, '.fm-good[data-good="iron"] .fm-good-wanted');
      check(seenWant.ok, `${size.name}: the iron’s line is in view, on top, clear of the gauge and the exits (${seenWant.why})`);
      await page.screenshot({ path: join(OUT, `wanted-${size.name}.png`) });
      await page.locator('.fm-good-use').click();
      const wear = await page.evaluate(() => window.__universeDebug.market().wearOf('rv'));
      check(Math.abs(wear - 0.3) < 1e-6, `${size.name}: a hull patch took the wear from 60% to ${Math.round(wear * 100)}%`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(OUT, `cargo-${size.name}-patched.png`) });
    }
    await page.keyboard.press('Escape');
    // a fight's aids (market/aids.js): a hunter ahead and locked, the shields knocked low and the heavy rack emptied, a
    // shield cell and an ammo pack used from the Cargo tab, the HUD before and after
    if (!BEFORE) {
      await page.evaluate(() => {
        const d = window.__universeDebug;
        const hold = d.market().hold('rv', d.state.core.hold);
        hold.remove('iron', 2);
        hold.add('cells', 1, { sector: [0, 0, 0], pocket: null });
        hold.add('ammo', 1, { sector: [0, 0, 0], pocket: null });
        d.ram(60);
        const b = d.hunters.bodies.at(-1);
        if (b) Object.assign(b.vel, { x: 0, y: 0, z: 0 });
        const a = d.arms();
        a.select(2);
        for (let i = 0; i < 20; i++) a.fired(1e12 + i);
        a.select(0);
      });
      const locked = await until(page, () => Boolean(window.__universe?.().lock) || (() => {
        const b = window.__universeDebug.hunters.bodies.at(-1);
        if (b) window.__universeDebug.state.lock = { id: b.key, out: 0, manual: true };
        return false;
      })(), null, 20000);
      await page.evaluate(() => window.__universeDebug.hurt(60));
      await page.waitForTimeout(400);
      const low = await page.evaluate(() => ({ shield: window.__universeDebug.state.shield, ammo: window.__universeDebug.arms().ammo, max: window.__universeDebug.arms().ammoMax, lock: window.__universeDebug.state.lock?.id ?? null }));
      check(low.shield < 70 && low.ammo < low.max, `${size.name}: mid-fight, ${locked ? 'a target locked' : 'no lock'}, the shields at ${Math.round(low.shield)}%, the heavy rack ${low.ammo} of ${low.max}`);
      await page.screenshot({ path: join(OUT, `fight-${size.name}-low.png`) });
      const tab = page.locator('.fm-cargo');
      for (let i = 0; i < 3 && !(await tab.isVisible().catch(() => false)); i++) {
        await page.keyboard.press('i');
        if (await tab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
      }
      const before = await page.evaluate(() => window.__universeDebug.state.shield);
      // (under the menu, the fight frozen, the aids' touch chips hidden: aidPlay.js)
      const chipsUnder = await page.evaluate(() => [...document.querySelectorAll('.universe-aid')].filter((b) => b.offsetParent !== null).length);
      check(chipsUnder === 0, `${size.name}: with the menu open, no aid chip shows (${chipsUnder})`);
      await page.locator('.fm-good-use[data-aid="cells"]').click();
      const after = await page.evaluate(() => window.__universeDebug.state.shield);
      const cellSaid = await page.locator('.fm-aid-said').innerText().catch(() => '');
      check(after - before >= 39.5 || after >= 100, `${size.name}: a shield cell put the shields from ${Math.round(before)}% to ${Math.round(after)}%: ${cellSaid}`);
      await page.locator('.fm-good-use[data-aid="ammo"]').click();
      const rack = await page.evaluate(() => ({ ammo: window.__universeDebug.arms().ammo, max: window.__universeDebug.arms().ammoMax }));
      const packSaid = await page.locator('.fm-aid-said').innerText().catch(() => '');
      check(rack.ammo === rack.max, `${size.name}: an ammo pack filled the heavy rack, ${rack.ammo} of ${rack.max}: ${packSaid}`);
      const spent = await page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        return { cells: h.count('cells'), ammo: h.count('ammo') };
      });
      check(spent.cells === 0 && spent.ammo === 0, `${size.name}: each spent from the hold (${spent.cells} cells, ${spent.ammo} packs left)`);
      await page.screenshot({ path: join(OUT, `fight-${size.name}-cargo.png`) });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      // (the fight carried on through the menu: the hunter still there and still locked, and the gauge's count new at once)
      const back = await page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        return { lock: d.state.lock?.id ?? null, hunters: d.hunters.bodies.map((b) => b.id), gauge: document.querySelector('.universe-cargo-count')?.textContent ?? '', used: h.used, room: d.state.core.hold };
      });
      check(low.lock != null && back.lock === low.lock && back.hunters.includes(back.lock), `${size.name}: the fight carried on through the menu, the hunter ${back.hunters.length ? 'still there' : 'gone'} and ${back.lock === low.lock ? 'still locked' : 'the lock lost'}`);
      check(back.gauge === `${back.used}/${back.room}`, `${size.name}: the hold's gauge says ${back.gauge} at once after the aids (${back.used} of ${back.room} aboard)`);
      await page.screenshot({ path: join(OUT, `fight-${size.name}-cell.png`) });
      // (a fight's aid used in the fight, not from a menu, aidPlay.js: 4 on the keys, the chip on a tablet; the fight carries
      // on, nothing paused; a held key one aid; a refusal, the rack full, spends nothing and says why)
      const aidRead = () =>
        page.evaluate(() => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          return { shield: d.state.shield, clock: d.state.clock, lock: d.state.lock?.id ?? null, hunters: d.hunters.bodies.map((b) => b.id), cells: h.count('cells'), ammo: h.count('ammo'), note: d.state.note?.text ?? '' };
        });
      await page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        h.add('cells', 2, { sector: [0, 0, 0], pocket: null });
        h.add('ammo', 1, { sector: [0, 0, 0], pocket: null });
        d.hurt(50);
      });
      await page.waitForTimeout(400);
      const pre = await aidRead();
      const tablet = Boolean(size.isMobile); // (the tablet either way round: its touch chips)
      if (tablet) {
        const chip = page.locator('.universe-aid[data-aid="cells"]');
        const shown = await chip.waitFor({ timeout: 5000 }).then(() => true, () => false);
        const said = (await chip.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        check(shown && said === `Cell ×${pre.cells}`, `${size.name}: mid-fight, a chip for the shield cells aboard: “${said}”`);
        // (where it sits: on the powers row, clear of the Jump button, the hold gauge, Scan, the throttle's bar and every other HUD button, portrait and landscape)
        const clearOf = () =>
          page.evaluate(() => {
            const mine = [...document.querySelectorAll('.universe-aid')].map((b) => b.getBoundingClientRect());
            const others = [...document.querySelectorAll('.universe-jump, .universe-cargo, .survey-scan, .fc-speed, .universe-thumbs button:not(.universe-aid), .hud-power')]
              .map((el) => ({ el, r: el.getBoundingClientRect() }))
              .filter((o) => o.r.width && o.r.height);
            const hits = [];
            for (const r of mine) for (const o of others) if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) hits.push(String(o.el.className).slice(0, 40));
            const inView = mine.every((r) => r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight);
            return { ok: mine.length > 0 && inView && !hits.length, why: `${mine.length} chips${inView ? '' : ', out of view'}${hits.length ? `, on ${hits.join(', ')}` : ''}`, box: mine.map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]) };
          });
        const portrait = await clearOf();
        check(portrait.ok, `${size.name}: the chips sit clear of the Jump button, the gauge, Scan, the throttle's bar and every HUD button (${portrait.why}; ${JSON.stringify(portrait.box)})`);
        await page.screenshot({ path: join(OUT, `aids-${size.name}.png`) });
        await page.setViewportSize({ width: 1024, height: 768 });
        await page.waitForTimeout(800);
        const landscape = await clearOf();
        check(landscape.ok, `${size.name} on its side, 1024 × 768: the chips clear of the same (${landscape.why}; ${JSON.stringify(landscape.box)})`);
        await page.screenshot({ path: join(OUT, `aids-${size.name}-landscape.png`) });
        await page.setViewportSize(size.viewport);
        await page.waitForTimeout(800);
        await chip.tap().catch(() => chip.click());
      } else {
        // (held down: the key's repeats use nothing more)
        await page.keyboard.down('4');
        await page.keyboard.down('4');
        await page.keyboard.up('4');
      }
      await page.waitForTimeout(500);
      const post = await aidRead();
      check(post.cells === pre.cells - 1 && (post.shield - pre.shield >= 39.5 || post.shield >= 99.5), `${size.name}: a shield cell ${tablet ? 'by its chip' : 'by 4, held'}, mid-fight: the shields ${Math.round(pre.shield)}% to ${Math.round(post.shield)}%, one cell spent (${pre.cells} to ${post.cells})`);
      check(/^Shield cell spent/.test(post.note), `${size.name}: the HUD says so: “${post.note}”`);
      check(post.clock > pre.clock && post.lock === pre.lock && post.lock !== null && post.hunters.includes(post.lock), `${size.name}: the fight carried on: nothing paused (the clock ${pre.clock.toFixed(1)} to ${post.clock.toFixed(1)} s), the hunter there and still locked`);
      if (tablet) {
        const left = await page.locator('.universe-aid[data-aid="cells"]').innerText().catch(() => '');
        check(left.replace(/\s+/g, ' ').trim() === `Cell ×${post.cells}`, `${size.name}: the chip counts what's left: “${left.replace(/\s+/g, ' ').trim()}”`);
        await page.screenshot({ path: join(OUT, `aids-${size.name}-used.png`) });
      } else await page.screenshot({ path: join(OUT, `aids-${size.name}-used.png`) });
      // (a refusal: the heavy rack already full, an ammo pack spends nothing and says why)
      if (tablet) await page.locator('.universe-aid[data-aid="ammo"]').tap().catch(() => page.locator('.universe-aid[data-aid="ammo"]').click());
      else await page.keyboard.press('5');
      await page.waitForTimeout(400);
      const refused = await aidRead();
      check(refused.ammo === post.ammo && /^Already full/.test(refused.note), `${size.name}: a pack with the rack full spends nothing and says why: “${refused.note}” (${refused.ammo} aboard)`);
      // (what this step put aboard taken off again: the hold as it was for the steps that follow)
      await page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        h.remove('cells', 99);
        h.remove('ammo', 99);
      });
      // (the hunter put away, so the rest of the check flies in peace)
      await page.evaluate(() => {
        const d = window.__universeDebug;
        d.state.lock = null;
        for (const b of d.hunters.bodies) b.hit?.(9999);
      });
    }
    // the Hangar's Systems tab: the engines at Mk II, one drive coil aboard, so Mk III asks for two and is one short
    if (!BEFORE) {
      await page.evaluate(() => {
        const d = window.__universeDebug;
        d.economy.grant(['tier:rv:engines:2']);
        d.market().hold('rv', d.state.core.hold).remove('iron', 1);
        d.market().hold('rv', d.state.core.hold).add('coils', 1, { sector: [0, 0, 0], pocket: null });
      });
      const systems = await openSystems(page);
      const wants = systems.locator('.hangar-system-list > li[data-system="engines"] .hangar-wants li[data-good="coils"]');
      const said = await wants.innerText().catch(() => '');
      check(/2 drive coils/.test(said) && /1 aboard, 1 short/.test(said) && /made at industry, military or research stations’ works/.test(said), `${size.name}: the Hangar says what Mk III engines take: ${said.replace(/\s+/g, ' ')}`);
      await wants.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(OUT, `hangar-${size.name}.png`) });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    // docked at the Core's exchange: its Market tab, and its works
    await page.evaluate(() => window.__universeDebug.travel('home'));
    const market = page.locator('.universe-market');
    // (on a tablet the place's panel is tucked behind its chip: shown once the ship's there)
    // (a tablet's software GL flies slower: the waits are long, and what's waited for says when it's there)
    const home = await until(page, () => window.__universeDebug.state.at === 'home', null, 300000);
    const show = page.getByRole('button', { name: /Show the panel/ });
    if (size.isMobile && (await show.waitFor({ timeout: 60000 }).then(() => true, () => false))) await show.click();
    const docked = await market.waitFor({ state: 'attached', timeout: 180000 }).then(() => true, () => false);
    if (!docked) console.log(`--   ${size.name}: at home ${home}, its chip ${await show.isVisible().catch(() => false)}, the panel ${await page.locator('.universe-panel').count()}`);
    check(docked, `${size.name}: docked at the Core’s exchange, its Market tab open`);
    // (the arrival ring run out before any shot: 1.3 s of the scene's clock, longer in software GL)
    await until(page, () => !window.__universeDebug.scene.getObjectByName('arrival-pulse')?.visible, null, 60000);
    if (docked) {
      await market.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(OUT, `market-${size.name}${BEFORE ? '-before' : ''}.png`) });
      const icons = await market.locator('.universe-market-rows .good-icon').count();
      check(icons > 5, `${size.name}: ${icons} goods on the board with their icons`);
      if (!BEFORE) {
        // (what the Core's exchange wants: an industry hub's, drive coils and control boards among them; and its order)
        const wants = await market.locator('.universe-market-wants').innerText().catch(() => '');
        check(/Pays 1\.25× for/.test(wants) && /drive coils/.test(wants) && /control boards/.test(wants), `${size.name}: the exchange says what it wants: ${wants.replace(/\s+/g, ' ')}`);
        const tagged = await market.locator('.universe-market-rows li em[data-wanted]').count();
        check(tagged > 0, `${size.name}: ${tagged} goods on the board tagged as wanted here`);
        const order = market.locator('.universe-market-jobs li[data-order]');
        const said = (await order.innerText().catch(() => '')).replace(/\s+/g, ' ');
        check(/Wanted here: \d+ (drive coils|control boards)/.test(said) && /no deposit/.test(said), `${size.name}: the exchange's order: ${said}`);
        if (said) {
          await order.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          await page.screenshot({ path: join(OUT, `order-${size.name}.png`) });
        }
        await market.locator('.universe-market-wants').scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(OUT, `wants-${size.name}.png`) });
      }
      if (!BEFORE) {
        const works = market.locator('.universe-market-works');
        await works.scrollIntoViewIfNeeded();
        // (a count for what the hold feeds, and what's missing for what it can't)
        check((await works.locator('li[data-recipe="scrap-components"] .universe-market-count').count()) === 1, `${size.name}: the scrap's recipe has a count to choose`);
        const short = await works.locator('li[data-recipe="plating"] .universe-market-recipe-short').innerText().catch(() => '');
        check(/^Needs 1 more alloy$/.test(short.trim()), `${size.name}: the plating's recipe says what's missing: ${short}`);
        await works.locator('li[data-recipe="plating"]').scrollIntoViewIfNeeded().catch(() => {});
        await page.screenshot({ path: join(OUT, `works-${size.name}.png`) });
        await works.locator('li[data-recipe="scrap-components"] button[data-all]').click();
        const comps = await page.evaluate(() => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).count('components'));
        check(comps === 3, `${size.name}: the works made 4 scrap into 2 components (${comps} aboard)`);
        await page.waitForTimeout(300).then(() => page.screenshot({ path: join(OUT, `works-${size.name}-made.png`) }));
        await checkPanelEnd({ page, size, check, shot: (name) => page.screenshot({ path: join(OUT, `${name}.png`) }) }); // (its last button clear of the exits bar)
        // (the panel's ground opaque: nothing behind it reads through)
        const alpha = await page.evaluate(() => {
          const el = document.querySelector('.universe-panel:has(.universe-market)');
          const bg = window.getComputedStyle(el).backgroundColor;
          const m = bg.match(/rgba?\(([^)]+)\)/);
          const parts = m ? m[1].split(/[ ,/]+/).filter(Boolean) : [];
          return parts.length > 3 ? Number(parts[3]) : 1;
        });
        check(alpha === 1, `${size.name}: the market's panel has an opaque ground (alpha ${alpha})`);
        // (and on touch every button it draws a finger's size, the rows' Sell, Buy and Dump one among them: materials-touch.mjs)
        if (size.hasTouch && !BEFORE) await touchFloor({ page, scope: '.universe-market', what: 'the dock’s Market tab', size, check });
        if (size.name !== 'desktop') await page.screenshot({ path: join(OUT, `touch-market-${size.name}${BEFORE ? '-before' : ''}.png`) });
        // (a held good the exchange doesn't pay more for says where it's paid more: the components, wanted in a reef)
        const compWant = market.locator('.universe-market-rows li[data-good="components"] .universe-market-wanted');
        await compWant.waitFor({ timeout: 5000 }).catch(() => {});
        await until(page, () => /sectors? off|this sector/.test(document.querySelector('.universe-market-rows li[data-good="components"] .universe-market-wanted')?.textContent ?? ''), null, 5000);
        const compSaid = (await compWant.innerText().catch(() => '')).trim();
        // (and the nearest station you know that pays more, or not charted yet: said, no Fly there from a dock, wanted.js's bestKnown)
        check(/^Paid 1\.4× in .+?, (this sector|\d+ sectors? off) · Nearest you know: (not charted yet|.+?(, this sector|, \d+ sectors? off)?)$/.test(compSaid), `${size.name}: the components’ row says where they’re paid more, and the nearest station you know: “${compSaid}”`);
        check((await market.locator('.universe-market-rows .fm-good-go, .universe-market-rows li[data-good="components"] .universe-market-wanted button').count()) === 0, `${size.name}: no Fly there on a dock’s row`);
        const ironRow = await market.locator('.universe-market-rows li[data-good="iron"] .universe-market-wanted').count();
        check(ironRow === 0, `${size.name}: the iron’s row says nothing of elsewhere, the exchange needing it`);
        await compWant.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        const seenComp = await clear(page, '.universe-market-rows li[data-good="components"] .universe-market-wanted');
        check(seenComp.ok, `${size.name}: the components’ line is in view, on top, clear of the gauge and the exits (${seenComp.why})`);
        await page.screenshot({ path: join(OUT, `wanted-market-${size.name}.png`) });
        // (a far fight's shortage on a war good's row: materials-shortage.mjs)
        await checkShortage({ page, market, size, check, until, shot: (name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
        // (and an event's shock on one: materials-shock.mjs)
        await checkShockDocked({ page, market, size, check, until, shot: (name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
        // (all of a kind at once, trade.js's sellKind: the raw ore sold in one press, the rest left; then
        // the same with a delivery taken on for some of it, which stays aboard)
        await page.evaluate(() => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          h.add('titanium', 3, { sector: [4, 0, 2], pocket: null });
          h.add('ice', 2, { sector: [5, 1, 0], pocket: null });
        });
        const kinds = market.locator('.universe-market-kinds');
        const raw = kinds.locator('button[data-kind="raw"]');
        await raw.waitFor({ timeout: 5000 }).catch(() => {});
        const label = (await raw.innerText().catch(() => '')).trim();
        const was = await page.evaluate(() => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          return { iron: h.count('iron'), titanium: h.count('titanium'), ice: h.count('ice'), alloys: h.count('alloys'), credits: d.economy.credits };
        });
        const units = was.iron + was.titanium + was.ice;
        // (the HUD's hold gauge and the Market's head say the same count: the gauge follows the hold, scene.js's followHold)
        const counts = () => page.evaluate(() => ({ gauge: document.querySelector('.universe-cargo-count')?.textContent?.trim() ?? '', market: document.querySelector('.universe-market-head')?.textContent?.match(/Hold (\d+) \/ (\d+)/)?.slice(1).join('/') ?? '' }));
        const agreeBefore = await counts();
        check(agreeBefore.gauge !== '' && agreeBefore.gauge === agreeBefore.market, `${size.name}: the gauge and the Market agree, ${agreeBefore.gauge} and ${agreeBefore.market}`);
        const quote = Number(await raw.getAttribute('data-quote').catch(() => NaN));
        check(quote > 0 && label === `Sell all raw · ${units} · ${await priced(page, quote)}`, `${size.name}: a chip sells all the raw goods aboard, and says what it pays: “${label}”`);
        await kinds.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(OUT, `kinds-${size.name}.png`) });
        await raw.click();
        await page.waitForTimeout(300);
        const sold = await page.evaluate(() => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          return { iron: h.count('iron'), titanium: h.count('titanium'), ice: h.count('ice'), alloys: h.count('alloys'), credits: d.economy.credits, said: document.querySelector('.universe-market [role="status"]')?.textContent ?? '' };
        });
        check(sold.iron + sold.titanium + sold.ice === 0 && sold.alloys === was.alloys, `${size.name}: one press sold all ${units} raw units and left the alloys: ${sold.said}`);
        check(new RegExp(`^Sold ${units} units for ${await sumPattern(page)}`).test(sold.said), `${size.name}: it says how many and for what`);
        const paid = Number((sold.said.match(/for \D*([\d,]+)/)?.[1] ?? '').replace(/,/g, ''));
        check(paid > 0 && sold.credits - was.credits === paid, `${size.name}: the wallet rose by what it said, ${sold.credits - was.credits} credits`);
        check(sold.credits - was.credits === quote, `${size.name}: the sale paid just what the chip quoted, ${quote} credits`);
        const agreeAfter = await counts();
        check(agreeAfter.gauge === agreeAfter.market && agreeAfter.gauge !== agreeBefore.gauge, `${size.name}: after the press the gauge followed the sale at once, ${agreeAfter.gauge} and the Market ${agreeAfter.market}`);
        // (what the press did, said where it was pressed: over the station's wants, the chip's row's line; MarketAnswer.jsx)
        const seen = await answer(page);
        check(seen.ok && /^Sold \d+ units for/.test(seen.text), `${size.name}: the chip's answer is in view where it was pressed, on top, on no button (${seen.why}): “${seen.text}”`);
        check((await kinds.locator('button[data-kind="raw"]').count()) === 0, `${size.name}: the raw chip gone with the raw goods`);
        await page.screenshot({ path: join(OUT, `kinds-${size.name}-sold.png`) });
        // (your selling answered on a row, prices.js's yoursDown: 20 food sold here in four presses of its Sell all, the row
        // saying how far it has the price down and when it's back; nothing said before)
        const foodRow = market.locator('.universe-market-rows li[data-good="food"]');
        const yoursBefore = await foodRow.locator('.universe-market-yours').count();
        check(yoursBefore === 0, `${size.name}: the food’s row says nothing of your selling before any`);
        await foodRow.scrollIntoViewIfNeeded().catch(() => {});
        await page.screenshot({ path: join(OUT, `yours-${size.name}.png`) });
        for (let i = 0; i < 4; i++) {
          await page.evaluate(() => {
            const d = window.__universeDebug;
            d.market().hold('rv', d.state.core.hold).add('food', 5, { sector: [0, 0, 0], pocket: null });
          });
          await foodRow.locator('button', { hasText: /^Sell all$/ }).click();
          await page.waitForTimeout(150);
        }
        const yoursLine = (await foodRow.locator('.universe-market-yours').innerText().catch(() => '')).trim();
        check(/^Down 30% from your selling here · back to full in ~\d+ min$/.test(yoursLine), `${size.name}: 20 food sold, its row says so: “${yoursLine}”`);
        await foodRow.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        const seenYours = await clear(page, '.universe-market-rows li[data-good="food"] .universe-market-yours');
        check(seenYours.ok, `${size.name}: the food’s line is in view, nothing drawn over it (${seenYours.why})`);
        await page.screenshot({ path: join(OUT, `yours-${size.name}-sold.png`) });
        // (a press's answer takes no room: the next row's buttons stay where they were before the press, while it's said and
        // after it goes; it lies over its own row's line, on no button, and goes after its seconds)
        await page.evaluate(() => {
          const d = window.__universeDebug;
          d.market().hold('rv', d.state.core.hold).add('food', 6, { sector: [0, 0, 0], pocket: null });
        });
        await page.waitForTimeout(300);
        const nextY = () =>
          page.evaluate(() => {
            const li = document.querySelector('.universe-market-rows li[data-good="food"]')?.nextElementSibling;
            return li?.querySelector('button')?.getBoundingClientRect().top ?? null;
          });
        await foodRow.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        const y0 = await nextY();
        await foodRow.locator('button', { hasText: /^Sell ·/ }).click();
        await page.waitForTimeout(250);
        const y1 = await nextY();
        const said1 = await answer(page);
        check(said1.ok && /^Sold 1 food for/.test(said1.text), `${size.name}: a Sell's answer is on its own row, on top, on no button (${said1.why}): “${said1.text}”`);
        await page.screenshot({ path: join(OUT, `answer-${size.name}.png`) });
        await until(page, () => !document.querySelector('.universe-market-answer'), null, 10000);
        const y2 = await nextY();
        check(y0 !== null && y0 === y1 && y1 === y2, `${size.name}: the next row’s buttons don’t move as the answer comes and goes (${y0}, ${y1}, ${y2})`);
        // (its four seconds, timed in the page: a press, and the frames till the answer's gone; the check's own round trips,
        // slow on a software renderer, kept out of it)
        const lasted = await page.evaluate(
          () =>
            new Promise((done) => {
              const btn = [...document.querySelectorAll('.universe-market-rows li[data-good="food"] button')].find((b) => /^Sell ·/.test(b.textContent));
              const t0 = performance.now();
              btn.click();
              const tick = () => (document.querySelector('.universe-market-answer') && performance.now() - t0 < 10000 ? window.requestAnimationFrame(tick) : done(performance.now() - t0));
              setTimeout(tick, 100);
            }),
        );
        check(lasted >= 3900 && lasted <= 5500, `${size.name}: the answer goes after its four seconds (${(lasted / 1000).toFixed(2)} s, timed in the page)`);
        // (a newer answer in an older one's stead: two presses, one answer, the second's words)
        await foodRow.locator('button', { hasText: /^Sell ·/ }).click();
        await page.waitForTimeout(150);
        await foodRow.locator('button', { hasText: /^Sell ·/ }).click();
        await page.waitForTimeout(250);
        const ones = await page.locator('.universe-market-answer').count();
        check(ones === 1, `${size.name}: a newer answer stands in the older one's stead (${ones} said)`);
        // (the last of a good sold, its row gone: the answer's said at the row now where it was, still in view)
        const spiceN = await page.evaluate(() => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          h.add('spice', 3, { sector: [0, 0, 0], pocket: 'starwars' });
          return h.count('spice');
        });
        const spiceRow = market.locator('.universe-market-rows li[data-good="spice"]');
        await spiceRow.waitFor({ timeout: 5000 }).catch(() => {});
        await spiceRow.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        await spiceRow.locator('button', { hasText: /^Sell all$/ }).click();
        await page.waitForTimeout(300);
        const lastGone = await spiceRow.count();
        const said2 = await answer(page);
        check(lastGone === 0 && said2.ok && new RegExp(`^Sold ${spiceN} spice for`).test(said2.text), `${size.name}: the last spice sold, its row gone, the answer still in view (${said2.why}): “${said2.text}”`);
        await page.screenshot({ path: join(OUT, `answer-${size.name}-last.png`) });
        await page.waitForTimeout(4200);
        // (a Buy on a good with none aboard and nothing said under its name: the answer said whole on its row, on top
        // and on no button, as the row takes on the lines of a good aboard)
        const bare = await page.evaluate(() => {
          const li = [...document.querySelectorAll('.universe-market-rows li[data-good]')].find((x) => !x.querySelector('.universe-market-name b, .universe-market-story, .universe-market-yours, .universe-market-wanted, .universe-market-makes') && [...x.querySelectorAll('button')].some((b) => /^Buy ·/.test(b.textContent) && !b.disabled));
          return li?.dataset.good ?? null;
        });
        check(Boolean(bare), `${size.name}: a good with none aboard and nothing under its name is on the board to buy (${bare})`);
        if (bare) {
          const bareRow = market.locator(`.universe-market-rows li[data-good="${bare}"]`);
          await bareRow.scrollIntoViewIfNeeded().catch(() => {});
          await page.waitForTimeout(300);
          await bareRow.locator('button', { hasText: /^Buy ·/ }).click();
          await page.waitForTimeout(300);
          const said3 = await answer(page);
          check(said3.ok && /^Bought one /.test(said3.text), `${size.name}: a Buy on a good with none aboard is said whole on its row, on top, on no button (${said3.why}): “${said3.text}”`);
          await page.screenshot({ path: join(OUT, `answer-${size.name}-bought.png`) });
          await page.waitForTimeout(4200);
        }
        // (this hour's order at the exchange, from the Cargo tab's panel of orders at the stations you know: taken there,
        // then the goods brought and delivered at the dock for its pay; contracts.js's ordersKnown and takeOrder)
        const orderTab = page.locator('.fm-cargo');
        for (let i = 0; i < 3 && !(await orderTab.isVisible().catch(() => false)); i++) {
          await page.keyboard.press('i');
          if (await orderTab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
        }
        const ord = page.locator('.fm-orders li[data-order]').first();
        await ord.waitFor({ timeout: 5000 }).catch(() => {});
        const ordSaid = (await ord.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        const ordId = await ord.getAttribute('data-order').catch(() => null);
        check(Boolean(ordId) && / wants \d+ .+ within 60 min/.test(ordSaid) && new RegExp(`Pays ${await sumPattern(page)} on delivery, this sector`).test(ordSaid) && /aboard/.test(ordSaid), `${size.name}: the Cargo tab lists the exchange’s order: “${ordSaid}”`);
        check((await ord.locator('.fm-job-go').count()) === 1, `${size.name}: the order has its way there`);
        await ord.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(300);
        const seenOrd = await clear(page, '.fm-orders li[data-order]');
        check(seenOrd.ok, `${size.name}: the order is in view, nothing drawn over it (${seenOrd.why})`);
        await page.screenshot({ path: join(OUT, `orders-${size.name}.png`) });
        await ord.locator('.fm-order-take').click();
        await page.waitForTimeout(300);
        const job = await page.evaluate((id) => window.__universeDebug.market().jobs().find((j) => j.id === id) ?? null, ordId);
        const listed = await page.locator(`.fm-orders li[data-order="${ordId}"]`).count();
        const asJob = await page.locator('.fm-jobs .fm-job').count();
        check(job && job.kind === 'order' && listed === 0 && asJob > 0, `${size.name}: taken from the panel: a delivery now (${job ? `${job.n} ${job.good}, ${job.pay} ¢` : 'none'}), off the panel`);
        await page.locator('.fm-jobs').scrollIntoViewIfNeeded().catch(() => {});
        await page.screenshot({ path: join(OUT, `orders-${size.name}-taken.png`) });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        // (the goods brought: made room for, put aboard; then delivered at the dock, its pay on delivery)
        const paidBefore = await page.evaluate((j) => {
          const d = window.__universeDebug;
          const h = d.market().hold('rv', d.state.core.hold);
          for (const g of ['spice', 'scrap', 'contraband']) h.remove(g, 99);
          h.add(j.good, j.n, { sector: [0, 0, 0], pocket: null });
          return d.economy.credits;
        }, job);
        const deliver = market.locator(`.universe-market-jobs li[data-job="${ordId}"] button`);
        await deliver.waitFor({ timeout: 5000 }).catch(() => {});
        await deliver.click().catch(() => {});
        await page.waitForTimeout(300);
        const paidAfter = await page.evaluate((id) => ({ credits: window.__universeDebug.economy.credits, left: window.__universeDebug.market().jobs().some((j) => j.id === id) }), ordId);
        check(job && paidAfter.credits - paidBefore === job.pay && !paidAfter.left, `${size.name}: delivered at the dock, its pay on delivery: ${paidAfter.credits - paidBefore} ¢`);
        await market.locator('[role="status"]').scrollIntoViewIfNeeded().catch(() => {});
        await page.screenshot({ path: join(OUT, `orders-${size.name}-delivered.png`) });
      }
    }
    // a galaxy port's works: Tatooine's, a frontier post (trade.js's galaxyPort), the hold carried in from the map
    if (!BEFORE) {
      await page.keyboard.press('Escape');
      // (the hold saved, then the galaxy loaded afresh: the map's scene let go of, as a visitor's jump there does;
      // two shield cells and an ammo pack aboard, for the galaxy's fight: materials-galaxy-aids.mjs)
      await page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        h.add('cells', 2, { sector: [0, 0, 0], pocket: null });
        h.add('ammo', 1, { sector: [0, 0, 0], pocket: null });
        d.market().flush();
      });
      await page.waitForTimeout(1500);
      await page.goto(`${base}/?quality=low#/galaxy/tatooine`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      const ready = await until(page, () => window.__galaxyDebug?.state?.ship && window.__galaxyDebug.state.space?.goals, null, 600000);
      check(ready, `${size.name}: the galaxy's Tatooine is up`);
      if (ready) {
        const goal = await page.evaluate(() => {
          const d = window.__galaxyDebug;
          return Object.keys(d.state.space.goals).find((k) => !d.state.space.goals[k].into);
        });
        // (the autopilot takes it once the arrival's jump is done: asked again till it's taken, or the ship's there)
        const taken = await until(page, (id) => window.__galaxyDebug.state.at === id || window.__galaxyDebug.goTo(id), goal, 240000);
        check(taken, `${size.name}: the autopilot took the ship towards ${goal}`);
        await until(page, (id) => window.__galaxyDebug.state.at === id, goal, 300000);
        const chip = page.locator('.galaxy-panel').getByRole('button', { name: /Show the panel/ });
        if (await chip.waitFor({ timeout: 15000 }).then(() => true, () => false)) await chip.click();
        const port = page.locator('.galaxy-panel .universe-market-works');
        const there = await port.waitFor({ state: 'attached', timeout: 120000 }).then(() => true, () => false);
        const recipes = there ? await port.locator('li[data-recipe]').count() : 0;
        check(there && recipes > 0, `${size.name}: at ${goal}, Tatooine’s port runs ${recipes} recipes`);
        if (there) {
          // (the galaxy's scene drawn first: its camera somewhere, and frames past it. A guard as well as a
          // wait: on 2026-12-06 the galaxy flight's camera and speed were NaN from the page's load, every
          // ship, its labels all at (0, 0), and the picture black: fixed by #1670)
          const drawn = await until(page, () => {
            const d = window.__galaxyDebug;
            const c = d?.camera?.position;
            const f = d?.renderer?.info?.render?.frame ?? 0;
            window.__materialsFrame ??= f;
            return Boolean(c) && [c.x, c.y, c.z].every(Number.isFinite) && f - window.__materialsFrame > 20;
          }, null, 60000);
          check(drawn, `${size.name}: the galaxy's camera is finite and its scene drawn before the picture`);
          // (and its place labels where they belong, not piled in the corner a NaN projection puts them;
          // a label off screen or behind the camera is parked there hidden: only a seen one counts)
          const piled = await page.evaluate(() => [...document.querySelectorAll('.galaxy-label')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.left < 2 && b.top < 2 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).length);
          check(piled === 0, `${size.name}: no galaxy label piled at the top-left corner (${piled})`);
          await port.scrollIntoViewIfNeeded();
          await page.waitForTimeout(800);
          await page.screenshot({ path: join(OUT, `port-${size.name}.png`) });
        }
        await checkGalaxyAids({ page, size, check, until, shot: (name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
      }
    }
    check(!errors.length, `${size.name}: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
    await ctx.close();
  }
  // (a controller's stick clicks, in a context of its own so the rest stays out of pad mode: materials-pad-aids.mjs)
  // (a galaxy port of every other kind than Tatooine's, its works: materials-galaxy-ports.mjs, --only ports alone)
  if (!BEFORE && (!args.only || args.only === 'ports')) await checkGalaxyPorts({ browser, base, root: ROOT, check, until, shot: (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
  for (const [only, run] of [['charted', checkCharted], ['pod', checkPod], ['lone', checkLone]]) if (!BEFORE && (!args.only || args.only === only)) await run({ browser, base, check, until, shot: (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
  if (!BEFORE && (!args.only || args.only === 'pad')) await checkPadAids({ browser, base, check, until, shot: (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) }) });
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
