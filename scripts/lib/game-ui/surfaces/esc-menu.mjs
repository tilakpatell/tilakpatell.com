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
  const page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(1500);
  const hands = ctx.hands;
  const press = async (key, padButton) => (hands === 'pad' && padButton != null ? ctx.pad(padButton) : hands === 'touch' ? null : page.keyboard.press(key));
  // the way to open the menu by the hand in use: Esc, Start, a tap on the chip
  const openMenu = async () => (hands === 'touch' ? page.tap('.hud-pause-chip') : press('Escape', 9));
  const closeMenu = async () => (hands === 'touch' ? page.tap('.hud-pause-close') : press('Escape', 1));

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
        await ctx.shot(`tab-${id}-loading`, SAID);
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

  // the same three with motion reduced: each must be a cut
  if (ctx.want('motion-')) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ctx.settle(400);
    await ctx.strip('motion-open', openMenu, { said: SAID, reduced: true });
    await ctx.until(isOpen, null, 10000);
    await ctx.settle(500);
    await ctx.strip('motion-tab', () => (hands === 'touch' ? page.evaluate(() => document.querySelectorAll('.hud-pause [role="tab"]')[1]?.click()) : press('i', 5)), { said: SAID, reduced: true });
    await ctx.settle(500);
    await ctx.strip('motion-close', closeMenu, { said: SAID, reduced: true });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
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
  const heads = await page.evaluate(() => [...document.querySelectorAll('.hud-pause-body h2, .hud-pause-body h3, .hud-pause-body legend')].map((h) => h.textContent.trim()).filter(Boolean));
  if (!heads.length) return ctx.absent('settings-<section>', 'the Settings tab’s body has no heading to scroll to');
  for (const [i, h] of heads.entries()) {
    const state = `settings-${h.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || i}`;
    if (!ctx.want(state)) continue;
    await page.evaluate((j) => document.querySelectorAll('.hud-pause-body h2, .hud-pause-body h3, .hud-pause-body legend')[j]?.scrollIntoView({ block: 'start' }), i);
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
