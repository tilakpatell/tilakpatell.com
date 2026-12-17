/* global window, document, Document */
// Esc where the pointer is held: on foot, with the pointer locked (a click on the picture) and with it free, how many
// presses of Esc to an open menu, how many to be back in the game, and which code eats each press. The page's
// keydown listeners are wrapped before any code runs (`spyEscape`), so each Escape says which listener took it (called
// preventDefault, stopPropagation or stopImmediatePropagation), by the file and line it was added from (the dev
// server serves the sources as they are). The browser's own part (a locked pointer let go on Esc, the key then
// given to no page: the Pointer Lock spec, 5.1) is said as the browser's, not counted to any file.
const MENU = '.hud-pause[role="dialog"]';

// put in before the page's own code: every keydown listener wrapped, and a log of what each did to an Escape
export function spyEscape() {
  window.__escLog = [];
  const add = EventTarget.prototype.addEventListener;
  const wrapped = new WeakMap();
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    if (type !== 'keydown' || typeof fn !== 'function') return add.call(this, type, fn, opts);
    const at = (new Error().stack ?? '').split('\n').slice(2).map((l) => l.trim()).find((l) => /\/src\//.test(l)) ?? '?';
    const where = at.replace(/^at\s+/, '').replace(/https?:\/\/[^/]+\//, '').replace(/\?[^:]*/, '');
    const w = function (e) {
      if (e.key !== 'Escape') return fn.call(this, e);
      const before = e.defaultPrevented;
      let stopped = false;
      const sp = e.stopPropagation;
      const sip = e.stopImmediatePropagation;
      e.stopPropagation = function () { stopped = true; return sp.call(this); };
      e.stopImmediatePropagation = function () { stopped = true; return sip.call(this); };
      const r = fn.call(this, e);
      e.stopPropagation = sp;
      e.stopImmediatePropagation = sip;
      if ((!before && e.defaultPrevented) || stopped) window.__escLog.push({ t: Math.round(performance.now()), where, prevented: !before && e.defaultPrevented, stopped });
      return r;
    };
    wrapped.set(fn, w);
    return add.call(this, type, w, opts);
  };
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    return remove.call(this, type, (type === 'keydown' && wrapped.get(fn)) || fn, opts);
  };

}

const state = (page) =>
  page.evaluate((sel) => ({ menu: Boolean(document.querySelector(sel)), locked: Boolean(document.pointerLockElement), lockedOn: document.pointerLockElement?.tagName?.toLowerCase() ?? null }), MENU);

async function press(page) {
  const n = await page.evaluate(() => window.__escLog.length);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  const log = await page.evaluate((k) => window.__escLog.slice(k), n);
  return { ...(await state(page)), ate: log.map((l) => `${l.where}${l.stopped ? ' (stopped it)' : ''}`) };
}

// the browser's own Esc under pointer lock: the lock ended with no keydown (the native call, not the site's letGo)
async function browserEsc(page) {
  await page.evaluate(() => Document.prototype.exitPointerLock.call(document));
  // (the menu opens from the page's frame in software GL, about a second later: up to 5 s, before the next press)
  await page.waitForSelector(MENU, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { ...(await state(page)), ate: ["the browser's (the pointer let go; no page code hears the key)"] };
}

// lock the pointer as a player does, a click in the middle of the picture; false where this browser will not lock
async function lock(page) {
  const vp = page.viewportSize();
  await page.mouse.click(vp.width / 2, vp.height / 2);
  return page.waitForFunction(() => Boolean(document.pointerLockElement), null, { timeout: 4000, polling: 50 }).then(() => true, () => false);
}

export async function escLockWalk(page, ctx) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  for (const held of [true, false]) {
    const how = held ? 'the pointer held' : 'the pointer free';
    let locked = false;
    if (held) {
      locked = await lock(page);
      if (!locked) {
        row('open', 'absent', `${how}: this browser did not lock the pointer on a click (headless): the browser's first Esc, which only lets the pointer go, is not measured here`);
      }
    } else {
      await page.evaluate(() => document.exitPointerLock?.());
      await page.waitForTimeout(400);
    }
    // to an open menu
    const steps = [];
    let opened = false;
    for (let k = 1; k <= 4 && !opened; k++) {
      // (press 1 with the pointer held is the browser's: it lets the pointer go and gives no page the key. Playwright's
      // Escape goes past that, so the lock is ended from the page instead, by the browser's own call, not the site's)
      const s = held && locked && k === 1 ? await browserEsc(page) : await press(page);
      steps.push(`press ${k}: ${s.menu ? 'the menu opens' : s.locked ? 'still held' : 'nothing shown'}${s.ate.length ? ` · eaten by ${s.ate.join(', ')}` : ' · no listener took it'}`);
      opened = s.menu;
    }
    const n = steps.length + (held && !locked ? 0 : 0);
    row('open', opened && n === 1 ? 'ok' : 'finding', `${how}: ${opened ? `${n} press${n > 1 ? 'es' : ''} of Esc to an open menu` : 'Esc never opened the menu in 4 presses'}`, steps.join(' ‖ '));
    if (!opened) continue;
    // back in the game by a click on the way back: the browser lets a click ask for the pointer (the way through)
    if (held && locked) {
      await page.click('.hud-pause-resume');
      await page.waitForTimeout(900);
      const c = await state(page);
      row('back', !c.menu && c.locked ? 'ok' : 'finding', `${how}: a click on the way back ${c.menu ? 'leaves the menu open' : 'shuts the menu'}${c.locked ? ', the pointer held again' : '; the pointer is not held again'}`);
      // and again to the menu, for Esc's way back
      await page.waitForTimeout(1400); // (past the browser's cool-down after a release)
      if (!c.locked) await lock(page);
      await browserEsc(page);
      if (!(await state(page)).menu) continue;
    }
    // back in the game: Esc shuts the menu; is the pointer held again, or is a click wanted (a browser refuses Esc's ask)
    const s = await press(page);
    const back = !s.menu;
    row('back', back ? (held && !s.locked ? 'finding' : 'ok') : 'finding', `${how}: Esc ${back ? 'shuts the menu' : 'leaves the menu open'}${held ? (s.locked ? ', the pointer held again' : '; the pointer is not held again: a click on the picture is a second step back into the game') : ''}`, s.ate.length ? `eaten by ${s.ate.join(', ')}` : 'no listener took it');
  }
  return { rows };
}

// the command palette over the map, which Esc leaves open (surface 2): which listener eats that Esc, and in how many
// presses it shuts, if it does
export async function escPaletteWalk(page, ctx) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  const PAL = '.palette[role="dialog"]';
  await page.keyboard.press('Control+k');
  const opened = await page.waitForSelector(PAL, { timeout: 30000 }).then(() => true, () => false);
  if (!opened) {
    row('open', 'finding', 'Ctrl+K opened no palette over the map');
    return { rows, failed: 'no palette' };
  }
  for (const tabs of [0, 3]) {
  if (tabs) {
    await page.keyboard.press('Control+k');
    await page.waitForSelector(PAL, { timeout: 30000 }).catch(() => {});
    for (let t = 0; t < tabs; t++) await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
  }
  const steps = [];
  let shut = false;
  for (let k = 1; k <= 3 && !shut; k++) {
    const n = await page.evaluate(() => window.__escLog.length);
    const focus = await page.evaluate(() => document.activeElement?.className?.toString?.().slice(0, 30) ?? '');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    const log = await page.evaluate((i) => window.__escLog.slice(i), n);
    shut = !(await page.evaluate((s) => Boolean(document.querySelector(s)), PAL));
    const menu = await page.evaluate((s) => Boolean(document.querySelector(s)), MENU);
    steps.push(`press ${k} (focus on .${focus}): ${shut ? 'the palette shuts' : 'the palette stays'}${menu ? ', the menu opens under it' : ''}${log.length ? ` · eaten by ${log.map((l) => `${l.where}${l.stopped ? ' (stopped it)' : ''}`).join(', ')}` : ' · no listener took it'}`);
  }
  row('back', shut && steps.length === 1 ? 'ok' : 'finding', `the palette over the map${tabs ? `, after ${tabs} Tab presses` : ', focus in its field'}: ${shut ? `shut by Esc on press ${steps.length}` : 'Esc never shut it in 3 presses'}`, steps.join(' ‖ '));
  if (!shut) await page.evaluate((q) => document.querySelector(q)?.querySelector('button')?.click(), PAL);
  }
  return { rows };
}
