/* global window */
// A station the scan charts is known, for scripts/materials-check.mjs --only charted
// (market/store.js's see, explore/scan.js's stations, wanted.js's bestKnown, the Cargo
// tab's way there): a context of its own each size, flying the RV. Out to a generated
// sector, put beside one of its stations and Z pressed, the station is known as
// charted (one row, `seen`); back home with a good it pays more for aboard (found by
// the app's own bestKnown, served by Vite to the page), the Cargo card says
// “Nearest you know: <station> (charted), n sectors off”, its Fly there at least 44 px
// on touch; and on the laptop, Fly there pressed, the ship goes there and docks
// (window.__universe().docked), the charted row then the docked one, once. A picture
// each size. Each step is checked with `check`.
//
// checkCharted({ browser, base, check, until, shot }) (shot(page, name): a picture to the evidence)

const SIZES = [
  { name: 'laptop', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, fly: true },
  { name: 'tablet', viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

async function visit({ browser, base, size, check, until, shot }) {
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
  const page = await ctx.newPage();
  try {
    await page.goto(`${base}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__universeDebug?.state?.model && window.__universeDebug.market?.(), null, { timeout: 900000, polling: 250 });
    const home = await page.evaluate(() => {
      const s = window.__universeDebug.state.ship;
      return [s.x, s.y ?? 0, s.z, s.heading ?? 0];
    });
    // (out to a generated sector, as market-check.mjs goes, and beside its nearest station)
    await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
    const loaded = await until(page, () => window.__universeDebug.places.stations().length > 0, null, 300000);
    check(loaded, `${size.name}: a generated station loaded out past the Core`);
    if (!loaded) return;
    const st = await page.evaluate(() => {
      const s = window.__universeDebug.places.stations()[0];
      window.__universeDebug.teleport(s.at[0] + 600, s.at[1] + 200, s.at[2] + 600);
      return { id: s.id, name: s.name };
    });
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.waitForTimeout(800);
    await page.keyboard.press('z');
    const charted = await until(page, (id) => window.__universeDebug.market().known().some((k) => k.stationId === id && k.seen), st.id, 20000);
    check(charted, `${size.name}: Z charts ${st.name}: known as charted (${st.id})`);
    if (!charted) return;
    await page.keyboard.press('z').catch(() => {});
    await page.waitForTimeout(500);
    const rows = await page.evaluate((id) => window.__universeDebug.market().known().filter((k) => k.stationId === id).length, st.id);
    check(rows === 1, `${size.name}: scanned again, still one row for it (${rows})`);
    // (a good it pays more for, that no station nearer home you know does: the app's own bestKnown)
    const good = await page.evaluate(async (id) => {
      const { STATION_TYPES } = await import('/src/components/universe/market/stations.js');
      const { bestKnown } = await import('/src/components/universe/market/wanted.js');
      const { placeMarkets } = await import('/src/components/universe/market/trade.js');
      const m = window.__universeDebug.market();
      const known = [...m.known(), ...placeMarkets()];
      const k = known.find((s) => s.stationId === id);
      for (const g of STATION_TYPES[k.type]?.needs ?? []) if (bestKnown(g, known, { sector: [0, 0, 0], pocket: null })?.station?.stationId === id) return g;
      return null;
    }, st.id);
    check(Boolean(good), `${size.name}: a good ${st.name} pays more for than anywhere nearer you know (${good ?? 'none'})`);
    if (!good) return;
    // (home again, the good aboard, the Cargo tab open on its card)
    await page.evaluate(([w, g]) => {
      const d = window.__universeDebug;
      d.teleport(...w);
      d.market().hold('rv', d.state.core.hold).add(g, 1, { sector: [0, 0, 0], pocket: null });
      d.market().changed();
    }, [home, good]);
    await page.waitForTimeout(1500);
    const tab = page.locator('.fm-cargo');
    for (let i = 0; i < 3 && !(await tab.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('i');
      if (await tab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
      await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    }
    const way = page.locator(`.fm-good[data-good="${good}"] .fm-good-way`);
    const shown = await way.waitFor({ timeout: 15000 }).then(() => true, () => false);
    const said = shown ? (await way.locator('span').first().innerText()).trim() : '';
    check(shown && new RegExp(`^Nearest you know: ${st.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(charted\\), \\d+ sectors? off$`).test(said), `${size.name}: the card says it: “${said}”`);
    const go = way.locator('.fm-good-go');
    const box = await go.boundingBox().catch(() => null);
    check(Boolean(box) && (!size.hasTouch || (box.height >= 44 && box.width >= 44)), `${size.name}: its Fly there ${box ? `${Math.round(box.width)}×${Math.round(box.height)} px` : 'missing'}${size.hasTouch ? ', a finger’s size' : ''}`);
    await way.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(300);
    await shot(page, `charted-${size.name}`);
    if (!size.fly || !box) return;
    // (Fly there: the ship goes to the charted station, another sector, and docks; its row then the docked one, once)
    await go.click();
    const docked = await until(page, (id) => window.__universe?.().docked === id, st.id, 300000);
    check(docked, `${size.name}: Fly there took the ship to ${st.name} and docked (${await page.evaluate(() => window.__universe?.().docked ?? 'not docked')})`);
    const after = await page.evaluate((id) => window.__universeDebug.market().known().filter((k) => k.stationId === id), st.id);
    check(after.length === 1 && !after[0].seen, `${size.name}: docked, its charted row is the docked one (${after.length} row, seen ${after[0]?.seen ?? false})`);
  } finally {
    await ctx.close();
  }
}

export async function checkCharted({ browser, base, check, until, shot }) {
  for (const size of SIZES) await visit({ browser, base, size, check, until, shot });
}
