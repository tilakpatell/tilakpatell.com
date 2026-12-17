/* global window, document */
// Sheet 2 of the game UI audit: the settings sheet (src/components/settings/), the guide (src/components/Guide.jsx,
// GuidePanel.jsx, src/components/guide/), the command palette (src/components/CommandPalette.jsx, opened by
// App.jsx’s PaletteHost) and the site’s notices (the shell’s notify, src/components/Achievements.jsx), on the map, on
// foot, in a world and on a Classic page; driven by scripts/game-ui-shots.mjs. Each state is waited for on the page’s
// word (the dialog, its tab, the field’s value, the toast) before it is shot.
//
//   run(ctx): the surface’s states, in the plan’s order (scripts/lib/game-ui/plan.mjs, `notices`)
import { READY } from './esc-menu.mjs';

export const SETTINGS = ['general', 'graphics', 'picture', 'sound', 'controls', 'data', 'device'];
const GUIDE = () => {
  const g = document.querySelector('#guide-panel, .guide-panel');
  return { open: Boolean(g && g.getClientRects().length), tab: g?.querySelector('[role="tab"][aria-selected="true"]')?.textContent.trim() ?? null, tabs: g ? [...g.querySelectorAll('[role="tab"]')].map((t) => t.textContent.trim()) : [] };
};
const PALETTE = () => {
  const p = document.querySelector('.palette[role="dialog"]');
  return { open: Boolean(p), query: p?.querySelector('input')?.value ?? null, rows: p ? p.querySelectorAll('[role="option"]').length : 0 };
};
const SHEET = () => {
  const s = document.querySelector('.settings-sheet[role="dialog"]');
  return { open: Boolean(s), at: s?.querySelector('[aria-current="true"], [aria-current="page"], [aria-selected="true"]')?.textContent.trim() ?? null, title: s?.querySelector('#settings-title')?.textContent.trim() ?? null };
};
// (each check is handed to the page whole: it may call nothing of this module)
const guideOpen = () => {
  const g = document.querySelector('#guide-panel, .guide-panel');
  return Boolean(g && g.getClientRects().length);
};
const paletteOpen = () => Boolean(document.querySelector('.palette[role="dialog"]'));
const sheetOpen = () => Boolean(document.querySelector('.settings-sheet[role="dialog"]'));
const guideTabIs = (n) => document.querySelector('#guide-panel [role="tab"][aria-selected="true"], .guide-panel [role="tab"][aria-selected="true"]')?.textContent.trim() === n;
const TOAST = () => [...document.querySelectorAll('.toast, .hud-toast')].filter((t) => t.getClientRects().length).map((t) => ({ cls: t.className.slice(0, 40), text: t.innerText.replace(/\s+/g, ' ').trim().slice(0, 120), action: Boolean(t.querySelector('button, a')) }));

// a key pressed, and what became of it: whether any listener took it (defaultPrevented) and what opened
// (`wait`: how long the page has to open it; a lazy file, the palette’s, can take many seconds in software GL)
async function probe(ctx, page, press, opened, wait = 30000) {
  await page.evaluate(() => {
    window.__guxKeys = [];
    const log = (phase) => (e) => window.__guxKeys.push({ phase, key: e.key, ctrl: e.ctrlKey, prevented: e.defaultPrevented, target: e.target?.tagName?.toLowerCase() + (e.target?.className && typeof e.target.className === 'string' ? `.${e.target.className.split(' ')[0]}` : '') });
    // (every keydown of the press, the modifier’s and the key’s, on the window’s way in and its way out)
    window.__guxKeyOff?.();
    const first = log('first');
    const last = log('last');
    window.addEventListener('keydown', first, { capture: true });
    window.addEventListener('keydown', last);
    window.__guxKeyOff = () => {
      window.removeEventListener('keydown', first, { capture: true });
      window.removeEventListener('keydown', last);
    };
  });
  const t0 = Date.now();
  await press();
  await page.evaluate(() => window.__guxKeyOff?.());
  const did = await ctx.until(opened, null, wait);
  const ms = Date.now() - t0;
  const keys = await page.evaluate(() => ({ seen: window.__guxKeys, modal: [...document.querySelectorAll('[aria-modal="true"]')].map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}${e.getClientRects().length ? '' : ' (not drawn)'}`), menu: 'menu' in document.documentElement.dataset, touring: document.documentElement.dataset.touring ?? null, focus: document.activeElement?.tagName.toLowerCase() }));
  return { did, ms, ...keys };
}

export async function run(ctx) {
  const hands = ctx.hands;
  // ── on the universe map, in quiet flight ──
  let page = await ctx.open('#/universe', { wait: READY });
  await ctx.settle(2500);
  const q = await probe(ctx, page, () => page.keyboard.press('Shift+Slash'), guideOpen);
  ctx.note(`on the map in quiet flight, ? ${q.did ? `opened the guide after ${q.ms} ms` : 'opened nothing in 30 s'}: the window saw ${JSON.stringify(q.seen)}; modal elements in the page: ${JSON.stringify(q.modal)}; data-menu ${q.menu}; touring ${q.touring}; focus on ${q.focus}`);
  if (!q.did && hands !== 'touch') {
    // the corner’s ? button, the guide’s other way in
    const tapped = await page.evaluate(() => {
      const b = document.querySelector('.guide-btn');
      if (!b || !b.getClientRects().length) return false;
      b.click();
      return true;
    });
    ctx.note(`the corner’s ? button ${tapped ? 'was there and was pressed' : 'was not on the map'}; the guide ${(await ctx.until(() => Boolean(document.querySelector('#guide-panel, .guide-panel')), null, 4000)) ? 'opened' : 'did not open'}`);
  }
  if (await page.evaluate(guideOpen)) await guideTabs(ctx, page, 'map');
  else ['site', 'page', 'checklist'].forEach((t) => ctx.absent(`guide-map-${t}`, 'the guide did not open on the map by ? or its corner button'));
  await shut(page);
  const k = await probe(ctx, page, () => page.keyboard.press('Control+KeyK'), paletteOpen);
  ctx.note(`on the map in quiet flight, Ctrl+K ${k.did ? `opened the palette after ${k.ms} ms (wall clock, software GL)` : 'opened nothing in 30 s'}: the window saw ${JSON.stringify(k.seen)} (PaletteHost listens on the window’s bubble, so a key a listener stopped earlier never reaches it); modal elements: ${JSON.stringify(k.modal)}`);
  if (k.did) await paletteStates(ctx, page, 'map');
  else ['empty', 'query'].forEach((t) => ctx.absent(`palette-map-${t}`, 'Ctrl+K opened nothing on the map in quiet flight'));
  await shut(page);
  // the corner panel FlightSettings.jsx, where it still shows
  const fs = await page.evaluate(() => Boolean([...document.querySelectorAll('.flight-settings, [class*="flight-settings"]')].find((e) => e.getClientRects().length)));
  if (fs) await ctx.shot('flight-settings', () => ({ shown: true }));
  else ctx.absent('flight-settings', 'no .flight-settings drawn on the map in quiet flight (the menu’s Settings tab has taken its place: UniverseMap.jsx and GalaxyView.jsx still import it)');

  // ── on foot: landed on Earth beside the ship, as scripts/door-check.mjs lands (the ship put by the planet, then
  // startFoot), waited for till the crew are out (foot.debug.me) ──
  const foot = await page.evaluate(async () => {
    try {
      const d = window.__universeDebug;
      // (a hand-made world with a ground to walk, as scripts/flight-world-pad-check.mjs lands on)
      const p = ['middleearth', 'potter', 'earth'].map((id) => d.planets.find((x) => x.id === id)).find(Boolean) ?? d.planets[0];
      const c = p.group.position;
      d.state.ship = { ...d.state.ship, x: c.x + p.radius * 1.25, y: c.y + p.radius * 0.3, z: c.z + p.radius * 0.25, speed: 0, vy: 0 };
      await new Promise((r) => setTimeout(r, 2000));
      return Boolean(await d.startFoot({ id: p.id }));
    } catch (e) {
      return String(e?.message ?? e).slice(0, 120);
    }
  });
  if (foot === true && (await ctx.until(() => Boolean(window.__universeDebug?.foot?.debug?.me), null, 400000))) {
    await ctx.settle(2000);
    const f = await probe(ctx, page, () => page.keyboard.press('Shift+Slash'), guideOpen);
    if (f.did) await guideTabs(ctx, page, 'foot');
    else ['site', 'page', 'checklist'].forEach((t) => ctx.absent(`guide-foot-${t}`, `? on foot opened nothing (the window saw ${JSON.stringify(f.seen)}; modal: ${JSON.stringify(f.modal)})`));
  } else ['site', 'page', 'checklist'].forEach((t) => ctx.absent(`guide-foot-${t}`, `on foot was not reached by __universeDebug.startFoot() (${foot})`));
  await ctx.closeAll();

  // ── a Classic page: the settings sheet by the header’s gear, the guide, the palette, a toast ──
  page = await ctx.open('#/home', { store: { 'tp-start': '"home"' }, wait: () => Boolean(document.querySelector('.settings-gear')) });
  await ctx.settle(1500);
  if (ctx.want('settings-home-')) {
    await page.click('.settings-gear');
    if (await ctx.until(sheetOpen, null, 8000)) {
      for (const id of SETTINGS) {
        const state = `settings-home-${id}`;
        const went = await page.evaluate((i) => {
          const s = document.querySelector('.settings-sheet');
          const b = s?.querySelector(`[data-section="${i}"], a[href$="#${i}"], [aria-controls$="${i}"]`) ?? s?.querySelector(`#settings-${i}, #${i}, [id$="-${i}"]`);
          if (!b) return false;
          b.tagName === 'BUTTON' || b.tagName === 'A' ? b.click() : b.scrollIntoView({ block: 'start' });
          return true;
        }, id);
        if (!went) {
          ctx.absent(state, `the settings sheet has nothing for the section ${id} (no button, link or heading by its id)`);
          continue;
        }
        await ctx.settle(600);
        await ctx.shot(state, SHEET);
      }
    } else ctx.absent('settings-home-general', 'the header’s gear did not open the settings sheet within 8 s');
    await shut(page);
  }
  const g = await probe(ctx, page, () => page.keyboard.press('Shift+Slash'), guideOpen);
  if (g.did) await guideTabs(ctx, page, 'classic');
  else ['site', 'page', 'checklist'].forEach((t) => ctx.absent(`guide-classic-${t}`, `? on a Classic page opened nothing (the window saw ${JSON.stringify(g.seen)})`));
  await shut(page);
  const p = await probe(ctx, page, () => page.keyboard.press('Control+KeyK'), paletteOpen);
  if (p.did) {
    await paletteStates(ctx, page, 'classic');
    // the settings from the palette
    await page.fill('.palette input', 'settings');
    await ctx.settle(400);
    await page.keyboard.press('Enter');
    if (await ctx.until(sheetOpen, null, 6000)) {
      await ctx.settle(600);
      await ctx.shot('settings-palette', SHEET);
    } else ctx.absent('settings-palette', 'Settings picked in the palette did not open the sheet within 6 s');
    await shut(page);
  } else ['empty', 'query'].forEach((t) => ctx.absent(`palette-classic-${t}`, `Ctrl+K on a Classic page opened nothing (the window saw ${JSON.stringify(p.seen)})`));
  // a toast: the palette’s first opening is an achievement (CommandPalette.jsx’s unlock('palette')), told once the
  // palette is shut (a toast waits while something modal is up)
  await ctx.settle(500);
  const t = await ctx.until(() => [...document.querySelectorAll('.toast')].some((e) => e.getClientRects().length), null, 6000);
  if (t) await ctx.shot('toast-achievement', TOAST);
  else ctx.absent('toast-achievement', 'no toast came after the palette’s first opening and shutting within 6 s');
  ctx.absent('toast-action', 'a toast with an action is the graphics note (WorldGate.jsx), told on a device the world gate judges slow; software GL here is judged so only behind tp-gl-anyway, which the run sets: left to sheet 3’s gate run');
  await ctx.closeAll();

  // a toast coming and going, as a strip: the palette opened and shut on a fresh page, its achievement’s toast
  if (ctx.want('motion-toast')) {
    for (const reduced of [false, true]) {
      page = await ctx.open('#/home', { store: { 'tp-start': '"home"' }, reduced, wait: () => Boolean(document.querySelector('.settings-gear')) });
      await ctx.settle(1500);
      await page.keyboard.press('Control+KeyK');
      if (!(await ctx.until(paletteOpen, null, 6000))) {
        ctx.absent('motion-toast', 'Ctrl+K opened nothing, so no toast');
        await ctx.closeAll();
        break;
      }
      await ctx.settle(400);
      await ctx.strip('motion-toast', () => page.keyboard.press('Escape'), { said: TOAST, lasts: 3800, reduced });
      await ctx.closeAll();
    }
  }

  // ── a world: Hogwarts, its guide and the palette over it ──
  page = await ctx.open('#/hogwarts', { wait: () => Boolean(document.querySelector('.hogwarts-stage[data-gl="on"] > .world-canvas')) }).catch(() => null);
  if (!page) {
    ['site', 'page', 'checklist'].forEach((x) => ctx.absent(`guide-world-${x}`, 'Hogwarts did not draw within the wait'));
    return;
  }
  await ctx.settle(3000);
  const w = await probe(ctx, page, () => page.keyboard.press('Shift+Slash'), guideOpen);
  if (w.did) await guideTabs(ctx, page, 'world');
  else ['site', 'page', 'checklist'].forEach((x) => ctx.absent(`guide-world-${x}`, `? in Hogwarts opened nothing (the window saw ${JSON.stringify(w.seen)}; modal: ${JSON.stringify(w.modal)})`));
  await shut(page);
  const wp = await probe(ctx, page, () => page.keyboard.press('Control+KeyK'), paletteOpen);
  if (wp.did) await paletteStates(ctx, page, 'world');
  else ['empty', 'query'].forEach((x) => ctx.absent(`palette-world-${x}`, `Ctrl+K in Hogwarts opened nothing (the window saw ${JSON.stringify(wp.seen)})`));
  await ctx.closeAll();
}

// each of the guide’s tabs, by its own button
async function guideTabs(ctx, page, where) {
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#guide-panel [role="tab"], .guide-panel [role="tab"]')].map((t) => t.textContent.trim()));
  for (const [i, name] of tabs.entries()) {
    const state = `guide-${where}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || i}`;
    if (!ctx.want(state)) continue;
    await page.evaluate((j) => document.querySelectorAll('#guide-panel [role="tab"], .guide-panel [role="tab"]')[j]?.click(), i);
    if (!(await ctx.until(guideTabIs, name, 4000))) ctx.note(`the guide’s tab ${name} (${where}) was pressed and did not say it was selected`);
    await ctx.settle(500);
    await ctx.shot(state, GUIDE);
  }
}

// the palette empty, then with a query
async function paletteStates(ctx, page, where) {
  await ctx.settle(500);
  await ctx.shot(`palette-${where}-empty`, PALETTE);
  // (typed into the field itself: after the picture the page’s focus may not be in it, and keys then go to the page)
  await page.fill('.palette input', 'fly').catch(() => null);
  if (await ctx.until(() => document.querySelector('.palette input')?.value === 'fly', null, 3000)) {
    await ctx.settle(400);
    await ctx.shot(`palette-${where}-query`, PALETTE);
  } else ctx.absent(`palette-${where}-query`, 'what was typed did not reach the palette’s field');
  await page.fill('.palette input', '').catch(() => {});
}

// whatever is open shut, by Escape, till nothing modal is left (at most three)
async function shut(page) {
  for (let i = 0; i < 3; i++) {
    const up = await page.evaluate(() => Boolean(document.querySelector('.palette[role="dialog"], .settings-sheet[role="dialog"], #guide-panel, .guide-panel')));
    if (!up) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
}
