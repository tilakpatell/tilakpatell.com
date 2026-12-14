/* global window */
// The exchange's order and the Cargo tab's orders, for scripts/materials-check.mjs: in a context of their own, the page's
// clock installed at an hour the Core's exchange posts one (contracts.js's orderAt, `orderT`), so the rest of the check
// runs on the page's own time. Under Playwright's installed clock the page's time ran several times slower than real
// time in stretches (measured, 2026-12-14: 12.8 real s while it moved 3.3), and a step that worked out an end in page
// time and waited for it in real time missed (the shock step); here only these steps need the hour, and none waits
// out a page-time end. Each size: the hold set as the main flow sets it, docked at the exchange, its order on the Market
// tab, then the Cargo tab's order taken, the goods brought and delivered for its pay. Each step is checked with `check`.
//
// checkOrders({ browser, base, sizes, orderT, check, until, sumPattern, clear, shot })

async function visit({ browser, base, size, orderT, check, until, sumPattern, clear, shot }) {
  const ctx = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, isMobile: size.isMobile, hasTouch: size.hasTouch });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-quality', 'low');
    localStorage.setItem('tp-universe-ship', '"rv"');
    localStorage.setItem('tp-worlds', '"load"');
    localStorage.setItem('tp-software', '"on"');
    sessionStorage.setItem('tp-galaxy-intro', '1');
    window.__tpKeepFrames = true;
  });
  await ctx.clock.install({ time: orderT });
  const page = await ctx.newPage();
  try {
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
      add('contraband', 1, [12, 3, -2]);
      m.know({ stationId: 'home', label: 'The Core’s exchange', sector: [0, 0, 0], pocket: null, type: 'industry', area: { id: 'core', kind: 'core', danger: 0, richness: 0, d: 0 } });
      d.economy?.credit?.(2000, 'check');
    });
    // docked at the Core's exchange
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.evaluate(() => window.__universeDebug.travel('home'));
    const market = page.locator('.universe-market');
    await until(page, () => window.__universeDebug.state.at === 'home', null, 300000);
    const show = page.getByRole('button', { name: /Show the panel/ });
    if (size.isMobile && (await show.waitFor({ timeout: 60000 }).then(() => true, () => false))) await show.click();
    const docked = await market.waitFor({ state: 'attached', timeout: 180000 }).then(() => true, () => false);
    check(docked, `${size.name}, the order's hour: docked at the Core’s exchange`);
    if (!docked) return;
    await until(page, () => !window.__universeDebug.scene.getObjectByName('arrival-pulse')?.visible, null, 60000);
    // the exchange's order, on its Market tab
    const order = market.locator('.universe-market-jobs li[data-order]');
    const said = (await order.innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(/Wanted here: \d+ (drive coils|control boards)/.test(said) && /no deposit/.test(said), `${size.name}: the exchange's order: ${said}`);
    if (said) {
      await order.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await shot(page, `order-${size.name}`);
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
    await shot(page, `orders-${size.name}`);
    await ord.locator('.fm-order-take').click();
    await page.waitForTimeout(300);
    const job = await page.evaluate((id) => window.__universeDebug.market().jobs().find((j) => j.id === id) ?? null, ordId);
    const listed = await page.locator(`.fm-orders li[data-order="${ordId}"]`).count();
    const asJob = await page.locator('.fm-jobs .fm-job').count();
    check(job && job.kind === 'order' && listed === 0 && asJob > 0, `${size.name}: taken from the panel: a delivery now (${job ? `${job.n} ${job.good}, ${job.pay} ¢` : 'none'}), off the panel`);
    await page.locator('.fm-jobs').scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, `orders-${size.name}-taken`);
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
    await shot(page, `orders-${size.name}-delivered`);
  } finally {
    await ctx.close();
  }
}

export async function checkOrders({ browser, base, sizes, orderT, check, until, sumPattern, clear, shot }) {
  for (const size of sizes) await visit({ browser, base, size, orderT, check, until, sumPattern, clear, shot });
}
