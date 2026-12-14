/* global window, document */
// An event's shock on the nearest station's prices, for scripts/materials-check.mjs
// (market/events.js's EVENT_SHOCKS and eventShock, the scene's shockHere and its
// note, trade.js's dearAt, MarketTab.jsx's row). In flight: put beside a
// generated station of a loaded sector, a meteor shower (or a storm front)
// forced by the scene's own debug, its ore and ice (or electronics) at that
// station are dearer to buy by the event's multiplier and paid for as before, and once the event's own line
// has gone the note line says so, in words. Docked at the Core's exchange: the
// shock of an event through the app's own eventShock on a good the exchange
// sells, its end a few seconds off: the row says “Dearer here · ×1.3 · 1 min”,
// its Buy up by the shock and its Sell the same (an event's shock near is what
// a station charges, never what it pays), the row no wider; then over, and the
// row as it was. A picture each. Each step is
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
  // (once the arrival's own line is down: the shock's note waits for whatever line is up)
  // (the arrival's line said and its time over, and no other line up: the scene's wall clock is performance.now's)
  await until(page, () => {
    const d = window.__universeDebug;
    const w = performance.now() / 1000;
    return Boolean(d.first?.line?.()) && w > d.first.line().until && !(d.state.note?.until > w);
  }, null, 60000);
  await page.waitForTimeout(500);
  const ev = await page.evaluate(async (id) => {
    const { EVENT_SHOCKS } = await import('/src/components/universe/market/events.js');
    const d = window.__universeDebug;
    for (const e of ['meteors', 'stormfront']) {
      d.happen(e);
      const good = EVENT_SHOCKS[e].goods[0];
      for (let i = 0; i < 20 && d.market().dearOf(id, good) === 1; i++) await new Promise((r) => setTimeout(r, 250));
      if (d.market().dearOf(id, good) > 1) return { e, good, mul: d.market().dearOf(id, good), want: EVENT_SHOCKS[e].mul, paid: d.market().shockOf(id, good) };
    }
    return null;
  }, st.id);
  check(ev && ev.mul === ev.want && ev.paid === 1, `${size.name}: a ${ev?.e ?? 'forced event'} beside ${st.name} makes its ${ev?.good ?? 'goods'} dearer ×${ev?.mul ?? 1}, paid for as before`);
  if (!ev) return;
  const words = { meteors: /short of ore and ice with the meteors about: they cost ×1\.3 there for \d+ min$/, stormfront: /short of electronics with the storm front through: they cost ×1\.3 there for \d+ min$/ }[ev.e];
  const said = await until(page, (re) => new RegExp(re).test(window.__universeDebug.state.note?.text ?? ''), words.source, 30000);
  const text = await page.evaluate(() => window.__universeDebug.state.note?.text ?? '');
  check(said && text.startsWith(st.name), `${size.name}: the note line says it: “${text}”`);
  // (and it lies clear of the hold's gauge, bottom left: on one line at 1024 px it ran under it)
  const clear = await page.evaluate(() => {
    const a = document.querySelector('.universe-prompt[data-note]')?.getBoundingClientRect();
    const b = document.querySelector('.universe-cargo:not([hidden])')?.getBoundingClientRect();
    if (!a || !b) return { ok: Boolean(a), why: a ? 'no gauge shown' : 'no note' };
    const over = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return { ok: !over && a.right <= window.innerWidth, why: `note ${Math.round(a.left)}–${Math.round(a.right)} px, gauge to ${Math.round(b.right)} px` };
  });
  check(clear.ok, `${size.name}: the note clear of the hold's gauge (${clear.why})`);
  await shot(`shock-note-${size.name}`);
}

export async function checkShockDocked({ page, market, size, check, until, shot }) {
  // (a good of one of the four events with a Buy at the exchange, and that event: one no live event has shocked, as
  // the store extends a shock still on rather than starting a fresh one, so the step's own would end at the live one's)
  const pick = await page.evaluate(async () => {
    const { EVENT_SHOCKS } = await import('/src/components/universe/market/events.js');
    for (const [id, e] of Object.entries(EVENT_SHOCKS))
      for (const g of e.goods) {
        const li = document.querySelector(`.universe-market-rows li[data-good="${g}"]`);
        if (li && window.__universeDebug.market().dearOf('home', g) === 1 && [...li.querySelectorAll('button')].some((b) => /^Buy ·/.test(b.textContent))) return { id, good: g, mul: e.mul, minutes: e.minutes };
      }
    return null;
  });
  check(Boolean(pick), `${size.name}: a row at the exchange an event makes dearer (${pick ? `${pick.good}, by ${pick.id}` : 'none'})`);
  if (!pick) return;
  const row = market.locator(`.universe-market-rows li[data-good="${pick.good}"]`);
  const look = () =>
    row.evaluate((li) => {
      const price = (re) => Number(([...li.querySelectorAll('button')].find((b) => re.test(b.textContent))?.textContent ?? '').replace(/[^0-9]/g, '')) || 0;
      return { width: li.getBoundingClientRect().width, sell: price(/^Sell ·/), buy: price(/^Buy ·/), dear: li.querySelector('[data-dear]')?.textContent ?? '', short: li.querySelector('[data-short]')?.textContent ?? '', inRow: li.scrollWidth <= li.clientWidth + 1 };
    });
  const before = await look();
  // (the event's shock on the exchange, its minutes nearly run: over in eight seconds, by the page's clock)
  const ends = await page.evaluate(async (p) => {
    const { eventShock } = await import('/src/components/universe/market/events.js');
    const m = window.__universeDebug.market();
    const s = eventShock({ market: m, id: p.id, stationId: 'home', t: Date.now() - p.minutes * 60000 + 8000 });
    m.changed();
    return m.dearAt('home', p.good)?.until ?? s?.until ?? 0; // (the end the store holds for the good, as the row reads it)
  }, pick);
  const sel = `.universe-market-rows li[data-good="${pick.good}"] [data-dear]`;
  await until(page, (q) => Boolean(document.querySelector(q)), sel, 6000);
  const after = await look();
  check(new RegExp(`^Dearer here · ×${String(pick.mul).replace('.', '\\.')} · 1 min$`).test(after.dear) && !after.short, `${size.name}: the ${pick.good}'s row says it: “${after.dear}”`);
  check(after.buy > before.buy && Math.abs(after.buy / before.buy - pick.mul) < 0.08, `${size.name}: its Buy up by the shock: ${before.buy} to ${after.buy} ¢`);
  check(Math.abs(after.sell / before.sell - 1) < 0.03, `${size.name}: its Sell the unshocked one: ${before.sell} to ${after.sell} ¢ (it pays no more)`);
  check(Math.abs(after.width - before.width) < 1 && after.inRow, `${size.name}: the row no wider (${Math.round(before.width)} to ${Math.round(after.width)} px)`);
  await row.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(300);
  await shot(`shock-${size.name}`);
  // (over: the row as it was)
  await until(page, (e) => Date.now() > e, ends, 20000);
  await page.evaluate(() => window.__universeDebug.market().changed());
  await until(page, (q) => !document.querySelector(q), sel, 8000);
  const gone = await look();
  check(gone.dear === '' && Math.abs(gone.buy / before.buy - 1) < 0.03, `${size.name}: the shock over, the row as it was (Buy ${gone.buy} ¢)`);
}
