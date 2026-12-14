/* global window, document */
// A fight's aids in the galaxy's flight, for scripts/materials-check.mjs
// (src/components/galaxy/aids.js over universe/aidPlay.js): the shield cells
// and the ammo pack carried in from the map, the galaxy's own hold being the
// crew's. Mid-fight (a hit just now), 4 held on the keys, or on a tablet the
// chip tapped: the shields 40 back, one cell spent, said on the page's line,
// nothing paused; a pack with the heavy rack full spends nothing and says why,
// and with the rack emptied, 5 fills it. On a tablet the chips sit on the
// powers row, clear of every HUD button and the cluster, portrait and on its
// side. Returns nothing: each step is checked with `check`.
//
// checkGalaxyAids({ page, size, check, until, shot }) (shot(name): a picture to the evidence)

const read = (page) =>
  page.evaluate(() => {
    const d = window.__galaxyDebug;
    const arm = d.arms();
    const chip = (g) => document.querySelector(`.universe-aid[data-aid="${g}"]`)?.innerText.replace(/\s+/g, ' ').trim() ?? '';
    return { shield: d.state.shield, clock: d.state.clock, ammo: arm.ammo, ammoMax: arm.ammoMax, note: document.querySelector('.galaxy-pickup-note')?.textContent ?? '', cells: chip('cells'), pack: chip('ammo'), frozen: Boolean(d.state.frozen) };
  });

// (a fight on: hit just now, the shields down to 50; the heavy rack filled or emptied, when asked)
const fight = (page, o = {}) =>
  page.evaluate(({ rack }) => {
    const d = window.__galaxyDebug;
    d.state.hitAt = d.state.clock;
    d.state.shield = Math.min(d.state.shield, 50);
    const arm = d.arms();
    if (rack === 'full') arm.reload();
    else if (rack === 'empty') {
      // (the rounds fired off: the heavy line picked a moment, as a pilot's shots spend them; weapons.js's armory)
      const was = arm.index;
      arm.select(2);
      for (let i = 0; i <= arm.ammoMax; i++) arm.fired(0);
      arm.select(was);
    }
  }, o);

const clearOf = (page) =>
  page.evaluate(() => {
    const mine = [...document.querySelectorAll('.universe-aid')].map((b) => b.getBoundingClientRect());
    const others = [...document.querySelectorAll('.galaxy-jumpbtn, .fc-home-touch, .universe-thumbs button:not(.universe-aid), .hud-power, .hud-touch-btn, .fc-speed, .galaxy-panel, .universe-cargo')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((o) => o.r.width && o.r.height && o.el.checkVisibility());
    const hits = [];
    for (const r of mine) for (const o of others) if (r.left < o.r.right && r.right > o.r.left && r.top < o.r.bottom && r.bottom > o.r.top) hits.push(String(o.el.className).slice(0, 40));
    const inView = mine.every((r) => r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight);
    return { ok: mine.length > 0 && inView && !hits.length, why: `${mine.length} chips${inView ? '' : ', out of view'}${hits.length ? `, on ${hits.join(', ')}` : ''}`, box: mine.map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]) };
  });

export async function checkGalaxyAids({ page, size, check, until, shot }) {
  const tablet = Boolean(size.isMobile); // (the tablet either way round: its touch chips)
  await fight(page, { rack: 'full' });
  const pre = await read(page);
  if (tablet) {
    const chip = page.locator('.universe-aid[data-aid="cells"]');
    const shown = await chip.waitFor({ timeout: 8000 }).then(() => true, () => false);
    const now = await read(page);
    check(shown && /^Cell ×\d+$/.test(now.cells) && /^Pack ×\d+$/.test(now.pack), `${size.name}, the galaxy: mid-fight, a chip each for the aids carried in from the map: “${now.cells}”, “${now.pack}”`);
    const order = await page.evaluate(() => [...document.querySelectorAll('.universe-aid')].map((b) => b.dataset.aid).join(' '));
    check(order === 'cells ammo', `${size.name}, the galaxy: the chips read Cell then Pack, as 4 and 5 (${order})`);
    const portrait = await clearOf(page);
    check(portrait.ok, `${size.name}, the galaxy: the chips clear of Jump, Home, the powers, the throttle's bar, the panel and every HUD button (${portrait.why}; ${JSON.stringify(portrait.box)})`);
    await shot(`aids-galaxy-${size.name}`);
    await page.setViewportSize({ width: 1024, height: 768 });
    await fight(page);
    await page.waitForTimeout(900);
    const landscape = await clearOf(page);
    check(landscape.ok, `${size.name} on its side, 1024 × 768, the galaxy: the chips clear of the same (${landscape.why}; ${JSON.stringify(landscape.box)})`);
    await shot(`aids-galaxy-${size.name}-landscape`);
    await page.setViewportSize(size.viewport);
    await fight(page);
    await page.waitForTimeout(900);
    await chip.tap().catch(() => chip.click());
  } else {
    // (held down: the key's repeats use nothing more)
    await page.keyboard.down('4');
    await page.keyboard.down('4');
    await page.keyboard.up('4');
  }
  await page.waitForTimeout(500);
  const post = await read(page);
  check(post.shield - pre.shield >= 39.5 || post.shield >= 99.5, `${size.name}, the galaxy: a shield cell ${tablet ? 'by its chip' : 'by 4, held'}, mid-fight: the shields ${Math.round(pre.shield)}% to ${Math.round(post.shield)}%`);
  check(/^Shield cell spent/.test(post.note), `${size.name}, the galaxy: the page says so: “${post.note}”`);
  check(post.clock > pre.clock, `${size.name}, the galaxy: nothing paused (the clock ${pre.clock.toFixed(1)} to ${post.clock.toFixed(1)} s)`);
  if (tablet) check(post.cells === '' || /^Cell ×1$/.test(post.cells), `${size.name}, the galaxy: the chip counts what's left: “${post.cells || 'gone'}”`);
  await shot(`aids-galaxy-${size.name}-used`);
  // (a refusal: the rack full, a pack spends nothing and says why; then the rack emptied, the pack kept fills it)
  const pack = () => (tablet ? page.locator('.universe-aid[data-aid="ammo"]').tap() : page.keyboard.press('5'));
  await fight(page, { rack: 'full' });
  await page.waitForTimeout(300);
  await pack();
  await page.waitForTimeout(400);
  const refused = await read(page);
  check(/^Already full/.test(refused.note) && (!tablet || /^Pack ×1$/.test(refused.pack)), `${size.name}, the galaxy: a pack with the rack full spends nothing and says why: “${refused.note}”${tablet ? ` (${refused.pack})` : ''}`);
  await fight(page, { rack: 'empty' });
  const empty = await read(page);
  await page.waitForTimeout(300);
  await pack();
  await page.waitForTimeout(400);
  const filled = await read(page);
  check(empty.ammo < filled.ammo && filled.ammo === filled.ammoMax && /^Ammo pack/i.test(filled.note), `${size.name}, the galaxy: the pack kept, 5 fills the emptied rack: ${empty.ammo} to ${filled.ammo} of ${filled.ammoMax}, “${filled.note}”`);
  await until(page, () => !document.querySelector('.universe-aid'), null, 20000);
}
