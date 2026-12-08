/* global window, document */
// A browser check of the planet powers and the space physics they set off
// (universe/cataclysm/). With the dev server up (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/cataclysm-check.mjs [--ship falcon] [--quality mid|low] [--touch]
// For each crew (or the one asked for), in generated space (E:1,0), inside
// the nearest system with a rock world:
// 1. the ship put off a world, its nose on it; B, and the power plays:
//    the payload flown in and set off (a crater, the world knocked loose),
//    the vaporiser's beam till the world boils away, Luke's lift and throw,
//    Walt's magnet and its arcs;
// 2. the use spent and the tile saying so, and B again refused when the uses
//    are gone;
// 3. once (the first ship): a world sent at its star, which takes it.
// With --touch, a tablet (1180 × 820, touch): the power's tile is in the
// thumbs' grid, on the screen and clear of the other buttons, and every press
// is a tap on it, not B.
// Pictures of each go to OUT. Headless Chromium draws in software, slowly,
// and the physics steps on the frame's time: a picture is the frame nearest
// the moment asked for.
import { chromium } from 'playwright-core';
import { bodyFinder } from './lib/endless-gas.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const only = flag('--ship', null);
const quality = flag('--quality', 'mid');
const touch = args.includes('--touch');
const out = process.env.OUT ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
const SHIPS = only ? [only] : ['falcon', 'cruiser', 'xwing', 'rv'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let failed = 0;
const ok = (good, what) => {
  if (!good) failed++;
  console.log(good ? 'ok  ' : 'FAIL', what);
  return good;
};

async function run(ship, first) {
  const ctx = await browser.newContext(touch ? { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((ship) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', JSON.stringify(ship));
    window.localStorage.removeItem('tp:planet-powers');
  }, ship);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${ship}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${ship}: ${m.text()}`));
  const shot = (name) => page.screenshot({ path: `${out}/cataclysm-${ship}${touch ? '-touch' : ''}-${name}.png`, timeout: 180000 }).catch((e) => errors.push(`shot ${name}: ${e.message}`));
  // (the power: B, or on a tablet a tap on its tile in the thumbs' grid)
  const TILE = touch ? '.universe-thumbs .hud-power[data-slot="planet"]' : '.hud-power[data-slot="planet"]';
  const press = async () => {
    if (!touch) return page.keyboard.press('b');
    const tile = await page.$(TILE);
    if (!tile) return errors.push(`${ship}: no planet tile in the thumbs`);
    await tile.tap({ timeout: 20000 }).catch((e) => errors.push(`${ship}: the tile's tap: ${e.message}`));
  };
  const until = (fn, arg, timeout = 300000) =>
    page
      .waitForFunction(fn, arg, { timeout, polling: 50 })
      .then(() => true)
      .catch(() => false);
  await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  ok(await until(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model && window.__universeDebug.planets), `${ship}: the map came up`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('w');
  await until(() => window.__universeDebug.state.clock > 0.5);
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  ok(await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000), `${ship}: E:1,0 loaded`);
  const { findBody } = bodyFinder({ page, until });
  const { found } = await findBody('rock');
  if (!ok(Boolean(found), `${ship}: a system with a rock world (${found})`)) return ctx.close();
  // the ship put off a world (a small one for the payload, so it breaks), its nose on it
  const aimAt = (o) =>
    page.evaluate(async ({ small, gap }) => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const list = d.expanse.bodies().filter((b) => b.kind === 'planet' && !b.gone && b.ready && b.family !== 'gas');
      list.sort((a, b) => (small ? a.row.radius - b.row.radius : Math.hypot(a.solid.at[0] - s.x, a.solid.at[1] - s.y, a.solid.at[2] - s.z) - Math.hypot(b.solid.at[0] - s.x, b.solid.at[1] - s.y, b.solid.at[2] - s.z)));
      const b = list[0];
      if (!b) return null;
      d.teleport(s.x, s.y, s.z, s.heading, 0);
      await new Promise((r) => setTimeout(r, 600));
      const n = d.planets.nose();
      const at = b.solid.at;
      const D = b.row.radius * gap + 60;
      d.teleport(at[0] - n[0] * D, at[1] - n[1] * D, at[2] - n[2] * D, d.state.ship.heading, 0);
      return { id: b.row.id, r: b.row.radius, name: b.row.name };
    }, o);
  const target = await aimAt({ small: ship === 'falcon', gap: ship === 'rv' ? 6 : 4 });
  ok(Boolean(target), `${ship}: put off ${target?.name} (${target?.id}, radius ${target?.r})`);
  await until((id) => window.__universeDebug.planets.target() === id, target.id, 60000);
  const aimed = await page.evaluate(() => window.__universeDebug.planets.target());
  ok(aimed === target.id, `${ship}: the nose is on it (${aimed})`);
  if (touch) {
    // the tile in the thumbs' grid: shown (the quiet thumbs show it once a world is under the nose: data-aim), on the
    // screen, over none of the other buttons
    await until((sel) => document.querySelector(sel)?.hasAttribute('data-aim'), TILE, 20000);
    await page.waitForTimeout(400);
    const fit = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const box = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const hits = [...document.querySelectorAll('.universe-thumbs button, .universe-thumbs .hud-power')]
        .filter((o) => o !== el && !el.contains(o) && !o.contains(el) && o.getClientRects().length && window.getComputedStyle(o).visibility !== 'hidden' && Number(window.getComputedStyle(o).opacity) > 0 && over(r, o.getBoundingClientRect()))
        .map((o) => o.dataset.slot ?? o.className);
      const shown = Number(window.getComputedStyle(el).opacity) > 0 && window.getComputedStyle(el).pointerEvents !== 'none';
      return { box, shown, inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight, hits };
    }, TILE);
    ok(fit && fit.shown && fit.inside && !fit.hits.length, `${ship}: the tile is in the thumbs, on the screen, clear of the rest (${JSON.stringify(fit)})`);
  }
  await shot('0-aimed');
  await press();
  ok(await until(() => Boolean(window.__universeDebug.planets.act()), null, 20000), `${ship}: B plays the power`);
  // (the tile is written on the next frame drawn, which in software can be a while after the press)
  const tileOn = await until((sel) => document.querySelector(sel)?.dataset.phase === 'active', TILE, 20000);
  const tile = await page.evaluate((sel) => document.querySelector(sel)?.dataset.phase ?? null, TILE);
  ok(tileOn, `${ship}: the tile says it's on (${tileOn ? 'active' : tile})`);
  const rec = (id) => page.evaluate((id) => {
    const r = window.__universeDebug.planets.cosmos.record(id);
    return r ? { mode: r.mode, heat: r.heat, craters: r.craters.length, why: r.why ?? null } : null;
  }, id);
  if (ship === 'falcon') {
    await page.waitForTimeout(1200);
    await shot('1-payload');
    ok(await until((id) => window.__universeDebug.planets.cosmos.record(id)?.mode !== 'orbit' || !window.__universeDebug.planets.act(), target.id, 120000), `${ship}: the payload reaches it`);
    await page.waitForTimeout(400);
    await shot('2-blast');
    await page.waitForTimeout(2500);
    await shot('3-after');
    const r = await rec(target.id);
    ok(r && (r.mode === 'gone' || r.craters > 0), `${ship}: broken, or cratered and knocked (${JSON.stringify(r)})`);
  } else if (ship === 'cruiser') {
    await page.waitForTimeout(2500);
    await shot('1-beam');
    const mid = await rec(target.id);
    ok(mid && mid.heat > 0, `${ship}: the world heats under the beam (${JSON.stringify(mid)})`);
    ok(await until((id) => window.__universeDebug.planets.cosmos.record(id)?.mode === 'gone' || !window.__universeDebug.planets.act(), target.id, 180000), `${ship}: the beam runs its course`);
    await page.waitForTimeout(300);
    await shot('2-boil');
    await page.waitForTimeout(2500);
    await shot('3-after');
    const r = await rec(target.id);
    ok(r?.mode === 'gone', `${ship}: it boiled away (${JSON.stringify(r)})`);
  } else if (ship === 'xwing') {
    await page.waitForTimeout(2000);
    await shot('1-hold');
    const held = await rec(target.id);
    ok(held?.mode === 'held', `${ship}: held in the Force (${JSON.stringify(held)})`);
    await press();
    ok(await until(() => !window.__universeDebug.planets.act(), null, 20000), `${ship}: B again throws it`);
    const r = await rec(target.id);
    ok(r && (r.mode === 'loose' || r.mode === 'gone'), `${ship}: thrown loose (${JSON.stringify(r)})`);
    await page.waitForTimeout(2500);
    await shot('2-thrown');
  } else {
    await page.waitForTimeout(2500);
    await shot('1-magnet');
    const held = await rec(target.id);
    ok(held?.mode === 'held', `${ship}: on the magnet (${JSON.stringify(held)})`);
    await press();
    ok(await until(() => !window.__universeDebug.planets.act(), null, 20000), `${ship}: B again lets it go`);
  }
  // the use spent: the tile counts it, and when none are left B is refused
  const left = await page.evaluate(() => window.__universeDebug.planets.arms());
  ok(left && left.next > Date.now(), `${ship}: the use is spent, the next on its clock (${left?.uses} left)`);
  await page.evaluate(() => {
    const a = window.__universeDebug.planets.arms();
    a.uses = 0;
  });
  await press();
  await page.waitForTimeout(500);
  const words = await page.evaluate((sel) => document.querySelector(`${sel} .hud-power-state`)?.textContent ?? null, TILE);
  ok(!(await page.evaluate(() => window.__universeDebug.planets.act())) && words === 'Recharging', `${ship}: none left, B is refused (${words})`);
  await shot('4-tile');
  // 3. once: a world sent at its star, which takes it
  if (first) {
    const sent = await page.evaluate(() => {
      const d = window.__universeDebug;
      const t = d.state.spaceT;
      const b = d.expanse.bodies().find((x) => x.kind === 'planet' && !x.gone && x.ready);
      if (!b) return null;
      const s = b.system;
      const rec = d.planets.cosmos.loosen(b.row, null, s, t);
      const v = [s.at[0] - rec.pos[0], s.at[1] - rec.pos[1], s.at[2] - rec.pos[2]];
      const l = Math.hypot(...v);
      rec.vel = v.map((x) => (x / l) * 80);
      // (the ship off to one side, looking at the star)
      const side = [s.at[0] + s.star.size * 6, s.at[1] + s.star.size * 2, s.at[2] + s.star.size * 6];
      d.teleport(side[0], side[1], side[2], d.state.ship.heading, 0);
      return { id: b.row.id, name: b.row.name };
    });
    ok(Boolean(sent), `a world sent at its star (${sent?.name})`);
    if (sent) {
      ok(await until((id) => window.__universeDebug.planets.cosmos.record(id)?.mode === 'gone', sent.id, 240000), `${sent.name}: taken (torn by the tides first, or swallowed)`);
      await page.waitForTimeout(500);
      await shot('5-star');
    }
  }
  await ctx.close();
}

for (let i = 0; i < SHIPS.length; i++) await run(SHIPS[i], i === 0);
console.log(errors.length ? `${errors.length} errors:\n${[...new Set(errors)].slice(0, 30).join('\n')}` : 'no errors');
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
