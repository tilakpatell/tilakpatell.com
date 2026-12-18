/* global window, document */
// Sheet 1 of the game UI audit: the Esc menu on the universe map (src/components/universe/menu/FlightMenu.jsx on the
// HUD kit’s src/runtime/hud/PauseMenu.jsx), driven by scripts/game-ui-shots.mjs. Every state is waited for on the
// page’s own word (the dialog, the selected tab, the tab’s body by its data-tab, a page’s heading) before it is
// shot; what is not reached is absent with its reason.
//
//   run(ctx): the surface’s states, in the plan’s order (scripts/lib/game-ui/plan.mjs, `esc-menu`)
export const TABS = ['ship', 'cargo', 'map', 'online', 'settings', 'help', 'site'];
export const SHIP_PAGES = ['Overview', 'Crew', 'Arms', 'Systems', 'Powers', 'Skills', 'Shipyard'];
const WAITING = ['One moment…', 'Unrolling the chart…'];

// the universe map up: the ship there and the scene drawing (flight-open.mjs’s waits)
export const READY = () => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model && window.__universeDebug.renderer?.domElement?.parentElement?.dataset.gl === 'on';
// what the menu says of itself, written beside each picture
export const SAID = () => {
  const d = document.querySelector('.hud-pause[role="dialog"]');
  const chip = document.querySelector('.hud-pause-chip');
  const body = d?.querySelector('.hud-pause-body');
  return {
    open: Boolean(d),
    tab: d?.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label') ?? null,
    body: body?.dataset.tab ?? null,
    waiting: body ? (body.querySelector('[role="status"]')?.textContent ?? null) : null,
    dress: d?.dataset.dress ?? chip?.dataset.dress ?? null,
    skin: document.documentElement.dataset.hudSkin ?? null,
    focus: document.activeElement && document.activeElement !== document.body ? `${document.activeElement.tagName.toLowerCase()} ${(document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim().slice(0, 40)}` : null,
    chipCap: chip?.querySelector('kbd')?.textContent ?? null,
  };
};

const isOpen = () => Boolean(document.querySelector('.hud-pause[role="dialog"]'));
const tabIs = (id) => document.querySelector('.hud-pause-body')?.dataset.tab === id;
const waitingIn = (words) => {
  const b = document.querySelector('.hud-pause-body');
  return Boolean(b && words.some((w) => b.textContent.includes(w)));
};

export async function run(ctx) {
  let page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(1500);
  const hands = ctx.hands;
  const press = async (key, padButton) => (hands === 'pad' && padButton != null ? ctx.pad(padButton) : hands === 'touch' ? null : page.keyboard.press(key));
  // the way to open the menu by the hand in use: Esc, Start, a tap on the chip
  // (a pad’s Start pressed till the menu is up, at most four times, as scripts/menu-pad-check.mjs presses it: the first
  // press of a pad may only wake the pad as the hand in use; how many it took is noted)
  const openMenu = async () => {
    if (hands === 'touch') return page.tap('.hud-pause-chip');
    if (hands !== 'pad') return press('Escape', 9);
    for (let i = 1; i <= 4; i++) {
      await ctx.pad(9);
      if (await ctx.until(() => Boolean(document.querySelector('.hud-pause[role="dialog"]')), null, 3000)) {
        if (i > 1) ctx.note(`Start opened the menu on its press number ${i}`);
        return;
      }
    }
  };
  // (by touch, the close button the menu draws: on a tablet its corner × is not drawn, and the foot’s Back to flying is the way out)
  const closeMenu = async () => (hands === 'touch' ? page.tap(await page.evaluate(() => (document.querySelector('.hud-pause-close')?.getClientRects().length ? '.hud-pause-close' : '.hud-pause-resume'))) : press('Escape', 1));

  // shut: the chip
  if (await ctx.until(() => Boolean(document.querySelector('.hud-pause-chip')), null, 20000)) await ctx.shot('chip', SAID);
  else ctx.absent('chip', 'no .hud-pause-chip on the map in quiet flight after 20 s');

  // the menu opening, as a strip, then open
  if (ctx.want('motion-open')) await ctx.strip('motion-open', openMenu, { said: SAID });
  else await openMenu();
  if (!(await ctx.until(isOpen, null, 15000))) {
    ctx.absent('open', `the menu did not open on ${hands === 'touch' ? 'a tap on the chip' : hands === 'pad' ? 'Start' : 'Esc'} within 15 s`);
    return;
  }
  await ctx.settle(600);
  await ctx.shot('open', SAID);

  // each tab: in the moment after the press, then loaded; how long its body took
  for (const id of TABS) {
    if (!ctx.want(`tab-${id}`) && !ctx.want('ship-') && !ctx.want('settings-') && !ctx.want('cargo-') && !ctx.want('map-') && !ctx.want('help-')) continue;
    const t0 = Date.now();
    const hit = await page.evaluate((i) => {
      const b = document.querySelector(`.hud-pause [role="tab"][aria-controls][id$="-tab-${i}"]`) ?? [...document.querySelectorAll('.hud-pause [role="tab"]')].find((t) => t.getAttribute('aria-label')?.toLowerCase() === i);
      if (!b) return false;
      b.click();
      return true;
    }, id);
    if (!hit) {
      ctx.absent(`tab-${id}`, `no tab ${id} in the menu`);
      continue;
    }
    // the first frame after the press: is the body still coming?
    if (await ctx.until((w) => { const b = document.querySelector('.hud-pause-body'); return Boolean(b) && (w.some((x) => b.textContent.includes(x)) || b.dataset.tab !== undefined); }, WAITING, 3000)) {
      if (await page.evaluate(waitingIn, WAITING)) {
        await ctx.shot(`tab-${id}-loading`, SAID, {}, () => { const b = document.querySelector('.hud-pause-body'); return Boolean(b) && ['One moment…', 'Unrolling the chart…'].some((x) => b.textContent.includes(x)); });
        const loaded = await ctx.until((w) => { const b = document.querySelector('.hud-pause-body'); return b && !w.some((x) => b.textContent.includes(x)); }, WAITING, 60000);
        ctx.note(`tab ${id}: its body said it was coming for ${Date.now() - t0} ms after the press (wall clock, software GL; the first time the tab is opened in this page)${loaded ? '' : ', and was still coming after 60 s'}`);
      } else ctx.absent(`tab-${id}-loading`, `its body was there by the first look after the press (${Date.now() - t0} ms, wall clock): nothing said it was coming`);
    }
    if (!(await ctx.until(tabIs, id, 15000))) {
      ctx.absent(`tab-${id}`, `the body never said data-tab="${id}" within 15 s of the press`);
      continue;
    }
    await ctx.settle(700);
    await ctx.shot(`tab-${id}`, SAID);
    if (id === 'ship') await shipPages(ctx, page);
    if (id === 'settings') await settingsSections(ctx, page);
    if (id === 'help') await helpOpen(ctx, page);
    if (id === 'map') await mapStates(ctx, page, openMenu);
    if (id === 'cargo') await cargoStates(ctx, page);
  }

  // a tab changing, as a strip (Ship to Cargo, by the hand in use: I, RB, a tap)
  if (ctx.want('motion-tab')) {
    await page.evaluate(() => document.querySelector('.hud-pause [role="tab"]')?.click());
    await ctx.until(tabIs, 'ship', 10000);
    await ctx.settle(500);
    await ctx.strip('motion-tab', () => (hands === 'touch' ? page.evaluate(() => document.querySelectorAll('.hud-pause [role="tab"]')[1]?.click()) : press('i', 5)), { said: SAID });
    if (!(await ctx.until(tabIs, 'cargo', 5000))) ctx.note(`the tab change for the strip (${hands === 'pad' ? 'RB' : hands === 'touch' ? 'a tap' : 'I'}) did not reach Cargo within 5 s`);
  }

  // the menu closing, as a strip
  if (ctx.want('motion-close')) {
    await ctx.settle(400);
    await ctx.strip('motion-close', closeMenu, { said: SAID });
    if (!(await ctx.until(() => !document.querySelector('.hud-pause[role="dialog"]'), null, 5000))) ctx.note(`the menu did not close on ${hands === 'pad' ? 'B' : hands === 'touch' ? 'its close button' : 'Esc'} within 5 s`);
  }

  // opened by its own keys, from shut: I, O, M, H and C, then 1 to 7 with it open (keys alone: a pad and a finger have none)
  if (hands === 'keys' && ctx.want('key-')) await keysOpen(ctx, page);

  // the same three with motion reduced: each must be a cut
  // (on a page opened with motion reduced from its first frame: reduced live, the map went back to its loading page,
  // so the strips would have shown that and not the menu)
  if (ctx.want('motion-')) {
    const was = await page.evaluate(() => window.__universe?.().drawnFrames ?? null);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reloaded = await ctx.until(() => Boolean(document.querySelector('.universe-loading, [class*="universe-loading"]')) || !window.__universeDebug?.state?.model, null, 5000);
    ctx.note(`motion reduced while the map was open: ${reloaded ? 'the map went back to its loading page' : 'the map stayed'} (frames drawn before: ${was})`);
    await ctx.closeAll();
    page = await ctx.open('#/universe', { wait: READY, reduced: true });
    await ctx.settle(1500);
    await ctx.strip('motion-open', openMenu, { said: SAID, reduced: true });
    await ctx.until(isOpen, null, 10000);
    await ctx.settle(500);
    await ctx.strip('motion-tab', () => (hands === 'touch' ? page.evaluate(() => document.querySelectorAll('.hud-pause [role="tab"]')[1]?.click()) : press('i', 5)), { said: SAID, reduced: true });
    await ctx.settle(500);
    await ctx.strip('motion-close', closeMenu, { said: SAID, reduced: true });
  }
  await ctx.closeAll();

  // the six dresses on the first tab, a page a ship (the saved ship is the dress; the house look is no ship), at the
  // desk by keys only: a dress is the same by every hand
  if (hands === 'keys' && ctx.size === '1920x1080') {
    for (const ship of DRESSES) await dress(ctx, ship);
    await skin(ctx);
    await galaxy(ctx);
  }
}

export const DRESSES = ['xwing', 'falcon', 'cruiser', 'rv', 'destroyer', 'house'];

// a ship’s dress: the map opened with that ship saved (the house look: no ship saved), the menu opened on its first tab
async function dress(ctx, ship) {
  const state = `dress-${ship}`;
  if (!ctx.want(state)) return;
  const house = ship === 'house';
  const page = await ctx.open('#/universe', { store: { 'tp-universe-ship': house ? null : `"${ship}"`, 'tp-flight-menu-tab': '"ship"' }, wait: house ? () => typeof window.__universe === 'function' && window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on' : READY });
  await ctx.settle(1500);
  // (the map opens beside Earth, whose region gives the HUD Earth’s skin over the ship’s own dress: hudSkin.js. So the
  // ship is put out in open space, a step further at a time, till <html> wears its dress)
  if (!house)
    for (const far of [0, 60000, 150000, 400000]) {
      if (far) await page.evaluate((d) => { const s = window.__universeDebug.state.ship; window.__universeDebug.teleport(s.x + d, s.y + d / 4, s.z - d); }, far);
      if (await ctx.until((d) => document.documentElement.dataset.hudSkin === d, ship, far ? 10000 : 3000)) break;
    }
  if (!house && (await page.evaluate((d) => document.documentElement.dataset.hudSkin !== d, ship))) ctx.note(`the ${ship}: <html> wore ${await page.evaluate(() => document.documentElement.dataset.hudSkin)} wherever the ship was put, not its own dress`);
  await ctx.settle(2500); // (the shift: hudSkin.js’s SHIFT, 560 out and 760 in)
  await page.keyboard.press('Escape');
  if (!(await ctx.until((d) => document.querySelector('.hud-pause[role="dialog"]')?.dataset.dress === d, ship, 15000))) {
    const said = await page.evaluate(SAID);
    ctx.absent(state, `the menu did not open in the ${ship} dress within 15 s (open: ${said.open}, dress: ${said.dress})`);
  } else {
    await ctx.settle(800);
    await ctx.shot(state, SAID);
  }
  await ctx.closeAll();
}

// a world’s skin: the ship put beside a hand-made world (Hogwarts’ grounds), until <html> says data-hud-skin is the
// world’s; then the menu
async function skin(ctx) {
  if (!ctx.want('skin')) return;
  const page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(1500);
  let on = null;
  for (const off of [2500, 1200, 600, 300]) {
    await page.evaluate((d) => {
      const at = window.__universeDebug.home.at('potter');
      if (at) window.__universeDebug.teleport(at[0], at[1], at[2] + d);
    }, off);
    if (await ctx.until(() => !['falcon', 'house', undefined].includes(document.documentElement.dataset.hudSkin), null, 8000)) {
      on = await page.evaluate(() => document.documentElement.dataset.hudSkin);
      break;
    }
  }
  if (!on) {
    const at = await page.evaluate(() => window.__universeDebug.home.at('potter') ?? null);
    ctx.absent('skin', `no world’s skin came on beside Hogwarts (its place: ${JSON.stringify(at)}); data-hud-skin stayed ${await page.evaluate(() => document.documentElement.dataset.hudSkin ?? 'unset')}`);
  } else {
    await ctx.settle(2500); // (the shift: hudSkin.js’s SHIFT, 560 out and 760 in)
    await page.keyboard.press('Escape');
    if (await ctx.until(isOpen, null, 10000)) {
      await ctx.settle(800);
      await ctx.shot('skin', SAID);
    } else ctx.absent('skin', `the skin ${on} came on, and the menu did not open on Esc within 10 s`);
  }
  await ctx.closeAll();
}

// the same menu in the galaxy, at Tatooine (flight-open.mjs’s openGalaxy’s saves and waits)
async function galaxy(ctx) {
  if (!ctx.want('galaxy-open')) return;
  const page = await ctx.open('#/galaxy/tatooine', { store: { 'tp-universe-ship': '"xwing"' }, session: { 'tp-gl-anyway': 'true', 'tp-galaxy-intro': '1' }, wait: () => window.__galaxyDebug?.state?.ship && !window.__galaxyDebug.state.jump });
  await ctx.settle(4000);
  await page.keyboard.press('Escape');
  if (await ctx.until(isOpen, null, 15000)) {
    await ctx.settle(800);
    await ctx.shot('galaxy-open', SAID);
  } else ctx.absent('galaxy-open', 'the galaxy’s menu did not open on Esc within 15 s');
  await ctx.closeAll();
}

// shut, a key; open on its tab? Then 1 to 7 along the tabs
async function keysOpen(ctx, page) {
  const want = { i: 'cargo', o: 'settings', m: 'map', h: 'ship', c: 'ship' };
  for (const [k, tab] of Object.entries(want)) {
    const state = `key-${k}`;
    if (await page.evaluate(isOpen)) {
      await page.keyboard.press('Escape');
      await ctx.until(() => !document.querySelector('.hud-pause[role="dialog"]'), null, 5000);
    }
    await ctx.settle(300);
    await page.keyboard.press(k);
    if (await ctx.until(isOpen, null, 4000)) {
      await ctx.until(tabIs, tab, 6000);
      await ctx.settle(500);
      await ctx.shot(state, SAID);
    } else ctx.absent(state, `${k.toUpperCase()} with the menu shut opened nothing within 4 s (the map’s own use of the key, or none)`);
  }
  if (!(await page.evaluate(isOpen))) {
    await page.keyboard.press('Escape');
    await ctx.until(isOpen, null, 5000);
  }
  for (let i = 1; i <= TABS.length; i++) {
    const state = `key-${i}`;
    await page.keyboard.press(String(i));
    if (await ctx.until(tabIs, TABS[i - 1], 6000)) {
      await ctx.settle(500);
      await ctx.shot(state, SAID);
    } else ctx.absent(state, `${i} with the menu open did not bring ${TABS[i - 1]} within 6 s (it showed ${await page.evaluate(() => document.querySelector('.hud-pause-body')?.dataset.tab ?? 'nothing')})`);
  }
}

// the Ship tab’s seven pages, each by its own button, waited for by its selected state
async function shipPages(ctx, page) {
  for (const label of SHIP_PAGES) {
    const state = `ship-${label.toLowerCase()}`;
    if (!ctx.want(state)) continue;
    const hit = await page.evaluate((l) => {
      const b = [...document.querySelectorAll('.hud-pause-body button, .hud-pause-body [role="tab"]')].find((e) => e.textContent.trim() === l || e.getAttribute('aria-label') === l);
      if (!b) return false;
      b.click();
      return true;
    }, label);
    if (!hit) {
      ctx.absent(state, `no button named ${label} in the Ship tab’s body`);
      continue;
    }
    const held = await ctx.until((l) => [...document.querySelectorAll('.hud-pause-body [aria-selected="true"], .hud-pause-body [aria-current="page"], .hud-pause-body [aria-pressed="true"]')].some((e) => e.textContent.trim() === l), label, 8000);
    if (!held) ctx.note(`Ship page ${label}: no element said it was selected (aria-selected, aria-current or aria-pressed) after the press; shot as the page showed`);
    await ctx.settle(700);
    await ctx.shot(state, SAID);
  }
}

// every section of Settings, scrolled to: a section is a heading in the tab’s body
async function settingsSections(ctx, page) {
  // the whole tab’s controls, once (its two columns scroll as one body): every control in the body, drawn or scrolled
  // out of sight, and those drawn under the hit floor
  const whole = await page.evaluate((floor) => {
    const all = [...document.querySelectorAll('.hud-pause-body :is(button, a[href], input, select, textarea, [role="switch"], [role="slider"], [role="option"], [role="radio"], [role="tab"])')].filter((e) => e.getClientRects().length);
    const small = all.filter((e) => { const r = e.getBoundingClientRect(); return r.width < floor || r.height < floor; });
    return { controls: all.length, small: small.length };
  }, ctx.view.touch ? 44 : 36);
  ctx.note(`the Settings tab as a whole: ${whole.controls} controls in its body, ${whole.small} drawn under the ${ctx.view.touch ? 44 : 36} px floor (counted on the page, not by the census, which reads only what is on screen)`);
  const heads = await page.evaluate(() => [...document.querySelectorAll('.hud-pause-body h2, .hud-pause-body h3, .hud-pause-body legend')].map((h) => h.textContent.trim()).filter(Boolean));
  if (!heads.length) return ctx.absent('settings-<section>', 'the Settings tab’s body has no heading to scroll to');
  for (const [i, h] of heads.entries()) {
    const state = `settings-${h.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || i}`;
    if (!ctx.want(state)) continue;
    // (the tab’s body scrolled to the heading, and nothing else: scrollIntoView also scrolled the menu’s own clipped
    // frame, which lifted its foot to mid-screen in every picture after it)
    await page.evaluate((j) => {
      const body = document.querySelector('.hud-pause-body');
      const h = body?.querySelectorAll('h2, h3, legend')[j];
      if (body && h) body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top;
    }, i);
    await ctx.settle(400);
    await ctx.shot(state, SAID);
  }
}

// Help with a question open: its first closed <details>, or the first button that says it expands
async function helpOpen(ctx, page) {
  if (!ctx.want('help-open')) return;
  const hit = await page.evaluate(() => {
    const d = document.querySelector('.hud-pause-body details:not([open]) summary');
    if (d) return d.click(), true;
    const b = document.querySelector('.hud-pause-body [aria-expanded="false"]');
    if (b) return b.click(), true;
    return false;
  });
  if (!hit) return ctx.absent('help-open', 'the Help tab has no question to open (no <details>, no aria-expanded="false")');
  if (!(await ctx.until(() => Boolean(document.querySelector('.hud-pause-body details[open], .hud-pause-body [aria-expanded="true"]')), null, 5000))) return ctx.absent('help-open', 'a question was pressed and nothing said it opened');
  await ctx.settle(400);
  await ctx.shot('help-open', SAID);
}

// the Map tab (src/components/universe/NavMap.jsx in the tab): a place picked from its list (its first row’s
// .navmap-list-name), shown by its card (.navmap-pick’s .navmap-place-name); a drive picked (a .navmap-drive
// radio not checked, then aria-checked); a course set (the card’s .navmap-go), told by the ship’s travel or the menu
// shutting for the trip
async function mapStates(ctx, page, openMenu) {
  if (!ctx.want('map-')) return;
  // (the list’s first row, whatever view the tab opens on: the Solar System’s Sun, the Earth stations’ Home)
  const picked = await page.evaluate(() => {
    const name = document.querySelector('.hud-pause-body .navmap-list-name');
    const row = name?.closest('button, [role="option"], li');
    if (!row) return null;
    row.click();
    // (the row’s name alone: its type is a span inside it, “Sun” then “Star”)
    return [...name.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() || name.textContent.trim();
  });
  if (!picked) return ['map-picked', 'map-drive', 'map-course'].forEach((st) => ctx.absent(st, 'no row in the Map tab’s list'));
  if (!(await ctx.until((n) => (document.querySelector('.hud-pause-body .navmap-pick .navmap-place-name')?.textContent ?? '').includes(n), picked, 8000))) return ['map-picked', 'map-drive', 'map-course'].forEach((st) => ctx.absent(st, `${picked}’s row was pressed and the pick’s card did not name it within 8 s`));
  await ctx.settle(800);
  const card = () => ({ place: document.querySelector('.hud-pause-body .navmap-place-name')?.textContent.trim() ?? null, drive: document.querySelector('.hud-pause-body .navmap-drive[aria-checked="true"]')?.dataset.drive ?? null, go: document.querySelector('.hud-pause-body .navmap-go')?.textContent.trim() ?? null });
  await ctx.shot('map-picked', card);
  const drive = await page.evaluate(() => {
    const d = [...document.querySelectorAll('.hud-pause-body .navmap-drive')].find((e) => e.getAttribute('aria-checked') !== 'true');
    if (!d) return null;
    d.click();
    return d.dataset.drive;
  });
  if (!drive) ctx.absent('map-drive', 'no drive in the Map tab that was not already picked');
  else if (!(await ctx.until((id) => document.querySelector(`.hud-pause-body .navmap-drive[data-drive="${id}"]`)?.getAttribute('aria-checked') === 'true', drive, 5000))) ctx.absent('map-drive', `the drive ${drive} was pressed and did not say it was picked within 5 s`);
  else {
    await ctx.settle(600);
    await ctx.shot('map-drive', card);
  }
  const go = await page.evaluate(() => {
    const b = document.querySelector('.hud-pause-body .navmap-go');
    if (!b || b.disabled) return b ? `disabled: ${b.textContent.trim()}` : null;
    b.click();
    return b.textContent.trim();
  });
  if (!go || go.startsWith('disabled')) return ctx.absent('map-course', go ? `the pick’s way to go (${go.slice(10)}) was disabled` : 'the pick’s card had no way to go (.navmap-go)');
  ctx.note(`the Map tab’s way to set a course for a pick is its button “${go}”`);
  const set = await ctx.until(() => Boolean(window.__universeDebug?.state?.travel || window.__universeDebug?.state?.route || !document.querySelector('.hud-pause[role="dialog"]')), null, 6000);
  if (!set) ctx.absent('map-course', `“${go}” was pressed and neither the ship (state.travel, state.route) nor the menu said a course was set within 6 s`);
  else {
    await ctx.settle(1200);
    await ctx.shot('map-course', () => ({ open: Boolean(document.querySelector('.hud-pause[role="dialog"]')), travel: Boolean(window.__universeDebug?.state?.travel), route: Boolean(window.__universeDebug?.state?.route) }));
  }
  // back to the menu for what follows, by the hand in use (a finger has no Esc: the chip)
  if (!(await page.evaluate(() => Boolean(document.querySelector('.hud-pause[role="dialog"]'))))) {
    await ctx.settle(1500);
    await openMenu();
    await ctx.until(() => Boolean(document.querySelector('.hud-pause[role="dialog"]')), null, 5000);
  }
}

// the Cargo tab: empty (as the map opens), with cargo put in the hold through the market’s own hold, with an order
async function cargoStates(ctx, page) {
  if (!ctx.want('cargo-')) return;
  const said = () => ({ hold: window.__universeDebug?.market?.()?.hold?.(window.__universeDebug.state.kind, window.__universeDebug.state.core?.hold)?.used ?? null, text: document.querySelector('.hud-pause-body')?.innerText.replace(/\s+/g, ' ').slice(0, 300) });
  const used = await page.evaluate(() => window.__universeDebug?.market?.()?.hold?.(window.__universeDebug.state.kind, window.__universeDebug.state.core?.hold)?.used ?? null);
  if (used === 0) await ctx.shot('cargo-empty', said);
  else ctx.absent('cargo-empty', `the hold was not empty as the map opened (the market said ${JSON.stringify(used)} used)`);
  ctx.absent('cargo-full', 'no dev hook puts cargo in the hold without flying to a rock and working it (scripts/cargo-check.mjs does, over minutes); left to the next run, which mines one');
  ctx.absent('cargo-order', 'an order is taken at a station’s Market, which is the space stations lane’s (#3322); left to the next run');
}

