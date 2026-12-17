/* global window, document */
// What reaches a station from elsewhere (scripts/stations-ux-shots.mjs: the surface menus): parked by a station of
// the universe's own (dock-walk.mjs's parkAtStation), the flight menu's Market; the same far from any station; the
// nav map (M, the guide's key) with the stations on it, a station picked on the chart and the course to it; the
// guide's page of a home station's keys and of a generated station's on foot, for the hands in use (the ? key, the
// guide's own); and a saved visit reopened while inside a station (the page reloaded on foot: where it opens).
import { parkAtStation } from '../../dock-walk.mjs';
import { FAMILY_SECTOR } from '../plan.mjs';

const M = 'menus';
const tabNamed = (page, re) =>
  page.evaluate((src) => {
    const t = [...document.querySelectorAll('[role=tab], button')].find((b) => new RegExp(src, 'i').test(b.innerText) && b.getBoundingClientRect().width > 0);
    if (!t) return null;
    t.click();
    return t.innerText.trim().slice(0, 40);
  }, re.source);
const open = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getBoundingClientRect().width > 0), sel);

export async function run(ctx) {
  const { page, hands } = await ctx.openUniverse();
  const until = (fn, arg, ms) => ctx.until(fn, arg, ms);
  const st = await parkAtStation(page, FAMILY_SECTOR.own, (fn, arg, ms) => until(fn, arg, ms));
  await ctx.settle(1500);

  // the flight menu's Market, parked by the station, then far from any
  for (const [state, away] of [['flight-menu-market', false], ['flight-menu-market-away', true]]) {
    if (away) {
      await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x + 40000, y, z + 40000, 0, 0), st.at);
      await ctx.settle(3000);
    }
    await hands.press('menu');
    await ctx.settle(1500);
    const tab = await tabNamed(page, /^market/);
    if (tab) {
      await ctx.settle(1200);
      await ctx.shot(M, state, { tab, station: away ? null : st.name });
      await ctx.sheet(M, state, '.hud-pause, .universe-pause, [role=dialog]');
    } else ctx.absent(M, state, `${hands.name('menu')} opened ${(await open(page, '.hud-pause, .universe-pause, [role=dialog]')) ? 'a menu with no Market tab' : 'no menu'}`);
    await hands.press('menu');
    await ctx.settle(1000);
  }

  // the nav map (M), the stations on it, one picked and the course to it
  await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x + 600, y, z + 600, 0, 0), st.at);
  await ctx.settle(2000);
  await page.keyboard.press('m');
  await ctx.settle(2500);
  const chart = '.universe-chart, .nav-map, [class*="chart"]';
  if (await open(page, chart)) {
    await ctx.shot(M, 'nav-map-stations');
    // a station picked: the first entry on the chart's list or a label naming one
    const picked = await page.evaluate((name) => {
      const el = [...document.querySelectorAll('[class*="chart"] button, [class*="chart"] li, [class*="chart"] [role=option]')].find((e) => e.innerText.includes(name) && e.getBoundingClientRect().width > 0);
      if (!el) return null;
      el.click();
      return el.innerText.trim().slice(0, 60);
    }, st.name);
    if (picked) {
      await ctx.settle(1500);
      await ctx.shot(M, 'chart-station', { picked });
      const go = await page.evaluate(() => {
        const b = [...document.querySelectorAll('[class*="chart"] button')].find((e) => /^(go|fly|set course|cruise|jump)/i.test(e.innerText.trim()) && e.getBoundingClientRect().width > 0 && !e.disabled);
        if (!b) return null;
        b.click();
        return b.innerText.trim().slice(0, 40);
      });
      if (go) {
        await ctx.settle(2500);
        await ctx.shot(M, 'chart-route', { pressed: go });
      } else ctx.absent(M, 'chart-route', `the chart with ${st.name} picked offered no button to go`);
    } else {
      ctx.absent(M, 'chart-station', `${st.name} (parked 600 off it) is not a thing the chart lists to pick`);
      ctx.absent(M, 'chart-route', 'nothing picked');
    }
    await page.keyboard.press('Escape');
    await ctx.settle(1200);
  } else {
    for (const s of ['nav-map-stations', 'chart-station', 'chart-route']) ctx.absent(M, s, 'M opened no nav map');
  }

  // the guide's pages for a station's keys: docked on foot in the station, then (the hands') ? key
  await page.evaluate(([x, y, z]) => window.__universeDebug.teleport(x, y, z, 0, 0), st.at);
  await parkAtStation(page, FAMILY_SECTOR.own, (fn, arg, ms) => until(fn, arg, ms));
  await hands.press('board');
  if (await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000)) {
    await ctx.settle(1500);
    await page.keyboard.press('Shift+Slash');
    await ctx.settle(1500);
    if (await open(page, '[role=dialog]')) {
      await ctx.shot(M, 'guide-docked');
      const home = await tabNamed(page, /in a home station/);
      if (home) {
        await ctx.settle(800);
        await ctx.shot(M, 'guide-home-station', { tab: home });
      } else ctx.absent(M, 'guide-home-station', 'the guide opened in a generated station shows no page or group named “In a home station” to press; it is a group of the universe’s page, read by scrolling it');
      await page.keyboard.press('Escape');
      await ctx.settle(1000);
    } else for (const s of ['guide-docked', 'guide-home-station']) ctx.absent(M, s, 'the ? key opened no guide on foot');
    // a saved visit, the page reloaded on foot
    await page.reload({ waitUntil: 'domcontentloaded' });
    await until(() => typeof window.__universe === 'function' && window.__universeDebug?.state?.model, null, 300000);
    await ctx.use(page);
    await ctx.settle(5000);
    const where = await page.evaluate(() => ({ phase: window.__universeDebug?.dock?.now().phase ?? null, hash: window.location.hash }));
    await ctx.shot(M, 'saved-visit', where);
    if (where.phase !== 'inside') ctx.note(`a reload while on foot in ${st.name} opened at ${where.hash} with the dock ${where.phase ?? 'not running'}: the visit inside is not kept`);
  } else {
    for (const s of ['guide-docked', 'guide-home-station', 'saved-visit']) ctx.absent(M, s, 'never docked to be on foot');
  }
}
