/* global window, document */
// Sheet 3 of the game UI audit: the way in and the ways between places. The launch at / with no tp-intro
// (src/components/launch/: the welcome, the quick tour, the crawl, the cockpit and its pick, the arrival), StartChoice,
// the universe map’s loading page (UniverseLoading.jsx, LoadingChart.jsx) at three points of its progress, a world’s
// LoadingVeil and the world gate (src/components/worlds/), the view switch’s veil both ways (src/components/ViewWay.jsx),
// and the phones for the record (they must show the Classic site and the bigger-screen sheet). Driven by
// scripts/game-ui-shots.mjs; each state waited for on the page’s word.
//
//   run(ctx): the surface’s states, in the plan’s order (scripts/lib/game-ui/plan.mjs, `ways-in`)
import { READY } from './esc-menu.mjs';

const LAUNCH = () => ({ welcome: Boolean(document.querySelector('.welcome-main:not(.launch-tour-main)')), tour: Boolean(document.querySelector('.launch-tour-main')), count: document.querySelector('.launch-tour-count')?.textContent.trim() ?? null, buttons: [...document.querySelectorAll('.welcome-buttons button')].map((b) => b.textContent.trim()), loading: Boolean(document.querySelector('.universe-loading')) });
const LOADING = () => ({ pct: (document.querySelector('.universe-loading')?.innerText.match(/(\d+)%/) ?? [])[1] ?? null, step: document.querySelector('.universe-loading')?.innerText.replace(/\s+/g, ' ').slice(0, 120) ?? null });
const VEIL = () => ({ view: document.querySelector('.view-veil')?.dataset.view ?? null, note: document.querySelector('.view-veil-note')?.textContent.trim() ?? null, step: document.querySelector('.view-veil-step')?.textContent.trim() ?? null });

export async function run(ctx) {
  if (ctx.size.endsWith('t') || ctx.hands !== 'keys') return phonesOnly(ctx);
  // (each part on its own: one that sticks, a picture the busy page does not take in three minutes, is written absent
  // and the rest go on)
  for (const [name, part] of [['launch', launch], ['loading', loading], ['start-choice', startChoice], ['gate', gate], ['view-way', viewWay]]) {
    try {
      await part(ctx);
    } catch (e) {
      ctx.absent(`${name}-…`, `this part stopped: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}`);
      await ctx.closeAll();
    }
  }
  ctx.absent('jump-cover', 'a crew’s jump (src/components/jumps/) is shot by the ships, animations and effects lane’s checks; reached here only from the launch’s cockpit, which software GL draws as the launch’s still (next run, with its dev hook window.__tpCockpit.seek)');
  ctx.absent('portal-cover', 'as the jump’s cover: next run');
  ctx.absent('cutscene', 'a world’s entry film (scripts/cutscene-check.mjs’s way in) is not yet driven by this runner: next run');
  await phones(ctx);
}

// the launch at / with no tp-intro: the welcome; its main way (the quick tour), card by card; then on
async function launch(ctx) {
  const page = await ctx.open('/', { store: { 'tp-intro': null, 'tp-start': null, 'tp-tour': null }, wait: () => Boolean(document.querySelector('.welcome-main, .universe-loading, .site-nav')) });
  // (the Classic page is drawn under the launch’s cover first; the welcome comes after it)
  await ctx.until(() => Boolean(document.querySelector('.welcome-main')), null, 60000);
  await ctx.settle(1500);
  if (!(await page.evaluate(() => Boolean(document.querySelector('.welcome-main'))))) {
    ['launch-welcome', 'launch-tour', 'launch-crawl', 'launch-cockpit', 'launch-arrival'].forEach((st) => ctx.absent(st, 'the launch did not show its welcome at / with no tp-intro within 60 s (the page went straight on)'));
    return ctx.closeAll();
  }
  await ctx.shot('launch-welcome', LAUNCH);
  // its main button, the quick tour where that is the way offered
  const main = await page.evaluate(() => document.querySelector('.welcome-buttons .btn-primary')?.textContent.trim() ?? null);
  await page.click('.welcome-buttons .btn-primary');
  if (await ctx.until(() => Boolean(document.querySelector('.launch-tour-main')), null, 8000)) {
    for (let i = 0; i < 6; i++) {
      const count = await page.evaluate(() => document.querySelector('.launch-tour-count')?.textContent.trim() ?? String(Math.random()));
      await ctx.settle(700);
      await ctx.shot(`launch-tour-${i + 1}`, LAUNCH);
      await page.click('.launch-tour-buttons .btn-primary').catch(() => null);
      if (!(await ctx.until((c) => !document.querySelector('.launch-tour-main') || document.querySelector('.launch-tour-count')?.textContent.trim() !== c, count, 6000))) break;
      if (!(await page.evaluate(() => Boolean(document.querySelector('.launch-tour-main'))))) break;
    }
  } else ctx.absent('launch-tour-1', `the welcome’s main button (“${main}”) did not open the quick tour within 8 s`);
  // the crawl, the cockpit, the arrival: what comes after the tour, each told by its own element
  const after = [
    ['launch-crawl', () => Boolean(document.querySelector('[class*="crawl"]'))],
    ['launch-cockpit', () => Boolean(document.querySelector('[class*="cockpit"]'))],
    ['launch-arrival', () => Boolean(document.querySelector('[class*="arrive"], .universe-loading'))],
  ];
  for (const [state, is] of after) {
    if (await ctx.until(is, null, 20000)) {
      await ctx.settle(1500);
      await ctx.shot(state, LAUNCH);
      // on: the way past each, Escape or its first button (a skip)
      await page.keyboard.press('Escape');
      await ctx.settle(1000);
    } else ctx.absent(state, 'not shown within 20 s of the step before it (the launch may skip it in software GL)');
  }
  await ctx.closeAll();
}

// the universe map’s loading page at three points of its progress, then giving way to the map (a strip)
async function loading(ctx) {
  const page = await ctx.open('#/universe', { wait: () => Boolean(document.querySelector('.universe-loading')) || (typeof window.__universe === 'function' && window.__universe().ship) });
  const points = [[1, 33], [34, 66], [67, 99]];
  for (const [i, [lo, hi]] of points.entries()) {
    const state = `loading-${['early', 'middle', 'late'][i]}`;
    const at = await ctx.until(([a, b]) => { const m = (document.querySelector('.universe-loading')?.innerText.match(/(\d+)%/) ?? [])[1]; return m != null && Number(m) >= a && Number(m) <= b; }, [lo, hi], 180000);
    if (at) await ctx.shot(state, LOADING, {}, () => Boolean(document.querySelector('.universe-loading')));
    else ctx.absent(state, `the loading page never said a progress between ${lo}% and ${hi}% (it said ${JSON.stringify(await page.evaluate(LOADING))})`);
  }
  // the loading page giving way to the map, a strip from the frame the map says it is drawn
  if (ctx.want('motion-loading')) {
    const gone = await ctx.until(() => !document.querySelector('.universe-loading') || window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, 300000);
    if (gone) await ctx.strip('motion-loading', async () => {}, { said: LOADING });
    else ctx.absent('motion-loading', 'the map did not draw within 5 minutes');
  }
  await ctx.closeAll();
}

// StartChoice: what the site asks on a first visit with no tp-start (the universe or the Classic site)
async function startChoice(ctx) {
  const page = await ctx.open('/', { store: { 'tp-start': null }, wait: () => Boolean(document.querySelector('.start-choice, .site-nav, .universe-loading')) });
  if (await ctx.until(() => Boolean(document.querySelector('.start-choice')), null, 10000)) {
    await ctx.settle(800);
    await ctx.shot('start-choice', () => ({ title: document.querySelector('.start-title')?.textContent.trim() ?? null }));
  } else ctx.absent('start-choice', `no .start-choice at / with tp-intro set and no tp-start (the page showed ${await page.evaluate(() => (document.querySelector('.site-nav') ? 'the Classic site' : document.querySelector('.universe-loading') ? 'the map’s loading page' : 'something else'))})`);
  await ctx.closeAll();
}

// a world’s way in with tp-worlds unset: the world gate’s card, its pill, the veil with the gate’s ask in it
async function gate(ctx) {
  const page = await ctx.open('#/hogwarts', { store: { 'tp-worlds': null }, wait: () => Boolean(document.querySelector('.world-gate-pill, [class*="world-gate"], .loading-veil-title, .world-unfit')) });
  await ctx.settle(1200);
  const what = await page.evaluate(() => ({ card: Boolean(document.querySelector('[class*="world-gate"]:not(.world-gate-pill)')), pill: Boolean(document.querySelector('.world-gate-pill')), veil: Boolean(document.querySelector('.loading-veil-title')), unfit: Boolean(document.querySelector('.world-unfit')) }));
  if (what.card) await ctx.shot('gate-card', () => ({ text: document.querySelector('[class*="world-gate"]')?.innerText.replace(/\s+/g, ' ').slice(0, 160) }));
  else ctx.absent('gate-card', `no world gate card on Hogwarts with tp-worlds unset (${JSON.stringify(what)})`);
  if (what.pill) await ctx.shot('gate-pill', () => ({ pill: document.querySelector('.world-gate-pill')?.textContent.trim() }));
  else ctx.absent('gate-pill', `no world gate pill (${JSON.stringify(what)})`);
  if (what.unfit) await ctx.shot('gate-unfit', () => ({ text: document.querySelector('.world-unfit-card')?.innerText.replace(/\s+/g, ' ').slice(0, 160) }));
  else ctx.absent('gate-unfit', 'the unfit card is for a device that cannot draw the world; software GL with tp-gl-anyway set is let through, so it is not shown here');
  if (await page.evaluate(() => Boolean(document.querySelector('.world-gate-pill')))) await page.click('.world-gate-pill').catch(() => null);
  if (await ctx.until(() => Boolean(document.querySelector('.loading-veil-title')), null, 20000)) {
    await ctx.settle(800);
    await ctx.shot('world-veil', () => ({ title: document.querySelector('.loading-veil-title')?.textContent.trim(), kicker: document.querySelector('.loading-veil-kicker')?.textContent.trim() ?? null }), {}, () => Boolean(document.querySelector('.loading-veil-title')));
  } else ctx.absent('world-veil', 'no loading veil came within 20 s of the gate’s pill');
  await ctx.closeAll();
}

// the view switch’s veil, from the map to the Classic site and back
async function viewWay(ctx) {
  const page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(1500);
  for (const [to, sel] of [['classic', '.view-switch [data-view="classic"], .view-switch button:last-child'], ['universe', '.site-nav .view-switch button:first-child, .view-switch [data-view="universe"]']]) {
    const state = `view-way-${to}`;
    const cause = () => page.evaluate((s) => document.querySelector(s.split(', ')[0])?.click() ?? document.querySelector(s.split(', ')[1])?.click(), sel);
    if (ctx.want('motion-view-way') && to === 'classic') await ctx.strip('motion-view-way', cause, { said: VEIL, lasts: 1500 });
    else await cause();
    if (await ctx.until(() => Boolean(document.querySelector('.view-veil')), null, 30000)) await ctx.shot(state, VEIL, {}, () => Boolean(document.querySelector('.view-veil')));
    else ctx.absent(state, `the view switch to ${to} showed no veil within 30 s (the switch’s buttons: ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.view-switch button, .view-switch a')].map((b) => b.textContent.trim())))})`);
    await ctx.until((t) => (t === 'classic' ? Boolean(document.querySelector('.site-nav')) : typeof window.__universe === 'function'), to, 120000);
    await ctx.settle(2000);
  }
  await ctx.closeAll();
}

// phones, for the record: both ways up, the map’s address and a world’s, each must show the Classic site and the
// bigger-screen sheet (scripts/phone-entry-check.mjs is the gate; nothing here changes it)
async function phones(ctx) {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    for (const route of ['#/universe', '#/hogwarts']) {
      const state = `phone-${w}x${h}-${route.slice(2)}`;
      const page = await ctx.open(route, { viewport: { width: w, height: h, touch: true }, wait: () => Boolean(document.querySelector('.site-nav, [role="dialog"], main')) });
      await ctx.settle(2500);
      await ctx.shot(state, () => ({ classic: Boolean(document.querySelector('.site-nav')), universe: typeof window.__universe === 'function', dialog: document.querySelector('[role="dialog"]')?.innerText.replace(/\s+/g, ' ').slice(0, 120) ?? null }));
      void page;
      await ctx.closeAll();
    }
  }
}

// on a tablet or by a pad, only what changes with the hand: nothing on this sheet but the launch’s welcome
async function phonesOnly(ctx) {
  const page = await ctx.open('/', { store: { 'tp-intro': null, 'tp-start': null, 'tp-tour': null }, wait: () => Boolean(document.querySelector('.welcome-main, .site-nav')) });
  await ctx.settle(1500);
  if (await page.evaluate(() => Boolean(document.querySelector('.welcome-main')?.getClientRects().length))) await ctx.shot('launch-welcome', LAUNCH);
  else ctx.absent('launch-welcome', 'no welcome at / with no tp-intro');
  await ctx.closeAll();
}
