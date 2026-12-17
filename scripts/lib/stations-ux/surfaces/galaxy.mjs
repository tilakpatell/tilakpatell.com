/* global document */
// The Star Wars galaxy's ports (scripts/stations-ux-shots.mjs: the surface galaxy-port): straight into a system as
// scripts/lib/flight-open.mjs opens the galaxy, the ship taken to one of the system's places by the panel's own
// button (“Fly to …”), and the panel's Market tab there (src/components/galaxy/GalaxyPanel.jsx, through
// universe/shared/market.js): the panel, its market, a good bought and one sold, by the hands in use.
import { openGalaxy } from '../../flight-open.mjs';

const G = 'galaxy-port';
const MARKET = '.galaxy-panel .universe-market-rows li, .universe-market-rows li';

export async function run(ctx) {
  const opened = await openGalaxy(ctx.url, { viewport: { width: ctx.view.width, height: ctx.view.height }, touch: ctx.view.touch });
  ctx.adopt(opened.browser);
  const { page, hands } = await ctx.use(opened.page, opened.errors);
  await ctx.settle(2000);
  const j = ctx.journey('galaxy: arrived to one good bought');
  // the panel's own way to a port: its first “Fly to …”
  const go = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.galaxy-here button')].find((x) => /^Fly to/.test(x.innerText.trim()) && !x.disabled);
    if (!b) return null;
    b.click();
    return b.innerText.trim();
  });
  if (!go) {
    for (const s of ['port-panel', 'port-market', 'port-bought', 'port-sold']) ctx.absent(G, s, 'the system’s panel offers no place to fly to (no “In this system” list)');
    return;
  }
  j.input(go);
  if (!(await ctx.until((sel) => Boolean(document.querySelector(sel)), MARKET, 300000))) {
    await ctx.shot(G, 'port-panel', { pressed: go });
    for (const s of ['port-market', 'port-bought', 'port-sold']) ctx.absent(G, s, `after ${go} no Market came on the panel in five minutes`);
    return;
  }
  await ctx.settle(1500);
  await ctx.shot(G, 'port-panel', { pressed: go });
  await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), MARKET);
  await ctx.settle(800);
  await ctx.shot(G, 'port-market');
  await ctx.sheet(G, 'port-market', '.universe-market, .galaxy-panel');
  j.read('the port’s market');
  const bought = await page.evaluate((sel) => {
    const b = [...document.querySelectorAll(`${sel} [data-price]`)].find((x) => !x.disabled);
    if (!b) return null;
    b.click();
    return b.closest('li')?.dataset.good ?? 'a good';
  }, MARKET);
  j.input(hands.name('pick'));
  await ctx.settle(1200);
  if (bought) {
    await ctx.shot(G, 'port-bought', { good: bought });
    j.state('bought');
  } else ctx.absent(G, 'port-bought', 'no Buy could be pressed at the port');
  await ctx.done(j);
  const sold = await page.evaluate(([sel, good]) => {
    const li = [...document.querySelectorAll(sel)].find((x) => x.dataset.good === good);
    const b = li && [...li.querySelectorAll('button:not([disabled])')].find((x) => !x.hasAttribute('data-price') && !x.hasAttribute('data-haggle'));
    if (!b) return null;
    b.click();
    return b.innerText.trim();
  }, [MARKET, bought]);
  await ctx.settle(1200);
  if (sold) await ctx.shot(G, 'port-sold', { pressed: sold });
  else ctx.absent(G, 'port-sold', bought ? 'the row bought from offered nothing to sell it back' : 'nothing bought to sell');
}
