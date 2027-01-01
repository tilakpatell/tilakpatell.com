/* global window, document */
// The market in a browser: dock at a generated station, buy a good into the
// hold and sell it back for less.
//
//   node scripts/market-check.mjs [--url http://127.0.0.1:5173] [--out lab/market] [--chromium /path]
//
// It starts the dev server unless --url names one, opens /universe flying the
// RV, goes out past the Core (61,000 east, as the endless check does), waits
// for a station, jumps to it and docks, shuts the Hangar the dock opens (the
// flight menu's Shipyard), and on the place card's Market: earns credits, buys one of the first good, reads
// tp-ships for it in the RV's hold, sells it back, and checks the credits came
// back short of what it cost; then parks at Home and finds the Core's
// exchange on its card. Shots in lab/market. Exit 1 on any miss.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { parseArgs } from './lib/args.mjs';
import { findChromium, launchArgs } from './lib/chromium.mjs';
import { startVite } from './lib/server.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const OUT = join(ROOT, typeof args.out === 'string' ? args.out : 'lab/market');

// ── the server: the dev server, as universe-check.mjs starts it ──
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) ({ base, server } = await startVite({ root: ROOT }));

const exe = findChromium({ preferred: typeof args.chromium === 'string' ? args.chromium : null });
if (!exe) throw new Error('no Chromium (set CHROMIUM=/path/to/chrome)');
const browser = await chromium.launch({ executablePath: exe, args: launchArgs({ angle: 'swiftshader' }) });
await mkdir(OUT, { recursive: true });
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const pass = (what) => console.log(`ok   ${what}`);

const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true, () => false);
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-quality', 'low');
    localStorage.setItem('tp-universe-ship', '"rv"');
    window.__tpKeepFrames = true;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  await page.goto(`${base}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  if (!(await until(page, () => window.__universeDebug.places.stations().length > 0, null, 300000))) throw new Error('no station loaded');
  const st = await page.evaluate(() => window.__universeDebug.places.stations()[0]);
  await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), st.id);
  if (await until(page, (id) => window.__universe().docked === id, st.id, 300000)) pass(`docked at ${st.name}`);
  else throw new Error(`never docked at ${st.id}`);
  // (the arrival ring run out before any shot: 1.3 s of the scene's clock, longer in software GL)
  await until(page, () => !window.__universeDebug.scene.getObjectByName('arrival-pulse')?.visible, null, 60000);
  // (the dock opens the Hangar: flying, it's the flight menu's Shipyard page; Escape shuts either, and the side panel's back while docked)
  await until(page, () => Boolean(document.querySelector('.hangar-panel, .hud-pause')), null, 30000);
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('.hangar-panel, .hud-pause'), null, 30000);
  const marketBox = page.locator('.universe-market');
  if (await marketBox.waitFor({ timeout: 60000 }).then(() => true, () => false)) pass('the place card shows the Market');
  else throw new Error('no Market on the card');
  // (the wallet loads once something asks for it: the Market has, by now)
  await until(page, () => Boolean(window.__universeDebug.economy), null, 60000);
  await page.evaluate(() => window.__universeDebug.economy.earn('warWin', 4));
  await page.waitForTimeout(1000);
  // the hull: a hit wears it, and the dock repairs it for credits (ships/repairs.js)
  await page.evaluate(() => window.__universeDebug.hurt(60));
  const worn = await page.evaluate(() => window.__universeDebug.market().wearOf('rv'));
  const fix = marketBox.locator('.universe-market-repair button');
  if (worn > 0 && (await fix.waitFor({ timeout: 10000 }).then(() => true, () => false))) {
    const cost = await fix.innerText();
    const was = await page.evaluate(() => window.__universeDebug.economy.credits);
    await fix.click();
    const after = await page.evaluate(() => ({ wear: window.__universeDebug.market().wearOf('rv'), credits: window.__universeDebug.economy.credits }));
    if (after.wear === 0 && after.credits < was) pass(`a hit wore the hull ${Math.round(worn * 100)}%, repaired at the dock: ${cost}`);
    else fail(`the repair: ${JSON.stringify({ worn, cost, was, after })}`);
  } else fail(`a hit wore the hull ${worn}, and no Repair showed`);
  await page.screenshot({ path: join(OUT, 'market.png') });
  const before = await page.evaluate(() => window.__universeDebug.economy.credits);
  const row = marketBox.locator('li').first();
  const good = await row.getAttribute('data-good');
  await row.getByRole('button', { name: /^Buy/ }).click();
  await until(page, (g) => JSON.stringify(JSON.parse(localStorage.getItem('tp-ships') ?? '{}')).includes(`"good":"${g}"`), good, 5000);
  const held = await page.evaluate(() => JSON.parse(localStorage.getItem('tp-ships') ?? '{}').data?.rv?.hold ?? []);
  if (held.some((l) => l.good === good && l.n === 1)) pass(`one ${good} in the RV's hold`);
  else fail(`the RV's hold: ${JSON.stringify(held)}`);
  const paid = before - (await page.evaluate(() => window.__universeDebug.economy.credits));
  await row.getByRole('button', { name: /^Sell ·/ }).click();
  const after = await page.evaluate(() => window.__universeDebug.economy.credits);
  if (after > before - paid && after < before) pass(`sold back: paid ${paid}, got ${after - (before - paid)}`);
  else fail(`credits ${before} → ${before - paid} → ${after}`);
  await page.screenshot({ path: join(OUT, 'sold.png') });
  // a delivery contract: taken here if one's to Home this hour (delivered there, below), else any, its load in the hold
  const offers = marketBox.locator('[data-offer]');
  const toHome = offers.filter({ hasText: 'Core’s exchange' }).first();
  const pick = (await toHome.count()) ? toHome : offers.first();
  let job = null;
  if (await pick.count()) {
    await pick.getByRole('button', { name: 'Take it' }).click();
    job = await page.evaluate(() => window.__universeDebug.market().jobs()[0] ?? null);
    if (job && (await page.evaluate((g) => window.__universeDebug.market().hold('rv', 16).count(g), job.good)) >= job.n) pass(`took a contract: ${job.n} ${job.good} to ${job.toLabel}`);
    else fail(`the contract taken: ${JSON.stringify(job)}`);
  } else fail('no contracts offered');
  // the hold insured here, for a fee (market/sinks.js)
  const insure = marketBox.locator('[data-insure] button');
  if (await insure.count()) {
    const label = await insure.innerText();
    await insure.click();
    const cover = await page.evaluate(() => window.__universeDebug.market().insuredOf('rv'));
    if (cover > 0) pass(`insured the hold (${cover} ¢ of goods): ${label}`);
    else fail(`insuring: ${label}, cover ${cover}`);
  } else fail('no Insure with goods in the hold');
  const sinceHome = await page.evaluate(() => Date.now());
  // the Core's exchange, on the Home station's card while the ship's there
  // (picked through the page, as a pilot picks it: its address, then flown to)
  await page.evaluate(() => {
    window.location.hash = '#/universe/home';
  });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const d = window.__universeDebug;
    if (d.state.at !== 'home' && !d.state.jump && !d.state.auto) d.travel('home', 'hyper');
  });
  if (await until(page, () => window.__universeDebug.state.at === 'home', null, 300000)) {
    // (the jump's overlay plays out first, and the page picks Home after it: a while, in software)
    await until(page, () => window.location.hash.endsWith('/home'), null, 180000);
    const card = page.locator('.universe-market');
    if (await card.waitFor({ timeout: 120000 }).then(() => true, () => false)) {
      const head = await card.locator('.universe-market-head').innerText();
      if (/Core’s exchange/.test(head)) pass(`at Home: ${head.replace(/\s+/g, ' ')}`);
      else fail(`Home's market head: ${head}`);
    } else fail(`no market on the Home station’s card: ${JSON.stringify(await page.evaluate(() => ({ hash: window.location.hash, at: window.__universeDebug.state.at, sel: window.__universeDebug.state.sel, panel: document.querySelector('.universe-panel')?.getAttribute('aria-label') })))}`);
    // the contract, if it was to Home: delivered on arrival, the deposit and the pay
    if (job?.to === 'home') {
      const left = await page.evaluate(() => window.__universeDebug.market().jobs().length);
      const said = await page.locator('.universe-market [role="status"]').innerText().catch(() => '');
      if (left === 0 && /Delivered/.test(said)) pass(`delivered at Home: ${said}`);
      else fail(`the contract to Home: ${left} jobs left, said “${said}”`);
    }
    // a busy market's docking fee (market/sinks.js): 5 + 3 a tier, the RV at Mk I
    const fee = await page.evaluate((t) => window.__universeDebug.economy.log.filter((e) => e.t >= t && e.kind === 'spend').map((e) => e.n), sinceHome);
    if (fee.includes(8)) pass(`docking at Home cost the fee: 8 ¢`);
    else fail(`the spends since leaving for Home: ${JSON.stringify(fee)}`);
    // the trade log: both stations docked at are known, and Home's rows say where a good fetches more
    const log = await page.evaluate(() => ({ known: window.__universeDebug.market()?.known?.().map((s) => s.stationId) ?? [], tips: [...document.querySelectorAll('.universe-market-tip')].map((e) => e.textContent) }));
    if (log.known.includes('home') && log.known.length >= 2) pass(`the trade log knows ${log.known.length} stations; Home's tips: ${JSON.stringify(log.tips.slice(0, 3))}`);
    else fail(`the trade log knows ${JSON.stringify(log.known)}`);
    await page.screenshot({ path: join(OUT, 'home.png') });
    // a tip's way there: Fly there sets the ship off for the station it names
    const fly = page.locator('.universe-market-tip .universe-market-fly').first();
    if (await fly.count()) {
      const label = await fly.getAttribute('aria-label');
      await fly.click();
      const going = await until(page, () => Boolean(window.__universeDebug.state.auto || window.__universeDebug.state.jump), null, 20000);
      if (going) pass(`a tip's Fly there sets off: ${label}`);
      else fail(`${label}: the ship didn't set off`);
    } else fail('no Fly there on a tip at Home');
  } else fail('never parked at Home');
  if (errors.length) fail(`page errors: ${errors.join(' | ')}`);
  else pass('no page errors');
  await ctx.close();
} catch (e) {
  fail(String(e.message ?? e));
} finally {
  await browser.close();
  server?.kill();
}
process.exit(failed ? 1 : 0);
