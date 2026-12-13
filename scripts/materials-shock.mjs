/* global window, document */
// An event's shock on the nearest station's prices, for scripts/materials-check.mjs
// (market/events.js's EVENT_SHOCKS and eventShock, the scene's shockHere and its
// note, trade.js's shortAt, MarketTab.jsx's row). In flight: put beside a
// generated station of a loaded sector, a meteor shower (or a storm front)
// forced by the scene's own debug, its ore and ice (or electronics) at that
// station are dearer by the event's multiplier, and once the event's own line
// has gone the note line says so, in words. Docked at the Core's exchange: the
// same event's shock through the app's own eventShock, its end a few seconds
// off, the iron's row says “Short here · ×1.3 · 1 min”, its Sell price up, the
// row no wider; then over, and the row as it was. A picture each. Each step is
// checked with `check`.
//
// checkShockFlight({ page, size, check, until, shot }); checkShockDocked({ page, market, size, check, until, shot })

export async function checkShockFlight({ page, size, check, until, shot }) {
  // (where the ship is, to be put back after: the steps after this one are worked out from there)
  const was = await page.evaluate(() => {
    const s = window.__universeDebug.state.ship;
    return s && [s.x, s.y ?? 0, s.z, s.heading ?? 0];
  });
  try {
    await shockFlight({ page, size, check, until, shot });
  } finally {
    if (was) await page.evaluate((w) => window.__universeDebug.teleport(...w), was);
    await page.waitForTimeout(500);
  }
}

async function shockFlight({ page, size, check, until, shot }) {
  // (a generated station of a loaded sector, by the app's own stationsOf; the ship put beside it)
  const st = await page.evaluate(async () => {
    const { stationsOf } = await import('/src/components/expanse/gen/stations.js');
    const d = window.__universeDebug;
    for (const sector of d.expanse.sectors().values()) {
      const s = stationsOf(sector)[0];
      if (s) {
        d.teleport(s.at[0] + 400, s.at[1], s.at[2] + 400);
        return { id: s.id, name: s.name };
      }
    }
    return null;
  });
  check(Boolean(st), `${size.name}: a generated station to fly beside (${st?.name ?? 'none'})`);
  if (!st) return;
  await page.waitForTimeout(500);
  const ev = await page.evaluate(async (id) => {
    const { EVENT_SHOCKS } = await import('/src/components/universe/market/events.js');
    const d = window.__universeDebug;
    for (const e of ['meteors', 'stormfront']) {
      d.happen(e);
      const good = EVENT_SHOCKS[e].goods[0];
      for (let i = 0; i < 20 && d.market().shockOf(id, good) === 1; i++) await new Promise((r) => setTimeout(r, 250));
      if (d.market().shockOf(id, good) > 1) return { e, good, mul: d.market().shockOf(id, good), want: EVENT_SHOCKS[e].mul };
    }
    return null;
  }, st.id);
  check(ev && ev.mul === ev.want, `${size.name}: a ${ev?.e ?? 'forced event'} beside ${st.name} shocks its ${ev?.good ?? 'goods'} ×${ev?.mul ?? 1}`);
  if (!ev) return;
  const words = { meteors: /short of ore and ice with the meteors about: paid ×1\.3 for \d+ min$/, stormfront: /short of electronics with the storm front through: paid ×1\.3 for \d+ min$/ }[ev.e];
  const said = await until(page, (re) => new RegExp(re).test(window.__universeDebug.state.note?.text ?? ''), words.source, 30000);
  const text = await page.evaluate(() => window.__universeDebug.state.note?.text ?? '');
  check(said && text.startsWith(st.name), `${size.name}: the note line says it: “${text}”`);
  await shot(`shock-note-${size.name}`);
}

export async function checkShockDocked({ page, market, size, check, until, shot }) {
  const row = market.locator('.universe-market-rows li[data-good="iron"]');
  const shown = await row.waitFor({ timeout: 8000 }).then(() => true, () => false);
  check(shown, `${size.name}: the iron's row at the exchange`);
  if (!shown) return;
  const look = () =>
    row.evaluate((li) => {
      const sell = [...li.querySelectorAll('button')].find((b) => /^Sell ·/.test(b.textContent));
      return { width: li.getBoundingClientRect().width, sell: Number((sell?.textContent ?? '').replace(/[^0-9]/g, '')) || 0, short: li.querySelector('.universe-market-short')?.textContent ?? '', inRow: li.scrollWidth <= li.clientWidth + 1 };
    });
  const before = await look();
  // (the meteors' shock on the exchange, its ten minutes nearly run: over in eight seconds)
  const ends = await page.evaluate(async () => {
    const { EVENT_SHOCKS, eventShock } = await import('/src/components/universe/market/events.js');
    const m = window.__universeDebug.market();
    const s = eventShock({ market: m, id: 'meteors', stationId: 'home', t: Date.now() - EVENT_SHOCKS.meteors.minutes * 60000 + 8000 });
    m.changed();
    return s?.until ?? 0;
  });
  await until(page, () => Boolean(document.querySelector('.universe-market-rows li[data-good="iron"] .universe-market-short')), null, 6000);
  const after = await look();
  check(/^Short here · ×1\.3 · 1 min$/.test(after.short), `${size.name}: the iron's row says the meteors' shock: “${after.short}”`);
  check(after.sell > before.sell && Math.abs(after.sell / before.sell - 1.3) < 0.06, `${size.name}: its Sell price up by the shock: ${before.sell} to ${after.sell} ¢`);
  check(Math.abs(after.width - before.width) < 1 && after.inRow, `${size.name}: the row no wider (${Math.round(before.width)} to ${Math.round(after.width)} px)`);
  await row.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(300);
  await shot(`shock-${size.name}`);
  // (over: the row as it was)
  // (by the page's own clock, which materials-check may have set)
  await until(page, (e) => Date.now() > e, ends, 20000);
  await page.evaluate(() => window.__universeDebug.market().changed());
  await until(page, () => !document.querySelector('.universe-market-rows li[data-good="iron"] .universe-market-short'), null, 8000);
  const gone = await look();
  check(gone.short === '' && Math.abs(gone.sell / before.sell - 1) < 0.03, `${size.name}: the shock over, the row as it was (${gone.sell} ¢)`);
}
