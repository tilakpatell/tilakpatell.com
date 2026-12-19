/* global window, document, requestAnimationFrame */
// Surface 1: the Esc menu (the HUD kit's PauseMenu, FlightMenu.jsx on the map and in the galaxy, GroundMenu.jsx on
// foot), walked by one hand. `open` is how the place opens it by that hand; the rest is the menu's own. Each step
// gives rows (rules.mjs judges, the runner writes): open, reach, order, focus, confirm, back, tabs, kept, caps,
// touch, words.
import { BTN, pressPad, stick } from '../open.mjs';
import { capsIn, controlsIn, focused, menuNow } from '../probe.mjs';
import { backLevel, capFits, focusVisible, hitFindings, keptState, readingOrder, reachSummary } from '../rules.mjs';
import { shootBox, shootClip } from '../shots.mjs';
import { nextFocus } from '../../../../src/components/games/padFocusNavigation.js';

const DLG = '.hud-pause[role="dialog"]';
const isOpen = () => Boolean(document.querySelector('.hud-pause[role="dialog"]'));
const isShut = () => !document.querySelector('.hud-pause[role="dialog"]');
const now = (page) => page.evaluate(menuNow);
const ready = (page, most = 20000) => page.waitForFunction(() => {
  const body = document.querySelector('.hud-pause-body');
  return Boolean(body?.children.length) && !/One moment…|Unrolling the chart…|Loading…/.test(body.textContent);
}, null, { timeout: most, polling: 25 }).then(() => true, () => false);
const depthOf = (m) => (!m.open ? 0 : m.page && m.page !== 'Overview' ? 2 : 1);

// the time from a press until the menu's body is there and usable, on the page's own clock, and whether a loading
// line showed in between
async function timeTill(page, press, seen, arg = null) {
  await page.evaluate(() => {
    window.__walkT0 = performance.now();
    window.__walkLoading = 0;
    window.__walkLoadingSeen = false;
    const tick = () => {
      if (/One moment…|Unrolling the chart…/.test(document.querySelector('.hud-pause-body')?.textContent ?? '')) {
        if (!window.__walkLoadingSeen) window.__walkLoading = performance.now();
        window.__walkLoadingSeen = true;
      }
      if (performance.now() - window.__walkT0 < 20000 && !window.__walkStop) requestAnimationFrame(tick);
    };
    window.__walkStop = false;
    requestAnimationFrame(tick);
  });
  const presses = await press();
  const got = await page.waitForFunction(seen, arg, { timeout: 45000, polling: 25 }).then(() => true, () => false);
  const body = got && (await ready(page));
  const t = await page.evaluate(() => {
    window.__walkStop = true;
    return { ms: Math.round(performance.now() - window.__walkT0), loading: window.__walkLoadingSeen };
  });
  return { presses, got, body, ...t };
}

// ── keys ──
async function tabWalk(page, { limit = 400, sample = 6, back = false } = {}) {
  await page.waitForTimeout(300); // (the panel's rise and a tab's fade done before the first shot)
  const visited = [];
  const boxes = [];
  const leaks = [];
  const vis = [];
  let sampled = 0;
  for (let k = 0; k < limit; k++) {
    const f = await page.evaluate(focused, DLG);
    if (!f.inside) leaks.push(f.words);
    if (f.id && visited.includes(f.id) && visited.length > 1) break;
    visited.push(f.id);
    const c = (await page.evaluate(controlsIn, DLG)).find((x) => x.id === f.id);
    if (c) boxes.push({ ...c.box, words: c.words });
    if (c && sampled < sample && !back) {
      const on = await shootBox(page, f.id);
      await page.keyboard.press('Tab');
      if (on) {
        const off = await shootClip(page, on.clip).catch(() => null);
        await page.waitForTimeout(80);
        const off2 = await shootClip(page, on.clip).catch(() => null);
        if (off && off2) vis.push({ words: f.words, ...focusVisible({ off, off2, on: on.img }) });
      }
      sampled++;
      continue;
    }
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  return { visited, boxes, leaks, vis };
}

export async function keysWalk(page, ctx) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  // open
  const o = await timeTill(page, async () => {
    await page.keyboard.press('Escape');
    if (await page.waitForFunction(isOpen, null, { timeout: 4000, polling: 50 }).then(() => true, () => false)) return 1;
    await page.keyboard.press('Escape');
    return 2;
  }, isOpen);
  row('open', o.got && o.presses === 1 ? 'ok' : 'finding', `Esc; ${o.presses} press${o.presses > 1 ? 'es' : ''}; ${o.ms} ms to a usable body${o.loading ? ' (a loading line first)' : ''}`);
  if (!o.got) return { rows, failed: 'the menu did not open by Esc' };
  const first = await page.evaluate(focused, DLG);
  row('focus', first.inside ? 'ok' : 'finding', `opens with focus on “${first.words}”${first.inside ? '' : ' (outside the menu)'}`);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.hud-pause [role="tab"][data-tab]')].map((t) => ({ id: t.dataset.tab, words: t.getAttribute('aria-label') })));
  // each tab by its number key, timed, then walked by Tab
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i];
    const sw = await timeTill(page, async () => (await page.keyboard.press(String(i + 1)), 1), (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab === id, t.id);
    row('tabs', sw.got ? 'ok' : 'finding', `${t.words}: key ${i + 1} → ${sw.got ? 'there' : 'nothing'}; ${sw.ms} ms to a usable body${sw.loading ? ' (“One moment…” or “Unrolling the chart…” first)' : ''}`, `tab:${t.id}`);
    await page.waitForTimeout(400);
    const all = await page.evaluate(controlsIn, DLG);
    const tabbable = all.filter((c) => c.tabbable);
    const w = await tabWalk(page);
    const s = reachSummary(tabbable, w.visited.filter(Boolean));
    row('reach', s.never.length ? 'finding' : 'ok', `${t.words}: Tab reaches ${s.reached} of ${s.of} tabbable controls (${all.length} drawn)`, s.never.length ? `never: ${s.never.slice(0, 12).join(' · ')}` : '');
    const untab = all.filter((c) => !c.tabbable && !c.disabled && c.role !== 'tab');
    if (untab.length) row('reach', 'finding', `${t.words}: ${untab.length} control(s) drawn that Tab skips (tabindex −1)`, untab.slice(0, 8).map((c) => c.words).join(' · '));
    const ord = readingOrder(w.boxes);
    row('order', ord.inOrder ? 'ok' : 'finding', `${t.words}: ${ord.breaks.length} step(s) out of reading order in ${w.boxes.length}`, ord.breaks.slice(0, 4).map((b) => `#${b.at} “${b.from.words?.slice(0, 20)}” → “${b.to.words?.slice(0, 20)}”`).join(' · '));
    row('focus', w.leaks.length ? 'finding' : 'ok', `${t.words}: focus ${w.leaks.length ? `left the menu ${w.leaks.length}× (to ${[...new Set(w.leaks)].slice(0, 3).join(', ')})` : 'stays inside'} on Tab round`);
    for (const v of w.vis) row('focus-visible', v.verdict === 'visible' ? 'ok' : 'finding', `${t.words} › “${v.words}”: ${v.verdict} (changed ${Math.round(v.share * 100)}% of its box, ${v.contrast}:1)`);
    const nonNative = tabbable.filter((c) => !c.native);
    if (nonNative.length) row('confirm', 'finding', `${t.words}: ${nonNative.length} control(s) not a native button: Enter and Space are theirs to answer`, nonNative.slice(0, 6).map((c) => `${c.tag}${c.role ? `[${c.role}]` : ''} “${c.words}”`).join(' · '));
    // back to the tab, as the number key leaves it, for the next
  }
  // arrows along the tabs, round the ends
  await page.keyboard.press('1');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.focus());
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(400);
  const wrapL = (await now(page)).tab;
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const wrapR = (await now(page)).tab;
  row('tabs', wrapL === tabs.at(-1).id && wrapR === tabs[0].id ? 'ok' : 'finding', `from the tabs, ← on the first goes to ${wrapL}, → on the last to ${wrapR}`);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(100);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  row('tabs', 'ok', `off the tabs, → leaves the tab as it was (${(await now(page)).tab}); the number keys and I, O, M change tab anywhere`);
  // the Ship tab's pages: Tab to Crew, Enter; Esc then backs one level or all
  await page.keyboard.press('1');
  await ready(page);
  await page.waitForTimeout(400);
  const pages = await page.evaluate(() => [...document.querySelectorAll('.fm-pages-strip [role="tab"]')].map((p) => p.textContent.trim()));
  row('tabs', pages.length ? 'ok' : 'absent', `the Ship tab's pages: ${pages.join(', ') || 'none drawn'}`);
  let crew = false;
  for (let k = 0; k < 30 && !crew; k++) {
    await page.keyboard.press('Tab');
    crew = await page.evaluate(() => document.activeElement?.matches('.fm-pages-strip [role="tab"]') && document.activeElement.textContent.trim() === 'Crew');
  }
  if (crew) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
    const arrowed = await page.evaluate(() => ({ words: document.activeElement?.textContent?.trim(), top: Boolean(document.activeElement?.closest('.hud-pause-tabs')), tab: document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab }));
    row('tabs', arrowed.top ? 'finding' : arrowed.words !== 'Crew' ? 'ok' : 'finding', `on the Ship tab's pages' strip (Crew in focus), → ${arrowed.top ? `changes the menu's own tab, to ${arrowed.tab}, not the page` : arrowed.words !== 'Crew' ? `moves to “${arrowed.words}”` : 'does nothing: the pages are walked by Tab alone'}`);
    if (arrowed.top) {
      await page.keyboard.press('1');
      await ready(page);
      await page.waitForTimeout(400);
    }
    await page.evaluate(() => [...document.querySelectorAll('.fm-pages-strip [role="tab"]')].find((p) => p.textContent.trim() === 'Crew')?.focus());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const before = await now(page);
    await page.evaluate(() => {
      const b = document.querySelector('.hud-pause-body');
      if (b) b.scrollTop = 240;
    });
    await page.waitForTimeout(200);
    const held = await now(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    const after = await now(page);
    const lvl = backLevel(depthOf(before), depthOf(after));
    row('back', lvl === 'one' ? 'ok' : 'finding', `Ship › ${before.page}: Esc goes ${lvl === 'one' ? 'one level back' : lvl === 'all' ? 'out of everything' : lvl} (to ${after.open ? after.page ?? after.tab : 'the game'})`);
    // state kept: shut, open again
    if (after.open) await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    await page.waitForFunction(isOpen, null, { timeout: 5000 }).catch(() => {});
    await ready(page);
    await page.waitForTimeout(500);
    const again = await now(page);
    const lost = keptState({ ...held, focus: held.focus }, again);
    row('kept', lost.length ? 'finding' : 'ok', `shut on Ship › ${held.page} scrolled ${held.scroll} px, opened again: ${lost.length ? `${lost.join(', ')} not kept (${again.tab} › ${again.page}, ${again.scroll} px, focus “${again.focus}”)` : 'all kept'}`);
  } else row('tabs', 'finding', 'the Ship tab’s Crew page is not reached by Tab');
  // a tab's scroll while open: Settings scrolled, Help, Settings again
  await page.keyboard.press('5');
  await ready(page);
  await page.evaluate(() => {
    const b = document.querySelector('.hud-pause-body');
    if (b) b.scrollTop = 300;
  });
  await page.waitForTimeout(200);
  const s1 = await now(page);
  await page.keyboard.press('6');
  await page.waitForTimeout(500);
  await page.keyboard.press('5');
  await page.waitForTimeout(600);
  const s2 = await now(page);
  row('kept', Math.abs(s1.scroll - s2.scroll) <= 2 ? 'ok' : 'finding', `Settings scrolled ${s1.scroll} px, to Help and back: ${s2.scroll} px`);
  // Help: a question opened, then Esc
  await page.keyboard.press('6');
  await ready(page);
  const qs = await page.evaluate(() => {
    const d = [...document.querySelectorAll('.hud-pause .fm-q')];
    const shut = d.find((x) => !x.open);
    shut?.querySelector('summary')?.focus();
    return { n: d.length, open: d.filter((x) => x.open).length, got: Boolean(shut) };
  });
  if (qs.got) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const opened = await page.evaluate(() => document.activeElement?.closest('details')?.open ?? false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const m = await now(page);
    const stillOpen = await page.evaluate(() => [...document.querySelectorAll('.hud-pause .fm-q')].filter((x) => x.open).length);
    row('back', !m.open ? 'finding' : 'ok', `Help › a question opened by Enter (${opened ? 'opened' : 'did not open'}): Esc ${m.open ? `keeps the menu (${stillOpen} question(s) open)` : 'shuts the whole menu, not the question'}`);
    if (!m.open) {
      await page.keyboard.press('Escape');
      await page.waitForFunction(isOpen, null, { timeout: 5000 }).catch(() => {});
    }
  }
  // the caps a keys player is shown, open and shut
  const caps = await page.evaluate(capsIn, DLG);
  await page.keyboard.press('Escape');
  await page.waitForFunction(isShut, null, { timeout: 5000 }).catch(() => {});
  const chip = await page.evaluate(capsIn, '.hud-pause-chip');
  for (const c of [...caps, ...chip.map((x) => ({ ...x, where: `the chip: ${x.where}` }))]) {
    const f = capFits(c.text, 'keys');
    if (!f.fits) row('caps', 'finding', `“${c.text}” at ${c.where}: ${f.why}`);
  }
  row('caps', 'ok', `${caps.length + chip.length} caps shown with the keys in use: ${[...new Set([...caps, ...chip].map((c) => c.text))].join(' ')}`);
  return { rows };
}

// ── a controller ──
// The site's own walk over the menu's controls (padFocusNavigation.js's nextFocus, PadNavigation.jsx's filter), from
// `from`: every control it can reach by the D-pad, and the presses to each
export function padReach(controls, fromId) {
  const list = controls.filter((c) => c.pad);
  const boxes = list.map((c) => c.box);
  const start = Math.max(0, list.findIndex((c) => c.id === fromId));
  const dist = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const i = queue.shift();
    for (const dir of ['up', 'down', 'left', 'right']) {
      const j = nextFocus(boxes, i, dir);
      if (j >= 0 && !dist.has(j)) {
        dist.set(j, dist.get(i) + 1);
        queue.push(j);
      }
    }
  }
  return { list, dist, never: list.filter((_, i) => !dist.has(i)).map((c) => c.words), most: Math.max(...dist.values()) };
}

export async function padWalk(page, ctx, family) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  // the pad stirred once first, so the page knows a pad is in the hand (as a player picks it up)
  await stick(page, [0, 0.6, 0, 0], 300);
  const o = await timeTill(page, () => pressPad(page, BTN.start, isOpen, null, 5000), isOpen);
  row('open', o.got && o.presses === 1 ? 'ok' : 'finding', `Start; ${o.presses ? `${o.presses} press${o.presses > 1 ? 'es' : ''}` : 'not heard'}; ${o.ms} ms to a usable body`);
  if (!o.got) return { rows, failed: 'the menu did not open by Start' };
  const first = await page.evaluate(focused, DLG);
  row('focus', first.inside ? 'ok' : 'finding', `opens with focus on “${first.words}”`);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.hud-pause [role="tab"][data-tab]')].map((t) => ({ id: t.dataset.tab, words: t.getAttribute('aria-label') })));
  const tabNow = () => page.evaluate(() => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab);
  // LB round the first, RB round the last
  await pressPad(page, BTN.lb, (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab !== id, tabs[0].id);
  const lbWrap = await tabNow();
  await pressPad(page, BTN.rb, (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab !== id, lbWrap);
  const rbWrap = await tabNow();
  row('tabs', lbWrap === tabs.at(-1).id && rbWrap === tabs[0].id ? 'ok' : 'finding', `LB on the first tab → ${lbWrap}; RB on the last → ${rbWrap}`);
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i];
    if (i > 0) {
      const sw = await timeTill(page, () => pressPad(page, BTN.rb, (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab === id, t.id), (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab === id, t.id);
      row('tabs', sw.got && sw.presses === 1 ? 'ok' : 'finding', `${t.words}: RB → ${sw.got ? 'there' : 'nothing'}${sw.presses > 1 ? ' on the second press' : ''}; ${sw.ms} ms to a usable body${sw.loading ? ' (a loading line first)' : ''}`);
    }
    await page.waitForTimeout(400);
    const all = await page.evaluate(controlsIn, DLG);
    const from = (await page.evaluate(focused, DLG)).id;
    const r = padReach(all, from);
    row('reach', r.never.length ? 'finding' : 'ok', `${t.words}: the D-pad reaches ${r.list.length - r.never.length} of ${r.list.length} controls (the site's walk on the page's boxes; the farthest ${r.most} presses)`, r.never.length ? `never: ${r.never.slice(0, 12).join(' · ')}` : '');
    const aims = all.filter((c) => c.aim);
    if (t.id === 'map') row('reach', aims.length ? 'ok' : 'finding', `Map: ${aims.length ? `${aims.length} control(s) the right stick aims (data-pad-aim)` : 'nothing on the tab takes the right stick: the chart cannot be panned or zoomed by a controller'}`);
    // live: the D-pad down, the first presses, checked against the walk and for a ring
    const live = [];
    const boxes = [];
    let ringless = 0;
    let lost = 0;
    for (let k = 0; k < 10; k++) {
      const f = await page.evaluate(focused, DLG);
      const c = all.find((x) => x.id === f.id);
      if (c) boxes.push(c.box);
      live.push(f.words);
      if (!f.ring) ringless++;
      // (moved: another element has focus, known by its mark, so two controls with the same words are told apart)
      const moved = await pressPad(page, BTN.down, (id) => (document.activeElement?.dataset?.walk ?? null) !== id, f.id, 1500);
      if (!moved) {
        lost++;
        break;
      }
    }
    const ord = readingOrder(boxes);
    row('order', ord.inOrder ? 'ok' : 'finding', `${t.words}: ↓ ${live.length - 1}× walks ${live.slice(0, 6).map((w) => `“${w.slice(0, 18)}”`).join(' › ')}${live.length > 6 ? ' …' : ''}${lost ? ' (then stops)' : ''}`);
    if (ringless) row('focus-visible', 'finding', `${t.words}: ${ringless} of ${live.length} stops show no outline while the pad walks`);
  }
  // A and B on the Ship tab's pages
  await pressPad(page, BTN.rb, (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab === id, tabs[0].id);
  await page.waitForTimeout(500);
  const crewAt = await page.evaluate(() => {
    const c = [...document.querySelectorAll('.fm-pages-strip [role="tab"]')].find((p) => p.textContent.trim() === 'Crew');
    c?.focus();
    return Boolean(c);
  });
  if (crewAt) {
    await pressPad(page, BTN.a, () => document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() === 'Crew');
    const before = await now(page);
    await pressPad(page, BTN.b, (p) => document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() !== p || !document.querySelector('.hud-pause[role="dialog"]'), before.page);
    const after = await now(page);
    const lvl = backLevel(depthOf(before), depthOf(after));
    row('back', lvl === 'one' ? 'ok' : 'finding', `Ship › ${before.page} (A on Crew): B goes ${lvl === 'one' ? 'one level back' : lvl} (to ${after.open ? after.page : 'the game'})`);
    const b2 = await pressPad(page, BTN.b, isShut);
    row('back', b2 ? 'ok' : 'finding', `on the overview, B ${b2 ? 'shuts the menu' : 'does nothing'}`);
  }
  // the caps a pad player is shown, shut and open
  const chip = await page.evaluate(capsIn, '.hud-pause-chip');
  await pressPad(page, BTN.start, isOpen, null, 5000);
  await page.waitForTimeout(400);
  const caps = await page.evaluate(capsIn, DLG);
  for (const c of [...caps, ...chip.map((x) => ({ ...x, where: `the chip (shut): ${x.where}` }))]) {
    const f = capFits(c.text, 'pad', family);
    if (!f.fits) row('caps', 'finding', `“${c.text}” at ${c.where}: ${f.why}`);
  }
  row('caps', 'ok', `${caps.length + chip.length} caps shown with a ${family} pad in use: ${[...new Set([...caps, ...chip].map((c) => c.text))].join(' ')}`);
  await pressPad(page, BTN.b, isShut);
  return { rows };
}

// ── touch ──
export async function touchWalk(page, ctx) {
  const rows = [];
  const row = (rule, verdict, value, note = '') => rows.push({ ...ctx, rule, verdict, value, note });
  const chipBox = await page.evaluate(() => {
    const r = document.querySelector('.hud-pause-chip')?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
  });
  if (!chipBox) {
    row('open', 'finding', 'no menu chip to tap');
    return { rows, failed: 'no chip' };
  }
  row('touch', Math.min(chipBox.w, chipBox.h) >= 44 ? 'ok' : 'finding', `the chip: ${Math.round(chipBox.w)} × ${Math.round(chipBox.h)} px`);
  const o = await timeTill(page, async () => (await page.touchscreen.tap(chipBox.x, chipBox.y), 1), isOpen);
  row('open', o.got ? 'ok' : 'finding', `a tap on the chip; ${o.ms} ms to a usable body${o.loading ? ' (a loading line first)' : ''}`);
  if (!o.got) return { rows, failed: 'the menu did not open by a tap' };
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.hud-pause [role="tab"][data-tab]')].map((t) => ({ id: t.dataset.tab, words: t.getAttribute('aria-label') })));
  for (const t of tabs) {
    const at = await page.evaluate((id) => {
      const r = document.querySelector(`.hud-pause [role="tab"][data-tab="${id}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, t.id);
    const sw = await timeTill(page, async () => (await page.touchscreen.tap(at.x, at.y), 1), (id) => document.querySelector('.hud-pause [role="tab"][aria-selected="true"]')?.dataset.tab === id, t.id);
    row('tabs', sw.got ? 'ok' : 'finding', `${t.words}: a tap → ${sw.got ? 'there' : 'nothing'}; ${sw.ms} ms${sw.loading ? ' (a loading line first)' : ''}`);
    await page.waitForTimeout(300);
    const all = (await page.evaluate(controlsIn, DLG)).filter((c) => !c.disabled);
    const onScreen = all.filter((c) => c.view.bottom > 0 && c.view.top < page.viewportSize().height);
    const f = hitFindings(onScreen.map((c) => ({ words: c.words, box: c.view })), true);
    row('touch', f.under.length ? 'finding' : 'ok', `${t.words}: ${f.under.length} of ${onScreen.length} hit areas under 44 px`, f.under.slice(0, 8).map((u) => `“${u.words}” ${u.width}×${u.height}`).join(' · '));
    if (f.close.length) row('touch', 'finding', `${t.words}: ${f.close.length} pair(s) of hit areas closer than 8 px`, f.close.slice(0, 5).map((c) => `“${c.a}”/“${c.b}” ${c.gap}px`).join(' · '));
    // the sheet scrolled to its end by a finger: the last control can be seen
    const end = await page.evaluate(() => {
      const b = document.querySelector('.hud-pause-body');
      if (!b) return null;
      return { scrollable: b.scrollHeight > b.clientHeight + 2, h: b.scrollHeight, view: b.clientHeight, box: (() => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.8, top: r.top, bottom: r.bottom }; })() };
    });
    if (end?.scrollable) {
      for (let k = 0; k < Math.ceil(end.h / Math.max(100, end.view * 0.6)) + 1; k++) {
        await page.evaluate(({ x, y }) => {
          const b = document.querySelector('.hud-pause-body');
          b.scrollBy(0, b.clientHeight * 0.6);
          return [x, y];
        }, end.box);
        await page.waitForTimeout(60);
      }
      const at2 = await page.evaluate(() => {
        const b = document.querySelector('.hud-pause-body');
        return { top: b.scrollTop, max: b.scrollHeight - b.clientHeight };
      });
      row('touch', at2.top >= at2.max - 2 ? 'ok' : 'finding', `${t.words}: the sheet scrolls to its end (${Math.round(at2.top)} of ${Math.round(at2.max)} px)`);
    }
    // caps on a touch screen
    const caps = await page.evaluate(capsIn, DLG);
    if (caps.length) row('caps', 'finding', `${t.words}: ${caps.length} key cap(s) on a touch screen: ${[...new Set(caps.map((c) => c.text))].join(' ')}`, caps.slice(0, 5).map((c) => c.where).join(' · '));
  }
  // back: a Ship page, then what a finger has to go back one level
  const crew = await page.evaluate(() => {
    document.querySelector('.hud-pause [role="tab"][data-tab="ship"]')?.click();
    return true;
  });
  await page.waitForTimeout(600);
  const crewTab = crew && (await page.evaluate(() => {
    const c = [...document.querySelectorAll('.fm-pages-strip [role="tab"]')].find((p) => p.textContent.trim() === 'Crew');
    const r = c?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }));
  if (crewTab) {
    await page.touchscreen.tap(crewTab.x, crewTab.y);
    await page.waitForTimeout(700);
    const pg = (await now(page)).page;
    const backs = await page.evaluate(() => [...document.querySelectorAll('.hud-pause [data-pad-back], .hud-pause .universe-record-back')].filter((e) => e.getClientRects().length).map((e) => (e.getAttribute('aria-label') || e.textContent).trim()));
    row('back', pg !== 'Crew' ? 'finding' : backs.length ? 'ok' : 'finding', pg !== 'Crew' ? `a tap on the Ship tab's Crew page left the page at ${pg}` : `Ship › Crew by touch: a way back one level is drawn: ${backs.length ? backs.map((b) => `“${b}”`).join(', ') : 'none'}`);
  }
  const outs = await page.evaluate(() => ['.hud-pause-close', '.hud-pause-resume'].map((q) => {
    const el = document.querySelector(q);
    const r = el?.getBoundingClientRect();
    return r && r.width && r.height ? { q, w: Math.round(r.width), h: Math.round(r.height), words: (el.getAttribute('aria-label') || el.textContent).trim() } : null;
  }).filter(Boolean));
  row('back', outs.length ? 'ok' : 'finding', outs.length ? `the ways out drawn: ${outs.map((o) => `“${o.words}” ${o.w} × ${o.h} px`).join(', ')}` : 'no way out drawn to tap (the cross and the foot both hidden)');
  // the chip's cap, shut, on a touch screen
  await page.evaluate(() => document.querySelector('.hud-pause-close')?.click());
  await page.waitForFunction(isShut, null, { timeout: 5000 }).catch(() => {});
  const chipCaps = await page.evaluate(capsIn, '.hud-pause-chip');
  if (chipCaps.length) row('caps', 'finding', `the chip, shut, shows ${chipCaps.map((c) => `“${c.text}”`).join(' ')} on a touch screen`);
  const all = await page.evaluate(capsIn, null);
  if (all.length) row('caps', 'finding', `${all.length} key cap(s) on the map's glass by touch, menu shut: ${[...new Set(all.map((c) => c.text))].join(' ')}`);
  return { rows };
}

// the names the menu gives its acts, for the words table
export async function words(page, where) {
  return page.evaluate((w) => {
    const out = [];
    const chip = document.querySelector('.hud-pause-chip');
    if (chip) out.push({ act: 'the menu', words: chip.textContent.replace(/Esc|Start/g, '').trim(), where: `${w}, the chip` });
    const dlg = document.querySelector('.hud-pause[role="dialog"]');
    if (dlg) {
      out.push({ act: 'the menu', words: dlg.getAttribute('aria-label'), where: `${w}, the dialog's name` });
      const resume = dlg.querySelector('.hud-pause-resume span')?.textContent?.trim();
      if (resume) out.push({ act: 'the way out', words: resume, where: `${w}, the foot` });
      const cross = dlg.querySelector('.hud-pause-close')?.getAttribute('aria-label');
      if (cross) out.push({ act: 'the way out', words: `a cross (“${cross}”)`, where: `${w}, the corner` });
      for (const t of dlg.querySelectorAll('[role="tab"][data-tab]')) {
        const id = t.dataset.tab;
        if (id === 'settings') out.push({ act: 'the settings', words: t.getAttribute('aria-label'), where: `${w}, a tab` });
        if (id === 'map') out.push({ act: 'the map', words: t.getAttribute('aria-label'), where: `${w}, a tab` });
        if (id === 'help') out.push({ act: 'help', words: t.getAttribute('aria-label'), where: `${w}, a tab` });
      }
    }
    return out;
  }, where);
}
