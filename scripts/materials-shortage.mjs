/* global window, document */
// A far fight's shortage on a dock's Market tab, for scripts/materials-check.mjs
// (market/shortage.js, trade.js's priceAt and shortAt, MarketTab.jsx's row):
// docked at the Core's exchange, the market is handed a system whose fight is
// on and short now (found by the app's own shortage.js, served by Vite to the
// page), through its own setSystems, as the scene hands it a generated
// station's. A shield cell aboard, its row then says “Short here · ×1.25 ·
// n min” on a line of its own, its Sell price up by the shortage's multiplier,
// the row no wider and its buttons no smaller than before; then the shortage
// taken off again and the row as it was. A picture each size. Each step is
// checked with `check`.
//
// checkShortage({ page, market, size, check, until, shot }) (market: the Market tab's locator;
//   shot(name): a picture to the evidence)

export async function checkShortage({ page, market, size, check, until, shot }) {
  const row = market.locator('.universe-market-rows li[data-good="cells"]');
  await page.evaluate(() => {
    const d = window.__universeDebug;
    d.market().hold('rv', d.state.core.hold).add('cells', 1, { sector: [0, 0, 0], pocket: null });
  });
  const shown = await row.waitFor({ timeout: 8000 }).then(() => true, () => false);
  check(shown, `${size.name}: a shield cell aboard has its row at the exchange`);
  if (!shown) return;
  const look = () =>
    row.evaluate((li) => {
      const btns = [...li.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width);
      const sell = btns.find((b) => /^Sell ·/.test(b.textContent));
      return {
        width: li.getBoundingClientRect().width,
        least: Math.min(...btns.map((b) => b.getBoundingClientRect().height)),
        sell: Number((sell?.textContent ?? '').replace(/[^0-9]/g, '')) || 0,
        short: li.querySelector('.universe-market-short')?.textContent ?? '',
        inRow: li.scrollWidth <= li.clientWidth + 1,
      };
    });
  const before = await look();
  // (a system whose fight is on and short now, by the app's own rules: the first of a pirate kind found)
  const found = await page.evaluate(async () => {
    const { shortOf } = await import('/src/components/universe/market/shortage.js');
    const now = Date.now();
    for (let i = 0; i < 2000; i++) {
      const sys = { id: `check-short-${i}`, hazard: 'pirates' };
      const s = shortOf(sys, now);
      if (s && s.until - now > 60000) {
        window.__shortSys = sys;
        window.__universeDebug.market().setSystems(() => sys);
        window.__universeDebug.market().changed();
        return { mul: s.mul, until: s.until };
      }
    }
    return null;
  });
  check(Boolean(found), `${size.name}: a system short now is found by the rules (${found ? `×${found.mul}` : 'none'})`);
  if (!found) return;
  await until(page, () => Boolean(document.querySelector('.universe-market-rows li[data-good="cells"] .universe-market-short')), null, 8000);
  const after = await look();
  check(/^Short here · ×1\.25 · \d+ min$/.test(after.short), `${size.name}: the row says it: “${after.short}”`);
  check(after.sell > before.sell && Math.abs(after.sell / before.sell - found.mul) < 0.06, `${size.name}: its Sell price up by the shortage: ${before.sell} to ${after.sell} ¢`);
  check(Math.abs(after.width - before.width) < 1 && after.inRow && after.least >= Math.min(44, before.least), `${size.name}: the row no wider (${Math.round(before.width)} to ${Math.round(after.width)} px) and its buttons no smaller (${Math.round(after.least)} px)`);
  await row.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(300);
  await shot(`short-${size.name}`);
  // (taken off again: the row as it was; then the cell put away, the hold as the steps after want it. The
  // scene's own way to its stations' systems goes with it on this page, which nothing after here needs)
  await page.evaluate(() => {
    const m = window.__universeDebug.market();
    m.setSystems(null);
    m.changed();
  });
  await until(page, () => !document.querySelector('.universe-market-rows li[data-good="cells"] .universe-market-short'), null, 8000);
  check((await look()).short === '', `${size.name}: with no shortage, no word of one`);
  await page.evaluate(() => {
    const d = window.__universeDebug;
    d.market().hold('rv', d.state.core.hold).remove('cells', 1);
    d.market().changed();
  });
}
