/* global window, document */
// A home station’s things to do, done in a browser (places/homeDo.js): the
// ship put by the station, E to land, the walk chosen, and once out on foot
// you are stood at each of its use spots in turn (the dock’s `put`), facing
// it, and E pressed on the keyboard: the board in the lobby (the list opens),
// each thing to use (the station’s scene answers), each sheet (opened, shot,
// shut with Esc; a line typed in one that takes typing). Then each exhibit a
// row asks to be read is opened. A picture before and after each press, with
// the frame’s draw calls and triangles against half the quality level’s row
// of src/lib/budgets.js (scripts/home-inside-check.mjs’s way). It fails on a
// page error, a frame over, a use spot with no prompt, a row left undone, a
// prize not paid or paid twice (the wallet’s credits before and after, and
// after every spot is pressed a second time), or a save that does not say
// what was done.
//
//   node scripts/home-do-check.mjs [--station terminal] [--quality mid] [--out lab/home-do] [--ship falcon]
//     [--port 5297] [--type about] [--at "x,z,yaw[;x,z,yaw…]"] [--no-budget]
//
// A sheet a row is done in by playing it (a dial turned, a channel picked) is played by the station’s own
// moves, where it has them: scripts/home-do-plays/<station>.mjs exports PLAYS, a sheet’s name → async
// (page) → void, run in place of typing once the sheet is open.
//
// --at adds views of your own (metres, the station’s; yaw 0 looks north), shot before anything is done and
// again after everything is.
//
// It starts its own dev server. Headless Chromium draws in software: a station
// takes a few minutes, and its frame times say nothing of a real chip’s.

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { BUDGET_ROWS, budget } from '../src/lib/budgets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HOMES = ['home', 'experience', 'projects', 'resume', 'contact', 'terminal'];
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const which = String(args.station ?? 'terminal');
const stations = which === 'all' ? HOMES : which.split(',');
for (const id of stations) if (!HOMES.includes(id)) throw new Error(`--station is one of ${HOMES.join(', ')} or all, not ${id}`);
const quality = String(args.quality ?? 'mid');
if (!BUDGET_ROWS[quality]) throw new Error(`--quality is a row of src/lib/budgets.js, not ${quality}`);
const ship = String(args.ship ?? 'falcon');
const out = resolve(ROOT, String(args.out ?? 'lab/home-do'));
const port = Number(args.port ?? 5297);
const typed = String(args.type ?? 'about');
const views = args.at ? String(args.at).split(';').map((v) => v.split(',').map(Number)) : [];
const held = !args['no-budget'];
const half = { tris: budget(quality).tris / 2, calls: budget(quality).calls / 2 };
await mkdir(out, { recursive: true });

const { createServer } = await import('vite');
process.chdir(ROOT);
const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const screen = { width: 1280, height: 800 };
const rows = [];
const summary = [];
const errors = [];
let failed = false;
const fail = (why) => {
  failed = true;
  console.error(`FAIL ${why}`);
};

// one whole frame’s count, every pass in it (dock-check.mjs’s way)
const frame = (page) =>
  page.evaluate(async () => {
    const { renderer } = window.__universeDebug;
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    let calls = 0;
    let triangles = 0;
    try {
      for (let i = 0; i < 8 && calls === 0; i++) {
        renderer.info.reset();
        await window.__universe().frames(1);
        ({ calls, triangles } = renderer.info.render);
      }
    } finally {
      renderer.info.autoReset = auto;
    }
    const m = renderer.info.memory;
    return { calls, triangles, textures: m.textures, geometries: m.geometries };
  });

async function visit(id) {
  const ctx = await browser.newContext({ viewport: screen, screen });
  const plays = (await import(`./home-do-plays/${id}.mjs`).catch(() => null))?.PLAYS ?? {};
  ctx.setDefaultNavigationTimeout(300000);
  await ctx.addInitScript((ship) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-start', '"universe"');
    set('tp-sound', 'off');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-software', JSON.stringify('on'));
    set('tp-tour', 'skipped');
    set('tp-map3d', 'force');
    set('tp-home-way', JSON.stringify('walk'));
    set('tp-universe-ship', JSON.stringify(ship));
    window.__tpNoShaderChecks = true;
  }, ship);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${id}: ${String(e)}`));
  const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 250 }).then(
    () => true,
    () => false,
  );
  const shot = async (name, extra = {}) => {
    await page.waitForTimeout(700);
    const row = { station: id, name, ...(await frame(page)), ...extra, shot: `${id}-${name}.jpg` };
    await page.screenshot({ path: join(out, row.shot), type: 'jpeg', quality: 84, timeout: 120000 });
    row.over = row.triangles > half.tris || row.calls > half.calls;
    rows.push(row);
    console.log(JSON.stringify(row));
    if (held && row.over) fail(`${id} ${name}: ${row.calls} calls and ${row.triangles} triangles, over half of ${quality}’s row (${half.calls}, ${half.tris})`);
    return row;
  };
  try {
    await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded' });
    if (!(await until(() => window.__universeDebug?.state?.model && document.querySelector('.universe-map')?.dataset.gl === 'on', null, 600000))) throw new Error('the map never came');
    // the ship beside the station, still, till the map says it is there (the stations go round the sun: put again as it moves on)
    const parked = await until(
      (id) => {
        const d = window.__universeDebug;
        if (d.state.at === id) return true;
        const at = d.home.at(id);
        if (at && d.state.ship) d.teleport(at[0] + 6, at[1], at[2] + 6);
        return false;
      },
      id,
      120000,
    );
    if (!parked) throw new Error('never parked by the station');
    // E: its code may still be coming (the first press says so), so press till it runs in
    const ran = await until(
      () => {
        const d = window.__universeDebug;
        if (d.dock.now().phase) return true;
        d.home.press();
        return false;
      },
      null,
      120000,
    );
    if (!ran) throw new Error('the press did not land');
    if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000))) throw new Error(`never out on foot (${(await page.evaluate(() => window.__universeDebug.dock.now().phase)) ?? 'no phase'})`);
    await page.waitForTimeout(2500);
    const D = () => page.evaluate(() => JSON.parse(window.localStorage.getItem('tp-home-done') ?? 'null'));
    const credits = () => page.evaluate(() => window.__universeDebug.economy?.credits ?? null);
    if (!(await until(() => Boolean(window.__universeDebug.economy), null, 60000))) throw new Error('the wallet never came');
    const before = await credits();
    const todo = await page.evaluate(async (id) => (await import('/src/components/universe/places/homeDo.js')).homeDo.at(id).rows, id);
    if (!todo.length) throw new Error('nothing to do here');
    const me = await page.evaluate(() => window.__universeDebug.dock.now().me);
    const uses = me.spots.filter((s) => s.kind === 'use');
    const put = async (s) => {
      const yaw = Math.atan2(-(s.px - s.x), -(s.pz - s.z));
      if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [s.x, s.z, yaw]))) return false;
      await page.waitForTimeout(1800);
      return true;
    };
    const prompt = () => page.evaluate(() => window.__universeDebug.dock.now().info?.spot?.use ?? null);
    const press = async (s, again = false) => {
      if (!(await put(s))) return fail(`${id}: no standing at ${s.id}`);
      const offered = await prompt();
      if (!again) {
        if (offered !== s.use) fail(`${id}: ${s.id} is not offered where you stand at it (${offered})`);
        await shot(`${s.use}-at`, { spot: s.id });
      }
      if (offered !== s.use) return undefined;
      await page.keyboard.press('e');
      await page.waitForTimeout(1200);
      if (s.use === 'board') {
        // (a busy station drawn in software takes a while to answer: up to ten seconds)
        if (!(await page.locator('.home-do-list').waitFor({ state: 'attached', timeout: 10000 }).then(() => true, () => false))) fail(`${id}: the board opened no list`);
        if (!again) await shot('board-list', { spot: s.id });
        await page.keyboard.press('Escape');
      } else if (s.sheet) {
        if (!(await until(() => Boolean(document.querySelector('.home-use [role="log"], .home-use-body > *')), null, 30000))) fail(`${id}: ${s.id} opened no sheet`);
        const field = page.locator('.home-use input').first();
        if (plays[s.sheet]) await plays[s.sheet](page);
        else if (await field.count()) {
          await field.fill(typed);
          await field.press('Enter');
          await page.waitForTimeout(500);
        }
        if (!again) await shot(`${s.use}-sheet`, { spot: s.id, sheet: s.sheet });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        if (await page.locator('.home-use').count()) fail(`${id}: Esc did not shut the ${s.sheet} sheet`);
      } else if (!again) await shot(`${s.use}-used`, { spot: s.id });
      return undefined;
    };
    // (views of your own, before anything is done and after everything is: a set piece that answers)
    const look = async (when) => {
      let n = 0;
      for (const [x, z, yaw = 0] of views) {
        if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) fail(`${id}: --at ${x},${z} is in no room`);
        else (await page.waitForTimeout(2600)), await shot(`view-${++n}-${when}`, { at: [x, z, yaw] });
      }
    };
    await look('before');
    for (const s of uses) await press(s);
    // each exhibit a row asks to be read: its card opened and shut
    for (const slot of new Set(todo.filter((r) => r.by === 'read').flatMap((r) => r.of))) {
      await page.evaluate((slot) => window.__universeDebug.home.card(slot), slot);
      await page.waitForTimeout(700);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(1200);
    const list = await page.evaluate(async (id) => (await import('/src/components/universe/places/homeDo.js')).homeDo.at(id).list().quests, id);
    for (const q of list) if (!q.done && todo.find((r) => r.id === q.id && ['use', 'read'].includes(r.by))) fail(`${id}: “${q.name}” is not done`);
    const due = todo.filter((r) => list.find((q) => q.id === r.id)?.done).reduce((n, r) => n + r.prize, 0);
    const paid = (await credits()) - before;
    const each = await page.evaluate(async () => (await import('/src/components/universe/economy.js')).EARN.homeDone.credits);
    if (paid < due * each) fail(`${id}: ${paid} credits paid for ${due} prizes of ${each}`);
    // (and never twice: every spot pressed again, the wallet as it was)
    for (const s of uses) await press(s, true);
    await page.waitForTimeout(800);
    const after = (await credits()) - before;
    if (after !== paid) fail(`${id}: paid again on a second press (${paid} then ${after})`);
    const kept = await D();
    if (!kept?.seen?.[id]?.length || kept.paid?.[id]?.length !== list.filter((q) => q.done).length) fail(`${id}: the save does not say what was done (${JSON.stringify(kept)})`);
    await look('after');
    const s0 = uses.find((s) => !s.sheet && s.use !== 'board') ?? uses[0];
    await put(s0);
    await shot('all-done', { done: list.filter((q) => q.done).length, of: list.length, paid, prizes: due });
    summary.push({ station: id, rows: list.length, done: list.filter((q) => q.done).length, uses: uses.length, paid, prizes: due, each });
  } catch (e) {
    fail(`${id}: ${e.message}`);
    await page.screenshot({ path: join(out, `${id}-failed.jpg`), type: 'jpeg', quality: 80, timeout: 60000 }).catch(() => {});
  } finally {
    await ctx.close();
  }
}

try {
  for (const id of stations) await visit(id);
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) fail(`page error, ${e}`);
await writeFile(join(out, 'report.json'), `${JSON.stringify({ quality, half, summary, rows, errors }, null, 2)}\n`);
console.log(`${rows.length} frames in ${out}${failed ? ', failed' : ''}`);
process.exit(failed ? 1 : 0);
