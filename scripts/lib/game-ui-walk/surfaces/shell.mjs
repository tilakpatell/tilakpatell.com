/* global document */
// Surface 2: the shell's sheets over a place: the settings (the Classic header's gear), the guide (`?`, its corner
// button) and the command palette (`Ctrl+K`), each opened by one hand where that hand has a way to it, then walked as
// a dialog: what has focus, Tab round, Esc, the cross. The way to each is found, never assumed: a hand with no way
// to a sheet is a finding of its own, with why where the page says (a modal up, `covered()` in src/lib/useDialog.js).
import { BTN, pressPad } from '../open.mjs';
import { capsIn, controlsIn, focused } from '../probe.mjs';
import { capFits, hitFindings, readingOrder, reachSummary } from '../rules.mjs';
import { padReach } from './esc-menu.mjs';

export const SHEETS = {
  guide: { sel: '#guide-panel', words: 'the guide', key: '?', corner: '[data-tour="guide"], .guide-fab, button[aria-label^="Guide"]' },
  palette: { sel: '.palette[role="dialog"]', words: 'the command palette', key: 'Control+k', corner: 'button[aria-label*="earch"], button[aria-label*="palette"], [data-tour="palette"]' },
  settings: { sel: '.settings-sheet, [role="dialog"][aria-label="Settings"], .settings[role="dialog"]', words: 'the settings', key: null, corner: '.settings-gear, button[aria-label="Settings"]' },
};
const shown = (sel) => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length);
// why a key opened nothing: what the page holds that is modal (useDialog.js's covered())
const coveredWhy = () =>
  [...document.querySelectorAll('[aria-modal="true"]')].map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}${el.getClientRects().length ? '' : ' (not drawn)'}`).concat('menu' in document.documentElement.dataset ? ['html[data-menu]'] : []);

async function walkOpen(page, sheet, row, hand, family) {
  // inside: where focus lands, Tab round, the caps, Esc
  const f = await page.evaluate(focused, sheet.sel);
  row('focus', f.inside ? 'ok' : 'finding', `${sheet.words}: opens with focus on “${f.words}”${f.inside ? '' : ' (outside it)'}`);
  const all = await page.evaluate(controlsIn, sheet.sel);
  if (hand === 'keys') {
    const visited = [];
    const boxes = [];
    let leaks = 0;
    for (let k = 0; k < 300; k++) {
      const g = await page.evaluate(focused, sheet.sel);
      if (!g.inside) leaks++;
      if (g.id && visited.includes(g.id) && visited.length > 1) break;
      visited.push(g.id);
      const c = all.find((x) => x.id === g.id);
      if (c) boxes.push({ ...c.box, words: c.words });
      await page.keyboard.press('Tab');
    }
    const s = reachSummary(all.filter((c) => c.tabbable), visited.filter(Boolean));
    row('reach', s.never.length ? 'finding' : 'ok', `${sheet.words}: Tab reaches ${s.reached} of ${s.of}`, s.never.length ? `never: ${s.never.slice(0, 10).join(' · ')}` : '');
    row('focus', leaks ? 'finding' : 'ok', `${sheet.words}: focus ${leaks ? `leaves it ${leaks}× on Tab round` : 'stays inside'}`);
    const ord = readingOrder(boxes);
    row('order', ord.inOrder ? 'ok' : 'finding', `${sheet.words}: ${ord.breaks.length} step(s) out of reading order in ${boxes.length}`, ord.breaks.slice(0, 3).map((b) => `“${b.from.words?.slice(0, 18)}” → “${b.to.words?.slice(0, 18)}”`).join(' · '));
  }
  if (hand === 'pad') {
    const r = padReach(all, f.id);
    row('reach', r.never.length ? 'finding' : 'ok', `${sheet.words}: the D-pad reaches ${r.list.length - r.never.length} of ${r.list.length} (the farthest ${r.most} presses)`, r.never.length ? `never: ${r.never.slice(0, 10).join(' · ')}` : '');
  }
  if (hand === 'touch') {
    const vp = page.viewportSize();
    const on = all.filter((c) => !c.disabled && c.view.bottom > 0 && c.view.top < vp.height);
    const h = hitFindings(on.map((c) => ({ words: c.words, box: c.view })), true);
    row('touch', h.under.length ? 'finding' : 'ok', `${sheet.words}: ${h.under.length} of ${on.length} hit areas under 44 px`, h.under.slice(0, 8).map((u) => `“${u.words}” ${u.width}×${u.height}`).join(' · '));
    if (h.close.length) row('touch', 'finding', `${sheet.words}: ${h.close.length} pair(s) closer than 8 px`, h.close.slice(0, 4).map((c) => `“${c.a}”/“${c.b}” ${c.gap}px`).join(' · '));
  }
  const caps = await page.evaluate(capsIn, sheet.sel);
  const bad = caps.map((c) => ({ c, f: capFits(c.text, hand, family) })).filter((x) => !x.f.fits);
  row('caps', bad.length ? 'finding' : 'ok', `${sheet.words}: ${caps.length} caps with ${hand === 'pad' ? `a ${family} pad` : hand}${bad.length ? `, ${bad.length} not the hand's: ${[...new Set(bad.map((x) => x.c.text))].slice(0, 12).join(' ')}` : ''}`);
  // the way out by the hand
  if (hand === 'keys') await page.keyboard.press('Escape');
  if (hand === 'pad') await pressPad(page, BTN.b, (s) => ![...document.querySelectorAll(s)].some((el) => el.getClientRects().length), sheet.sel);
  if (hand === 'touch') {
    const x = await page.evaluate((s) => {
      const root = document.querySelector(s);
      const b = [...(root?.querySelectorAll('button') ?? [])].find((el) => /close|done|back/i.test(el.getAttribute('aria-label') || el.textContent));
      const r = b?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, words: (b.getAttribute('aria-label') || b.textContent).trim() } : null;
    }, sheet.sel);
    if (x) await page.touchscreen.tap(x.x, x.y);
    row('back', x ? 'ok' : 'finding', `${sheet.words}: ${x ? `a way out to tap, “${x.words}”` : 'no visible way out to tap'}`);
  }
  await page.waitForTimeout(600);
  const still = await page.evaluate(shown, sheet.sel);
  row('back', still ? 'finding' : 'ok', `${sheet.words}: ${hand === 'keys' ? 'Esc' : hand === 'pad' ? 'B' : 'the tap'} ${still ? 'leaves it open: a dead end by this hand' : 'shuts it'}`);
}

// one sheet on one place by one hand: find the hand's way to it, open it, walk it
export async function sheetWalk(page, ctx, name, { hand, family = 'generic' }) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  const sheet = SHEETS[name];
  let opened = false;
  if (hand === 'keys' && sheet.key) {
    await page.keyboard.press(sheet.key);
    opened = await page.waitForFunction(shown, sheet.sel, { timeout: 4000, polling: 50 }).then(() => true, () => false);
    if (!opened) {
      const why = await page.evaluate(coveredWhy);
      row('open', 'finding', `${sheet.words}: ${sheet.key.replace('Control+k', 'Ctrl+K')} opens nothing${why.length ? `; the page holds ${why.join(', ')} as modal` : ''}`);
    } else row('open', 'ok', `${sheet.words}: ${sheet.key.replace('Control+k', 'Ctrl+K')}, one press`);
  }
  if (!opened) {
    // a control on the page that opens it: reached by this hand?
    const corner = await page.evaluate((q) => {
      document.querySelectorAll('[data-walk-corner]').forEach((e) => delete e.dataset.walkCorner);
      const el = [...document.querySelectorAll(q)].find((e) => e.getClientRects().length);
      if (!el) return null;
      el.dataset.walkCorner = '1';
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, words: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40), tab: el.tabIndex >= 0 };
    }, sheet.corner);
    try {
      if (!corner) row('open', hand === 'keys' && sheet.key ? 'finding' : 'finding', `${sheet.words}: no control on the page opens it for ${hand}`);
      else if (hand === 'touch') {
        row('touch', Math.min(corner.w, corner.h) >= 44 ? 'ok' : 'finding', `${sheet.words}: its button “${corner.words}” is ${Math.round(corner.w)} × ${Math.round(corner.h)} px`);
        await page.touchscreen.tap(corner.x, corner.y);
        opened = await page.waitForFunction(shown, sheet.sel, { timeout: 6000, polling: 50 }).then(() => true, () => false);
        row('open', opened ? 'ok' : 'finding', `${sheet.words}: a tap on “${corner.words}” ${opened ? 'opens it' : 'opens nothing'}`);
      } else if (hand === 'pad') {
        const all = await page.evaluate(controlsIn, null);
        const target = all.find((c) => c.words === corner.words);
        const from = (await page.evaluate(focused, null)).id;
        const r = target ? padReach(all, from) : null;
        const i = r ? r.list.findIndex((c) => c.id === target.id) : -1;
        const reached = r && i >= 0 && r.dist.has(i);
        row('open', reached ? 'ok' : 'finding', `${sheet.words}: by a controller, “${corner.words}” ${reached ? `is ${r.dist.get(i)} D-pad presses away (if the page gives the pad its focus)` : 'is not reached by the D-pad'}`);
        if (reached) {
          await page.evaluate(() => document.querySelector('[data-walk-corner]')?.focus());
          await pressPad(page, BTN.a, (s) => [...document.querySelectorAll(s)].some((el) => el.getClientRects().length), sheet.sel, 4000);
          opened = await page.evaluate(shown, sheet.sel);
          row('open', opened ? 'ok' : 'finding', `${sheet.words}: A on it ${opened ? 'opens it' : 'opens nothing'}`);
        }
      } else if (hand === 'keys') {
        let k = 0;
        await page.evaluate(() => document.activeElement?.blur?.());
        for (; k < 80 && !(await page.evaluate(() => Boolean(document.activeElement?.dataset?.walkCorner))); k++) await page.keyboard.press('Tab');
        const on = await page.evaluate(() => Boolean(document.activeElement?.dataset?.walkCorner));
        row('open', on ? 'ok' : 'finding', `${sheet.words}: “${corner.words}” ${on ? `is ${k} Tab presses from the top` : 'is not reached by Tab'}`);
        if (on) {
          await page.keyboard.press('Enter');
          opened = await page.waitForFunction(shown, sheet.sel, { timeout: 6000, polling: 50 }).then(() => true, () => false);
        }
      }
    } finally {
      await page.evaluate(() => document.querySelectorAll('[data-walk-corner]').forEach((el) => delete el.dataset.walkCorner));
    }
  }
  if (opened) await walkOpen(page, sheet, row, hand === 'touch' ? 'touch' : hand === 'keys' ? 'keys' : 'pad', family);
  return { rows };
}
