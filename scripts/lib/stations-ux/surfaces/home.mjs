/* global window, document */
// The six home stations (scripts/stations-ux-shots.mjs: the surfaces home-approach and home-inside, one visit a
// station, as scripts/home-inside-check.mjs lands): the ship parked by the station (the map's `home.at`, put again as
// the stations go round the sun), the dock's own press by the hands in use, the way in asked, the seal, the lift, out
// on foot; then each room stood in (the dock's `put`: a walk across a bay drawn in software takes minutes), the list
// of things to do, someone of the cast, each use spot, an exhibit's card, the screen, the page, back to the ship and
// the launch. Every key the guide gives a home station (src/components/guide/pages.js's HOME_STATION_KEYS) is pressed
// where it says it works, and whether it did is written down.
export const close = async (ctx) => ctx.closeAll();

export async function run(ctx, station) {
  const { page, hands } = await ctx.openUniverse({ store: { 'tp-home-way': null } });
  const j = ctx.journey(`${station}: parked to on foot`);
  const phase = () => page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);
  const until = (fn, arg, ms) => ctx.until(fn, arg, ms);

  // ── parked by the bay ──
  const park = () =>
    until(
      (id) => {
        const d = window.__universeDebug;
        if (d.state.at === id) return true;
        const at = d.home.at(id);
        if (at && d.state.ship) d.teleport(at[0] + 6, at[1], at[2] + 6);
        return false;
      },
      station,
      120000,
    );
  if (!(await park())) throw new Error(`never parked by ${station}`);
  await ctx.settle(3000);
  await park();
  await ctx.shot('home-approach', `${station}-parked`);
  j.state('parked');

  // ── the press: the hands' own (E, X, the dock line tapped), again till its code has come ──
  let pressed = 0;
  for (let i = 0; i < 40 && !(await phase()); i++) {
    await hands.press('board');
    pressed++;
    j.input(hands.name('board'));
    await ctx.settle(1500);
    if (!(await phase())) await park();
  }
  if (!(await phase())) throw new Error(`${pressed} presses by ${station} did not start the dock`);
  if (pressed > 1) ctx.note(`${station}: the dock started on press ${pressed} (its code was still coming)`);

  // ── the way asked as the ship runs in ──
  const asked = await until(() => Boolean(document.querySelector('.home-way')) || window.__universeDebug.dock.now().phase !== 'runIn', null, 120000);
  if (asked && (await page.$('.home-way'))) {
    await ctx.shot('home-approach', `${station}-way-asked`);
    j.read('the way in');
  } else ctx.absent('home-approach', `${station}-way-asked`, `the way in was never shown during the run in (phase now ${await phase()})`);

  // ── the seal and the lift (Projects lands in its own hangar: neither) ──
  for (const p of ['seal', 'lift']) {
    if (ctx.knownAbsent('home-approach', `${station}-${p}`)) continue;
    if (await until((p) => ['inside', p].includes(window.__universeDebug.dock.now().phase), p, 240000)) {
      if ((await phase()) === p) {
        j.state(p);
        j.idle(true);
        await ctx.shot('home-approach', `${station}-${p}`);
      } else ctx.absent('home-approach', `${station}-${p}`, `the dock went to inside without a ${p}`);
    } else ctx.absent('home-approach', `${station}-${p}`, `no ${p} within four minutes (phase ${await phase()})`);
  }
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 420000))) throw new Error(`${station}: never out on foot (${await phase()})`);
  j.idle(false);
  await ctx.settle(2500);
  await ctx.shot('home-approach', `${station}-arrived`);
  j.state('inside');
  ctx.done(j);

  // ── inside: each room ──
  const me = await page.evaluate(() => window.__universeDebug.dock.now().me);
  const put = async (x, z, yaw) => {
    if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) return false;
    await ctx.settle(1800);
    return true;
  };
  for (const r of me.layout.rooms) {
    const b = r.box;
    if (await put((b.x0 + b.x1) / 2, b.z1 - Math.min(3, (b.z1 - b.z0) * 0.2), 0)) await ctx.shot('home-inside', `${station}-room-${r.id}`, { room: r.id, kind: r.kind });
    else ctx.absent('home-inside', `${station}-room-${r.id}`, 'the dock would not stand you in it');
  }

  // ── the list of things to do: L (keys), B (pad), the chip (touch) ──
  await hands.press('list');
  await ctx.settle(1200);
  if (await ctx.visible('.home-do-list')) {
    await ctx.shot('home-inside', `${station}-todo`);
    await ctx.sheet('home-inside', `${station}-todo`, '.home-do-list');
    await hands.press('back');
    await ctx.settle(900);
    if (await ctx.visible('.home-do-list')) ctx.lie(`${station}-todo`, hands.name('back'), 'the list stayed open');
  } else ctx.absent('home-inside', `${station}-todo`, `${hands.name('list')} opened no list`);

  // ── someone of the cast: their prompt, then the press and their line ──
  const who = await page.evaluate(() => window.__universeDebug.dock.now().me?.folk?.people.find((p) => p.talk !== false) ?? null);
  if (who && (await put(who.x + Math.sin(who.yaw) * 1.7, who.z + Math.cos(who.yaw) * 1.7, who.yaw))) {
    await ctx.settle(2000);
    await hands.press('board');
    await page.waitForSelector('.home-say span', { timeout: 20000 }).catch(() => {});
    await ctx.shot('home-inside', `${station}-talk`, { who: who.who });
  } else ctx.absent('home-inside', `${station}-talk`, who ? `no standing before ${who.who}` : 'nobody of the cast is in the station');

  // ── each use spot: stood facing it, its prompt, the press, what follows ──
  const spots = await page.evaluate(() => (window.__universeDebug.dock.now().me?.spots ?? []).filter((s) => s.kind === 'use'));
  if (!spots.length) ctx.absent('home-inside', `${station}-use`, 'the station has no use spot');
  for (const s of spots) {
    if (!(await put(s.x, s.z, Math.atan2(-(s.px - s.x), -(s.pz - s.z))))) {
      ctx.absent('home-inside', `${station}-use-${s.use}`, 'no standing at its spot');
      continue;
    }
    await ctx.settle(2000);
    await hands.press('board');
    await ctx.settle(2200);
    await ctx.shot('home-inside', `${station}-use-${s.use}`, { use: s.use });
    if (await ctx.visible('.home-use')) {
      await ctx.sheet('home-inside', `${station}-use-${s.use}`, '.home-use');
      await hands.press('back');
      await ctx.settle(900);
      if (await ctx.visible('.home-use')) ctx.lie(`${station}-use-${s.use}`, hands.name('back'), 'the sheet stayed open');
    }
  }

  // ── an exhibit's card (the first the station has) ──
  const slot = await page.evaluate(() => (window.__universeDebug.dock.now().me?.spots ?? []).find((s) => s.kind === 'card' || s.card)?.card ?? null);
  if (slot) {
    await page.evaluate((s) => window.__universeDebug.home.card(s), slot);
    await ctx.settle(1200);
    if (await ctx.visible('.home-card')) {
      await ctx.shot('home-inside', `${station}-card`, { slot });
      await ctx.sheet('home-inside', `${station}-card`, '.home-card');
      await hands.press('back');
      await ctx.settle(900);
      if (await ctx.visible('.home-card')) ctx.lie(`${station}-card`, hands.name('back'), 'the card stayed open');
    } else ctx.absent('home-inside', `${station}-card`, `the card ${slot} never showed`);
  } else ctx.absent('home-inside', `${station}-card`, 'no exhibit spot in the dock’s spots');

  // ── the screen, then the page ──
  const screen = await page.evaluate(() => (window.__universeDebug.dock.now().me?.spots ?? []).find((s) => s.kind === 'screen' || s.id === 'screen') ?? null);
  if (screen && (await put(screen.x, screen.z, Math.atan2(-((screen.px ?? screen.x) - screen.x), -((screen.pz ?? screen.z - 1) - screen.z))))) {
    await ctx.settle(2000);
    await ctx.shot('home-inside', `${station}-screen`);
  } else ctx.absent('home-inside', `${station}-screen`, 'no screen spot in the dock’s spots');
  const p = ctx.journey(`${station}: on foot to the page`);
  await hands.press('screen');
  p.input(hands.name('screen'));
  if (await until(() => window.__universeDebug.dock.now().phase === 'page', null, 240000)) {
    await ctx.settle(4000);
    p.state('page');
    await ctx.shot('home-inside', `${station}-page`);
    ctx.done(p);
    // back to the ship: the card on the page's way back
    const b = ctx.journey(`${station}: the page back to flying`);
    const back = await ctx.press('.home-card-go, [data-home-back], a[href*="universe"]');
    b.input(back ?? 'none');
    if (back && (await until(() => ['vent', 'launch'].includes(window.__universeDebug.dock.now().phase), null, 240000))) {
      await ctx.shot('home-inside', `${station}-back`);
      b.state('vent');
      b.idle(true);
      if (await until(() => window.__universeDebug.dock.now().phase === 'launch' || !window.__universeDebug.dock.now().phase, null, 240000)) await ctx.shot('home-inside', `${station}-launch`);
      else ctx.absent('home-inside', `${station}-launch`, 'never launched from the bay');
      await until(() => !window.__universeDebug.dock.now().phase, null, 240000);
      b.idle(false);
      b.state('flying');
    } else {
      ctx.absent('home-inside', `${station}-back`, back ? 'the way back started no vent' : 'no way back found on the page');
      ctx.absent('home-inside', `${station}-launch`, 'never back in the bay');
    }
    ctx.done(b);
  } else {
    ctx.done(p);
    for (const s of ['page', 'back', 'launch']) ctx.absent('home-inside', `${station}-${s}`, `${hands.name('screen')} did not take you to the page (phase ${await phase()})`);
  }
}
