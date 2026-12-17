/* global window, document */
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
      const s = await press(page);
      steps.push(`press ${k}: ${s.menu ? 'the menu opens' : s.locked ? 'still held' : 'nothing shown'}${s.ate.length ? ` · eaten by ${s.ate.join(', ')}` : ' · no listener took it'}`);
      opened = s.menu;
    }
    const n = steps.length + (held && !locked ? 0 : 0);
    row('open', opened && n === 1 ? 'ok' : 'finding', `${how}: ${opened ? `${n} press${n > 1 ? 'es' : ''} of Esc to an open menu` : 'Esc never opened the menu in 4 presses'}`, steps.join(' ‖ '));
    if (!opened) continue;
    // back in the game: Esc shuts the menu; is the pointer held again, or is a click wanted
    const s = await press(page);
    const back = !s.menu;
    row('back', back ? (held && !s.locked ? 'finding' : 'ok') : 'finding', `${how}: Esc ${back ? 'shuts the menu' : 'leaves the menu open'}${held ? (s.locked ? ', the pointer held again' : '; the pointer is not held again: a click on the picture is a second step back into the game') : ''}`, s.ate.length ? `eaten by ${s.ate.join(', ')}` : 'no listener took it');
  }
  return { rows };
}
