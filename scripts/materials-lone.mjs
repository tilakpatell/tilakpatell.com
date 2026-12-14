/* global window, document */
// The rich lone rocks a scan graded, kept in the record, for scripts/materials-check.mjs --only lone
// (explore/scan.js's sweep marking them, explore/record.js's markRock and LONE_KEEP, cargo/richFields.js
// reading them back): a context of its own each size (a desktop's and a tablet's), flying the RV. Two
// sectors out, put by one of the lattice's lone rocks and Z pressed till the record has a rich one; then the
// page loaded again, the record read back from the save (the same rocks), the ship put back there, and the
// nav map opened: its marks name the rich lone rocks “· rich”, as the app's own richFields says from the
// record (served by Vite to the page). A picture each size. Each step is checked with `check`.
//
// checkLone({ browser, base, check, until, shot }) (shot(page, name): a picture to the evidence)

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: 'tablet', viewport: { width: 744, height: 1133 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
const SECTOR = [2, 0, 0];

const ready = (page) => page.waitForFunction(() => window.__universeDebug?.state?.model && window.__universeDebug.market?.() && window.__universeDebug.record?.(), null, { timeout: 900000, polling: 250 });
// (the sector's lattice loaded: its lone rocks, where they are)
const lattice = (page) =>
  page.evaluate(async (cube) => {
    const { THING_KINDS } = await import('/src/components/expanse/shared/gen.js');
    const s = [...window.__universeDebug.expanse.sectors().values()].find((x) => x.id === `E:${cube[0]},${cube[2]}`);
    if (!s?.things?.count || !s.origin) return [];
    const out = [];
    for (let i = 0; i < s.things.count; i++) if (THING_KINDS[s.things.kind[i]]?.kind === 'rock') out.push([s.origin[0] + s.things.at[i * 3], s.origin[1] + s.things.at[i * 3 + 1], s.origin[2] + s.things.at[i * 3 + 2]]);
    return out;
  }, SECTOR);
const marked = (page) => page.evaluate((cube) => window.__universeDebug.record().rocksIn(cube), SECTOR);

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
    await ready(page);
    await page.evaluate(() => window.__universeDebug.teleport(240000, 0, 0, -Math.PI / 2, 0));
    const loaded = await until(page, (cube) => [...window.__universeDebug.expanse.sectors().values()].some((x) => x.id === `E:${cube[0]},${cube[2]}` && x.things?.count), SECTOR, 300000);
    check(loaded, `${size.name}: the lattice two sectors out loaded`);
    if (!loaded) return;
    const rocks = await lattice(page);
    // (by a lone rock, Z; again by the next, the drive's scanner recharged, till the record has a rich one)
    let spot = null;
    for (let k = 0; k < 8 && !(await marked(page)).length; k++) {
      spot = rocks[(k * 97) % rocks.length];
      await page.evaluate((p) => window.__universeDebug.teleport(p[0] + 60, p[1] + 30, p[2] + 60), spot);
      await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
      await page.waitForTimeout(800);
      await page.keyboard.press('z');
      await until(page, (cube) => window.__universeDebug.record().rocksIn(cube).length > 0, SECTOR, 12000);
    }
    const before = (await marked(page)).sort((a, b) => a - b);
    const data = await page.evaluate(() => window.__universeDebug.record().data);
    check(before.length > 0, `${size.name}: Z by a lone rock: ${before.length} rich lone rock(s) kept in the record (data bank ${data})`);
    if (!before.length) return;
    await page.waitForTimeout(1500); // (the record's save: half a second after a change)
    // the page loaded again: the rocks read back from the save
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 180000 });
    await ready(page);
    const after = (await marked(page)).sort((a, b) => a - b);
    check(JSON.stringify(after) === JSON.stringify(before), `${size.name}: after a reload the record has the same ${after.length} rich lone rock(s)`);
    await page.evaluate((p) => window.__universeDebug.teleport(p[0] + 60, p[1] + 30, p[2] + 60), spot);
    await until(page, (cube) => [...window.__universeDebug.expanse.sectors().values()].some((x) => x.id === `E:${cube[0]},${cube[2]}` && x.things?.count), SECTOR, 300000);
    // (what the chart should mark, from the record: the app's own richFields)
    const want = await page.evaluate(async () => {
      const { richFields } = await import('/src/components/universe/cargo/richFields.js');
      const d = window.__universeDebug;
      const s = d.state.ship;
      return richFields(d.expanse.sectors().values(), { record: d.record(), ship: s, left: (id) => !d.market()?.isEmpty?.(id) })
        .filter((f) => f.type === 'Rich asteroid')
        .map((f) => f.name);
    });
    check(want.length > 0, `${size.name}: richFields reads ${want.length} rich lone rock(s) from the record: ${want.slice(0, 3).join(', ')}`);
    await page.keyboard.press('m');
    await until(page, () => Boolean(document.querySelector('.navmap')), null, 60000);
    const chart = page.locator('.navmap-modes button').nth(1);
    if (await chart.isVisible().catch(() => false)) {
      await chart.click().catch(() => {});
      await until(page, () => document.querySelector('.navmap')?.dataset.mode === 'chart', null, 10000);
    }
    const shown = await until(page, (names) => names.some((n) => [...document.querySelectorAll('.navmap-place')].some((e) => e.textContent.trim() === n)), want, 30000);
    const named = await page.evaluate((names) => names.filter((n) => [...document.querySelectorAll('.navmap-place')].some((e) => e.textContent.trim() === n)), want);
    check(shown, `${size.name}: the nav map marks them after the reload: ${named.join(', ') || 'none'}`);
    await page.waitForTimeout(600);
    await shot(page, `lone-chart-${size.name}`);
  } finally {
    await ctx.close();
  }
}

export async function checkLone({ browser, base, check, until, shot }) {
  for (const size of SIZES) await visit({ browser, base, size, check, until, shot });
}
