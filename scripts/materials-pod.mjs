/* global window, document */
// The lost cargo pod found again, for scripts/materials-check.mjs --only pod
// (signatures/pod.js's dropPod and settlePod, trips.js's toPod, whereNow.js's pod,
// chart/marks.js's mark, frame.js's tag, the Cargo tab's line): a context of its own
// each size, flying the RV. Two sectors out with an insured hold, shot down (the
// scene's own hurt, a hit from someone, so no sliver): the hold goes into a pod there
// and the insurer pays; back home, the nav map marks it, the flight HUD tags it at
// the edge with how far, and the Cargo tab says it with a Fly there (at least 44 px
// on touch). On the desktop, Fly there pressed: the ship goes there, E takes the pod
// back, and the line says what the insurer took back, the claim repaid from the
// credits. A picture of each. Each step is checked with `check`.
//
// checkPod({ browser, base, check, until, shot }) (shot(page, name): a picture to the evidence)

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, fly: true },
  { name: 'laptop-touch', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true },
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
    await until(page, () => Boolean(window.__universeDebug.economy), null, 60000);
    const home = await page.evaluate(() => {
      const s = window.__universeDebug.state.ship;
      return [s.x, s.y ?? 0, s.z, s.heading ?? 0];
    });
    // (two sectors out, a sector 120,000 across: a hold aboard, insured, and credits)
    const set = await page.evaluate(() => {
      const d = window.__universeDebug;
      d.teleport(240000, 0, 0, -Math.PI / 2, 0);
      const m = d.market();
      const hold = m.hold('rv', d.state.core.hold);
      hold.add('iron', 6, { sector: [2, 0, 0], pocket: null });
      hold.add('components', 3, { sector: [2, 0, 0], pocket: null });
      m.insure('rv', 9999);
      d.economy.credit(2000, 'check');
      m.changed();
      return { credits: d.economy.credits, units: hold.used };
    });
    await page.waitForTimeout(800);
    // (shot down: a hit from someone, all the shields at once)
    await page.evaluate(() => window.__universeDebug.hurt(100000, 'check'));
    const dropped = await until(page, () => Boolean(window.__universeDebug.market().pod()), null, 30000);
    const pod = await page.evaluate(() => window.__universeDebug.market().pod());
    const paid = await page.evaluate(() => window.__universeDebug.economy.credits);
    check(dropped && pod.lots.reduce((n, l) => n + l.n, 0) === set.units && pod.claimed > 0 && paid === set.credits + pod.claimed, `${size.name}: shot down, the hold in a pod (${pod?.lots?.reduce((n, l) => n + l.n, 0)} units) and the insurer paid ${pod?.claimed ?? 0} (credits ${set.credits} to ${paid})`);
    if (!dropped) return;
    const back = await until(page, () => !window.__universeDebug.state.crash, null, 120000);
    // (the respawn's word, kept over a sector's as the ship comes back)
    await until(page, () => /Fly there from the Cargo tab/.test(window.__universeDebug.state.note?.text ?? ''), null, 15000);
    const said = await page.evaluate(() => window.__universeDebug.state.note?.text ?? '');
    check(back && /Fly there from the Cargo tab/.test(said), `${size.name}: back flying, the note says it: “${said}”`);
    await shot(page, `pod-respawn-${size.name}`);
    // (home again: the pod two sectors off)
    await page.evaluate((w) => window.__universeDebug.teleport(...w), home);
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.waitForTimeout(1500);
    // the edge tag in flight
    const tagged = await until(page, () => /^Cargo pod · [\d.]+ k?m$/.test(document.querySelector('.universe-pod[data-on] .universe-pod-name')?.textContent ?? ''), null, 20000);
    const tag = await page.evaluate(() => {
      const el = document.querySelector('.universe-pod[data-on]');
      const r = el?.getBoundingClientRect();
      return { text: el?.textContent ?? '', off: el?.hasAttribute('data-off') ?? false, inView: Boolean(r) && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight };
    });
    check(tagged && tag.inView, `${size.name}: the flight HUD tags it${tag.off ? ' at the edge' : ''}: “${tag.text}”`);
    await shot(page, `pod-tag-${size.name}`);
    // the nav map's mark
    await page.keyboard.press('m');
    // (out to the universe's view: the pod's two sectors off, past the home system's)
    await until(page, () => Boolean(document.querySelector('.navmap')), null, 60000);
    // (a narrow screen opens the map as its list: its chart first)
    const chart = page.locator('.navmap-modes button').nth(1);
    if (await chart.isVisible().catch(() => false)) {
      await chart.click().catch(() => {});
      await until(page, () => document.querySelector('.navmap')?.dataset.mode === 'chart', null, 10000);
      await page.waitForTimeout(800);
    }
    await page.locator('.navmap button', { hasText: /^Universe$/ }).first().click({ timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const marked = await until(page, () => [...document.querySelectorAll('.navmap-place')].some((e) => /^Your cargo pod · \d+ units?$/.test(e.textContent)), null, 60000);
    check(marked, `${size.name}: the nav map marks it “Your cargo pod”`);
    await page.waitForTimeout(500);
    await shot(page, `pod-map-${size.name}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    // the Cargo tab's line
    const tab = page.locator('.fm-cargo');
    for (let i = 0; i < 3 && !(await tab.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('i');
      if (await tab.waitFor({ timeout: 15000 }).then(() => true, () => false)) break;
      await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    }
    const line = page.locator('.fm-pod');
    const shown = await line.waitFor({ timeout: 15000 }).then(() => true, () => false);
    const text = shown ? (await line.locator('span').first().innerText()).trim() : '';
    check(/^Your cargo pod: \d+ units?, worth .+, \d+ sectors? off$/.test(text), `${size.name}: the Cargo tab says it: “${text}”`);
    const go = line.locator('.fm-good-go');
    const box = await go.boundingBox().catch(() => null);
    check(Boolean(box) && (!size.hasTouch || (box.width >= 44 && box.height >= 44)), `${size.name}: its Fly there ${box ? `${Math.round(box.width)}×${Math.round(box.height)} px` : 'missing'}${size.hasTouch ? ', a finger’s size' : ''}`);
    await line.scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, `pod-cargo-${size.name}`);
    if (!size.fly) {
      // (the same pod said as in another space: where it is, and no way there from here; then put back)
      await page.evaluate(() => {
        const m = window.__universeDebug.market();
        m.setPod({ ...m.pod(), space: '987654321', spaceName: 'the Curve' });
      });
      const away = await until(page, () => /in the Curve: go back there to take it$/.test(document.querySelector('.fm-pod[data-pod="away"] span')?.textContent ?? ''), null, 15000);
      const button = await page.locator('.fm-pod .fm-good-go').count();
      const awayText = (await page.locator('.fm-pod span').first().innerText().catch(() => '')).trim();
      check(away && button === 0, `${size.name}: a pod in another space says where, with no Fly there: “${awayText}”`);
      await shot(page, `pod-away-${size.name}`);
      return;
    }
    if (!box) return;
    // Fly there, and E beside it: the pod back, the claim repaid
    await go.click();
    const near = await until(page, (at) => {
      const d = window.__universeDebug.state;
      const s = d.ship;
      return Boolean(s) && !d.auto && !d.jump && Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) <= 8;
    }, pod.at, 300000);
    const dist = await page.evaluate((at) => {
      const s = window.__universeDebug.state.ship;
      return s ? Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) : null;
    }, pod.at);
    check(near, `${size.name}: Fly there took the ship to it, ${dist?.toFixed(1)} away (within reach, 8)`);
    if (!near) return;
    const before = await page.evaluate(() => window.__universeDebug.economy.credits);
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.keyboard.press('e');
    const taken = await until(page, () => !window.__universeDebug.market().pod(), null, 15000);
    const after = await page.evaluate(() => ({ credits: window.__universeDebug.economy.credits, note: window.__universeDebug.state.note?.text ?? '', used: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used }));
    check(taken && after.used === set.units, `${size.name}: E took the pod back: ${after.used} units aboard`);
    check(/^Pod recovered: \d+ units?\. The insurer took back .+\.$/.test(after.note) && after.credits === before - pod.claimed, `${size.name}: the line says it: “${after.note}” (credits ${before} to ${after.credits}, the claim ${pod.claimed} repaid)`);
    await shot(page, `pod-recovered-${size.name}`);
  } finally {
    await ctx.close();
  }
}

export async function checkPod({ browser, base, check, until, shot }) {
  for (const size of SIZES.filter((z) => !process.env.POD_SIZE || z.name === process.env.POD_SIZE)) await visit({ browser, base, size, check, until, shot });
}
