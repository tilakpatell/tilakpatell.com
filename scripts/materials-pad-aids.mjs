/* global window */
// A fight's aids by a controller's stick clicks, for scripts/materials-check.mjs
// (universe/aidPlay.js's pads, market/aidUse.js's AID_PAD: L3 a shield cell, R3
// an ammo pack). In a context of its own, so the injected pad puts only this
// page in pad mode, not the main run: a standard pad stood in for by
// navigator.getGamepads (games/pad.js reads buttons 10 and 11 as L3 and R3),
// pressed and let go as a thumb does. On the universe map at the desktop's
// size, two cells and a pack aboard and the shields down: L3 spends one cell
// (shields 40 back, said on the note line), held down it spends no more, and R3
// with the heavy rack full is refused and keeps the pack. Each step is checked
// with `check`.
//
// checkPadAids({ browser, base, check, until, shot }) (shot(page, name): a picture to the evidence)

const VIEW = { width: 1280, height: 800 };

export async function checkPadAids({ browser, base, check, until, shot }) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-quality', 'low');
    localStorage.setItem('tp-universe-ship', '"rv"');
    localStorage.setItem('tp-worlds', '"load"');
    localStorage.setItem('tp-software', '"on"');
    window.__tpKeepFrames = true;
    // (a standard pad, its buttons pressed by the check: window.__pad.press(i, down))
    const held = new Set();
    window.__pad = { press: (i, down) => (down ? held.add(i) : held.delete(i)) };
    const pad = () => ({ id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i), touched: held.has(i), value: held.has(i) ? 1 : 0 })) });
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad(), null, null, null] });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  try {
    await page.goto(`${base}/?quality=low#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const up = await until(page, () => window.__universeDebug?.state?.model && window.__universeDebug.market?.() && window.__universeDebug.state.core, null, 900000);
    check(up, 'pad: the universe map is up, a controller connected');
    if (!up) return;
    const read = () =>
      page.evaluate(() => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        const arm = d.arms();
        return { shield: d.state.shield, cells: h.count('cells'), ammo: h.count('ammo'), rack: arm.ammo, rackMax: arm.ammoMax, note: d.state.note?.text ?? '' };
      });
    await page.evaluate(() => {
      const d = window.__universeDebug;
      const h = d.market().hold('rv', d.state.core.hold);
      h.add('cells', 2, { sector: [0, 0, 0], pocket: null });
      h.add('ammo', 1, { sector: [0, 0, 0], pocket: null });
      d.hurt(50);
      d.arms().reload();
    });
    await page.waitForTimeout(400);
    const pre = await read();
    // (L3 down for a few frames, as a thumb holds it, then up: one cell, however long it's held)
    await page.evaluate(() => window.__pad.press(10, true));
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__pad.press(10, false));
    await page.waitForTimeout(400);
    const post = await read();
    check(post.cells === pre.cells - 1 && (post.shield - pre.shield >= 39.5 || post.shield >= 99.5), `pad: L3, held 0.6 s, spends one shield cell: the shields ${Math.round(pre.shield)}% to ${Math.round(post.shield)}%, cells ${pre.cells} to ${post.cells}`);
    check(/^Shield cell spent/.test(post.note), `pad: the HUD says so: “${post.note}”`);
    await shot(page, 'aids-pad-desktop');
    // (R3 with the heavy rack full: refused, the pack kept)
    await page.evaluate(() => window.__pad.press(11, true));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__pad.press(11, false));
    await page.waitForTimeout(400);
    const refused = await read();
    check(refused.ammo === post.ammo && refused.rack === refused.rackMax && /^Already full/.test(refused.note), `pad: R3 with the rack full spends nothing and says why: “${refused.note}” (${refused.ammo} aboard)`);
    check(!errors.length, `pad: no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  } finally {
    await ctx.close();
  }
}
