/* global window, document */
// The nav map check's `endless` mode (lane 6b), out of navmap-check.mjs so
// the check stays under 800 lines: out among the generated places. Run from
// there, handed the check's own helpers (open, check, click, jpg, namesClash,
// pickByName and its page errors):
//   node scripts/navmap-check.mjs endless
// Every wait is on a condition: a zoom waits till the chart's range (data-range) has moved
// and then stood still for three frames, a trip on the scene's clock and the
// wall's. (Each is capped at five minutes at most: at low, on a desktop's
// window, the page can stall for most of a minute as the map opens.)
//   0. The core keeps its names: at home, at the neighbourhood four presses of
//      + in (main's map opens 2.2 times wider since 3e884d67e: it was two), the hand-made names with the generated places held off
//      (__universeDebug.charted.hold) and let in, each on the same side, in
//      the same run, compared only while no live mark came or went.
//   1. Generated places on the chart, by Ledex (E:1,0:0): a planet at the
//      system level, the systems at the neighbourhood's, no more than
//      CHARTED.max, their names apart.
//   2. Traffic at the system level, and an event at the neighbourhood's.
//   3. A generated system found by its name, picked, and timed.
//   4. Gone to by the jump, from its mark on the chart.
//   5. Known now: on the chart at the universe level, and found by name.
//   5b. Found by name from nine sectors off, after a reload, while the list
//      says it's still looking: searched for with the side panel put away
//      first (main's `wide`), which the search brings back.
//   6. A phone at 390 and at 360 wide, with whose space it is in the status:
//      the chart's bar and the side panel fit, the ship's status wholly in
//      the panel, the list back when it's tapped with the chart given the
//      whole dialog, and the list lists the system.
//   7. No page errors.
// Shots: 19 to 25, JPEG at 80.
import { CHART_WORDS } from '../../src/components/universe/words.js';
import { toSystem } from './navmap.mjs';

const SLOW = { timeout: 300000 };
const MAX = 120; // (chart/generated.js's CHARTED.max: the generated marks a view draws at most)
const TIME = /^(\d+\.\d s|\d+ s|\d+ min( \d+ s)?)$/; // (nav.js's formatTime)
const NOTHING = 'Nothing by that name';
const GENERATED = '.navmap-places > li[data-id^="E:"]:not([data-kind="came"])';
const STARS = '.navmap-places > li[data-kind="star"]';

const level = (page) => page.$eval('.navmap-chart', (e) => e.dataset.level);
const times = (n, one) => `${n} ${one}${n === 1 ? '' : one.endsWith('s') ? 'es' : 's'}`;
// (a condition, polled; false when it never came)
const waitFor = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { polling: 500, timeout: ms }).then(
  () => true,
  () => false,
);
async function zoom(page, act) {
  const was = await page.evaluate(() => document.querySelector('.navmap-chart')?.dataset.range ?? '');
  await act();
  await page.waitForFunction((w) => (document.querySelector('.navmap-chart')?.dataset.range ?? '') !== w, was, { polling: 'raf', ...SLOW });
  await page.evaluate(
    () =>
      new Promise((done) => {
        const key = () => document.querySelector('.navmap-chart')?.dataset.range ?? '';
        let last = key();
        let still = 0;
        let n = 0;
        const tick = () => {
          const k = key();
          still = k === last ? still + 1 : 0;
          last = k;
          if (still >= 3 || ++n > 600) done();
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      }),
  );
  return level(page);
}
async function until(page, want, act, most) {
  let n = 0;
  while ((await level(page)) !== want && n < most) {
    n++;
    await zoom(page, act);
  }
  return n;
}
// (wider, still in the neighbourhood: just past the system level only the one system is in range,
// and the neighbourhood runs eight presses of − on from there)
async function widen(page, most = 6) {
  let n = 0;
  while ((await countOf(page, STARS)) <= 10 && n < most) {
    n++;
    await zoom(page, () => page.keyboard.press('-'));
    if ((await level(page)) !== 'neighbourhood') {
      await zoom(page, () => page.keyboard.press('+'));
      break;
    }
    await waitFor(page, (s) => document.querySelectorAll(s).length > 10, STARS, 15000);
  }
  return n;
}
async function mapUp(page) {
  await page.keyboard.press('m');
  await page.waitForSelector('.navmap', SLOW);
  await page.waitForSelector('.navmap-ship', SLOW);
}
async function mapDown(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.navmap'), null, SLOW);
}
const countOf = (page, sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
// the hand-made names on the chart (each named li: a button, no data-quiet), each with its side;
// and the live marks, which go down with them and can move one (the fights, the front, the events,
// the way back, and how many pilots)
const snap = (page) =>
  page.evaluate(() => {
    const lis = [...document.querySelectorAll('.navmap-places > li')];
    const names = lis.filter((li) => li.dataset.id && !li.dataset.id.startsWith('E:') && li.querySelector('button') && !li.hasAttribute('data-quiet')).map((li) => [li.dataset.id, li.dataset.side ?? null]);
    const live = lis
      .filter((li) => ['fight', 'front', 'event', 'came'].includes(li.dataset.kind))
      .map((li) => `${li.dataset.kind}:${li.dataset.id ?? ''}`)
      .sort();
    live.push(`pilots:${document.querySelectorAll('rect.navmap-pilot').length}`);
    return { names, live: live.join('|') };
  });
// a list row's button holding the name, under the group of that kind (NavMap.jsx's data-group)
const listed = (page, name, group = null) => page.evaluate(([n, g]) => [...document.querySelectorAll(g ? `.navmap-group[data-group="${g}"] .navmap-list button` : '.navmap-list button')].some((b) => b.querySelector('.navmap-list-name')?.firstChild?.textContent === n), [name, group]);
const driveTime = (page, id) => page.$eval(`.navmap-drive[data-drive="${id}"] .navmap-drive-time`, (e) => e.textContent).catch(() => null);
const isTime = (t) => typeof t === 'string' && TIME.test(t) && !t.includes('×') && !t.includes('—');
async function timeOf(page, id, ms) {
  await waitFor(page, ([d, re]) => new RegExp(re).test(document.querySelector(`.navmap-drive[data-drive="${d}"] .navmap-drive-time`)?.textContent ?? ''), [id, TIME.source], ms);
  return driveTime(page, id);
}
const search = (page, text) => page.fill('.navmap-search input', text);
// (the chart's last tool: the side panel put away, main's `wide`)
const WIDE = `.navmap-tools button[aria-label="${CHART_WORDS.wide}"]`;

export async function endlessMode({ open, check, click, jpg, namesClash, errors }) {
  // ── 0. at home: the core keeps its names, the generated places held off and let in ──
  const page = await open({ width: 1440, height: 900 }, 'falcon');
  const hold = (on) => page.evaluate((o) => window.__universeDebug.charted.hold(o), on);
  await hold(true);
  await mapUp(page);
  const opened = await level(page);
  check(opened === 'universe', `at home the map opens at the universe level (${opened})`);
  const presses = await until(page, 'neighbourhood', () => page.keyboard.press('+'), 6);
  check((await level(page)) === 'neighbourhood', `+ brings the neighbourhood round home (${times(presses, 'press')})`);
  let pair = null;
  let came = 0;
  let tries = 0;
  for (; tries < 3 && !pair; tries++) {
    if (tries) await hold(true);
    await waitFor(page, (s) => document.querySelectorAll(s).length === 0, GENERATED, 60000);
    const a = await snap(page);
    await hold(false);
    const some = await waitFor(page, (s) => document.querySelectorAll(s).length >= 10, GENERATED, 60000);
    came = await countOf(page, GENERATED);
    if (!some) break; // (nothing came to compare with)
    const b = await snap(page);
    if (a.live === b.live) pair = { a, b };
    else console.log(`info the live marks moved between the two (${a.live} → ${b.live}): again`);
  }
  check(came >= 10, `let in, the generated places come onto the chart round home (${came})`);
  if (came >= 10) check(Boolean(pair), `the chart held still between the two snapshots (${times(tries, 'try')})`);
  if (pair) {
    const { a, b } = pair;
    check(a.names.length >= 5, `held off, the core names ${a.names.length} places at the neighbourhood round home`);
    const after = new Map(b.names);
    const lost = a.names.filter(([id, side]) => after.get(id) !== side).map(([id, side]) => `${id} ${side} → ${after.get(id) ?? 'gone'}`);
    check(!lost.length, `with ${came} generated places in, every name of the core’s is still there, on its side${lost.length ? ` (${lost.join(', ')})` : ''}`);
  }
  const clash0 = await page.evaluate(namesClash);
  check(!clash0, `no two names meet round home${clash0 ? ` (${clash0})` : ''}`);
  await jpg(page, '19-endless-home');
  await mapDown(page);

  // ── 1, 2. by Ledex: the generated places at each level, the traffic and an event ──
  const sys = await toSystem(page, 'E:1,0:0', SLOW);
  check(Boolean(sys.name), `the ship is by ${sys.name} (${sys.id}), ${Math.round(sys.span + 1500)} out from its star`);
  await mapUp(page);
  const c = await page.$eval('.navmap-chart', (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(c.x, c.y);
  const turns = await until(page, 'system', () => page.mouse.wheel(0, -400), 12);
  check((await level(page)) === 'system', `the wheel zooms in to the system (${times(turns, 'turn')})`);
  const planet = await waitFor(page, (s) => Boolean(document.querySelector(s)), `.navmap-places > li[data-id^="${sys.id}:"]`, 60000);
  check(planet, `at the system level ${sys.name}’s planets are on the chart (${await countOf(page, `.navmap-places > li[data-id^="${sys.id}:"]`)})`);
  await page.evaluate(() => window.__universeDebug.traffic?.soon());
  check(await waitFor(page, () => Boolean(document.querySelector('.navmap-traffic')), null, 60000), `the traffic close in is on the chart (${await countOf(page, '.navmap-traffic')})`);
  await jpg(page, '20-endless-system');
  const out1 = await until(page, 'neighbourhood', () => page.keyboard.press('-'), 12);
  check((await level(page)) === 'neighbourhood', `− zooms out to the neighbourhood (${times(out1, 'press')})`);
  await waitFor(page, (id) => Boolean(document.querySelector(`.navmap-places > li[data-id="${id}"]`)), sys.id, 60000);
  await jpg(page, '21-endless-neighbourhood');
  const wider = await widen(page);
  await waitFor(page, (s) => document.querySelectorAll(s).length > 10, STARS, 60000);
  const stars = await countOf(page, STARS);
  check((await level(page)) === 'neighbourhood' && (await countOf(page, `.navmap-places > li[data-id="${sys.id}"]`)) === 1 && stars > 10 && stars <= MAX, `at the neighbourhood (${times(wider, 'press')} more of −) ${sys.name} is on the chart, among ${stars} generated systems (11 to ${MAX})`);
  const clash1 = await page.evaluate(namesClash);
  check(!clash1, `no two names meet by ${sys.name}${clash1 ? ` (${clash1})` : ''}`);
  // (an event forced: the flare, or the first kind that starts)
  let happened = (await page.evaluate(() => window.__universeDebug.happen('flare'))) ? 'flare' : null;
  if (!happened) {
    for (const k of await page.evaluate(() => window.__universeDebug.events.kinds())) {
      if (await page.evaluate((id) => window.__universeDebug.happen(id), k)) {
        happened = k;
        break;
      }
    }
  }
  const event = happened && (await waitFor(page, () => Boolean(document.querySelector('.navmap-places > li[data-kind="event"]')), null, 60000));
  const eventName = event ? await page.$eval('.navmap-places > li[data-kind="event"]', (e) => e.textContent) : null;
  check(Boolean(event), `an event going on is on the chart at the neighbourhood (${happened ?? 'none started'}: ${eventName ?? 'not drawn'})`);

  // ── 3. found by name, picked and timed ──
  await search(page, sys.name);
  check(await waitFor(page, ([n]) => [...document.querySelectorAll('.navmap-group[data-group="system"] .navmap-list button')].some((b) => b.querySelector('.navmap-list-name')?.firstChild?.textContent === n), [sys.name], 30000), `searched for, ${sys.name} is listed under “Star systems”`);
  await page.keyboard.press('Enter');
  const card = await waitFor(page, (n) => document.querySelector('.navmap-place-name')?.textContent === n, sys.name, 30000);
  const lit = await waitFor(page, (id) => document.querySelector(`.navmap-places > li[data-id="${id}"]`)?.hasAttribute('data-pick') ?? false, sys.id, 30000);
  check(card && lit, `Enter picks it: its card, and its mark lit on the chart`);
  const superTime = await timeOf(page, 'super', 30000);
  check(isTime(superTime), `by super speed it takes ${superTime}`);
  await jpg(page, '23-endless-search');

  // ── 4. gone to by the jump, from its mark on the chart ──
  await search(page, '');
  await page.evaluate(() => document.activeElement?.blur?.()); // (+ and − type into the search while it has the focus)
  await click(page, '.navmap-drive[data-drive="hyper"]');
  const was = await level(page);
  if (was !== 'neighbourhood') await until(page, 'neighbourhood', () => page.keyboard.press(was === 'system' ? '-' : '+'), 6);
  await widen(page);
  const target = await page.evaluate(([s, home]) => [...document.querySelectorAll(s)].find((li) => li.dataset.id !== home && li.querySelector('button'))?.dataset.id ?? null, [STARS, sys.id]);
  let went = null;
  if (target) {
    await click(page, `.navmap-places > li[data-id="${target}"] button`);
    await waitFor(page, (id) => document.querySelector(`.navmap-places > li[data-id="${id}"]`)?.hasAttribute('data-pick') ?? false, target, 30000);
    await click(page, `.navmap-places > li[data-id="${target}"] button`);
    const c0 = await page.evaluate(() => window.__universeDebug.state.clock);
    await page.waitForFunction(([id, t0]) => window.__universe().place === id || window.__universeDebug.state.clock - t0 > 30, [target, c0], { polling: 500, timeout: 120000 }).catch(() => null);
    const there = await page.evaluate(() => window.__universe().place);
    if (there === target) went = await page.evaluate((id) => ({ id, name: window.__universeDebug.places.resolve(id)?.name ?? null }), target);
    check(there === target, `picked twice on the chart, ${target} is jumped to (the ship at ${there})`);
  } else check(false, 'a generated system to go to is on the chart');

  // ── 5. known now ──
  if (went) {
    await page.waitForFunction(() => !document.querySelector('.navmap'), null, SLOW).catch(() => null);
    // (the jump's own picture over the page, Hyperspace.jsx's, gone first: it plays on the wall's clock past the arrival)
    await page.waitForFunction(() => !document.querySelector('.hyperspace-canvas'), null, { polling: 500, timeout: 120000 }).catch(() => null);
    await mapUp(page);
    const out2 = await until(page, 'universe', () => page.keyboard.press('-'), 12);
    check((await level(page)) === 'universe', `− zooms out to the universe (${times(out2, 'press')})`);
    check(await waitFor(page, (id) => Boolean(document.querySelector(`.navmap-places > li[data-id="${id}"]`)), went.id, 60000), `${went.name} (${went.id}) is known: on the chart at the universe level`);
    await jpg(page, '22-endless-universe');
    await search(page, went.name);
    check(await waitFor(page, (n) => [...document.querySelectorAll('.navmap-list button')].some((b) => b.querySelector('.navmap-list-name')?.firstChild?.textContent === n), went.name, 30000), `and found by its name`);
    await mapDown(page);
    await page.evaluate(() => window.__universeDebug.charted.flush());
  } else check(false, 'a place gone to, to know');

  // ── 5b. found by name from nine sectors off, after a reload ──
  if (went) {
    // (back at the map's own address first: the trip left the page at the place's, /universe/<id>,
    // and a reload there is a link to it, whose ship goes there by the jump as soon as its sector comes)
    await page.evaluate(() => {
      window.location.hash = '#/universe';
    });
    await page.waitForFunction(() => window.location.hash === '#/universe', null, { timeout: 30000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship, null, { timeout: 120000 });
    // (on the page, not in sight: flying, main's quiet HUD keeps it in its menu, as navmap-check.mjs's open waits)
    await page.waitForSelector('.universe-navmap-btn', { timeout: 400000, state: 'attached' });
    const far = await toSystem(page, 'E:9,0:0', SLOW);
    console.log(`info the ship is by ${far.name} (${far.id}), nine sectors out`);
    await mapUp(page);
    // (main's tool first, the chart given the whole dialog: the search speaks only in the side panel, its list,
    // its count and “still finding”, and a place off the chart's ask lights nothing on it, so it brings it back)
    await click(page, WIDE);
    const away = await waitFor(page, () => Boolean(document.querySelector('.navmap[data-wide]')) && !(document.querySelector('.navmap-side')?.getBoundingClientRect().height > 0), null, 30000);
    check(away, 'the chart’s last tool puts the side panel away');
    await search(page, went.name);
    const t0 = Date.now();
    // (a frame or two for it: the page draws a frame or two a second in software GL)
    const back = await waitFor(page, () => !document.querySelector('.navmap[data-wide]') && document.querySelector('.navmap-side')?.getBoundingClientRect().height > 0, null, 5000);
    check(back, `the search brings the side panel back (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    let found = false;
    let saidNothing = false;
    let silent = 0; // (polls with it neither found nor looked for)
    let hidden = 0; // (polls with the side panel away again)
    while (!found && Date.now() - t0 < 60000) {
      const s = await page.evaluate(
        ([n, nothing]) => ({
          found: [...document.querySelectorAll('.navmap-list button')].some((b) => b.querySelector('.navmap-list-name')?.firstChild?.textContent === n),
          looking: document.querySelector('.navmap-looking')?.textContent ?? null,
          nothing: [...document.querySelectorAll('.navmap-list-box .navmap-meta')].some((p) => p.textContent.startsWith(nothing)),
          panel: (document.querySelector('.navmap-side')?.getBoundingClientRect().height ?? 0) > 0,
        }),
        [went.name, NOTHING],
      );
      found = s.found && s.panel;
      saidNothing ||= s.nothing;
      if (!s.panel) hidden++;
      if (!found && (s.looking !== CHART_WORDS.looking || !s.panel)) silent++;
      if (!found) await page.waitForTimeout(250);
    }
    check(found, `from ${far.name}, ${went.name} is found by name (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    check(!hidden, `the side panel stays while it looks${hidden ? ` (${hidden} polls without it)` : ''}`);
    check(!saidNothing && !silent, `till then the list says it’s still looking, never “${NOTHING}”${silent ? ` (${silent} polls without)` : ''}`);
    if (found) {
      await page.keyboard.press('Enter');
      const named = await waitFor(page, (n) => document.querySelector('.navmap-place-name')?.textContent === n, went.name, 30000);
      const shown = await waitFor(page, (id) => document.querySelector(`.navmap-places > li[data-id="${id}"]`)?.hasAttribute('data-pick') ?? false, went.id, 30000);
      check(named && shown, `Enter picks it, its mark lit on the chart`);
      const t = await timeOf(page, 'super', 60000);
      check(isTime(t), `by super speed, from nine sectors off, it takes ${t}`);
    }
  }
  await page.context().close();

  // ── 6. a phone, with whose space it is ──
  for (const [w, h, name] of [
    [390, 844, '24-endless-phone'],
    [360, 640, '25-endless-phone-small'],
  ]) {
    const phone = await open({ width: w, height: h }, 'falcon');
    const by = await toSystem(phone, 'E:1,0:0', { inside: true, ...SLOW });
    await click(phone, '.universe-navmap-btn');
    await phone.waitForSelector('.navmap', SLOW);
    const mode = await phone.$eval('.navmap', (e) => e.dataset.mode);
    check(mode === 'list', `${w} × ${h}: by ${by.name} it opens on the list (${mode})`);
    const holder = (await waitFor(phone, () => /^Held by /.test(document.querySelector('.navmap-holder')?.textContent ?? ''), null, 60000)) ? await phone.$eval('.navmap-holder', (e) => e.textContent) : null;
    check(Boolean(holder), `${w} × ${h}: whose space it is, in the status (${holder})`);
    await click(phone, '.navmap-modes button', 1);
    await phone.waitForSelector('.navmap[data-mode="chart"] .navmap-chart', SLOW);
    const fit = await phone.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect() ?? null;
      document.querySelector('.navmap-side')?.scrollTo?.({ top: 0 });
      const [frame, bar, side, status] = [box('.navmap-frame'), box('.navmap-bar'), box('.navmap-side'), box('.navmap-status')];
      const within = (a, b) => Boolean(a && b) && a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
      return { bar: within(bar, frame), side: within(side, frame), status: within(status, side), tall: Math.round(side?.height ?? 0), statusTall: Math.round(status?.height ?? 0) };
    });
    // (the panel under a phone's chart is where the ship's status is read: where it is, whose space, how it's
    // going and the jump. Main's phone stage is 46svh since a1c3f3967, a taller chart on purpose, which leaves
    // the panel 95 px at 360 × 640 where it had 122: what it must hold is its status, not a number of px)
    check(fit.bar && fit.side && fit.status, `${w} × ${h}: on its chart the bar and the side panel fit the frame, the panel ${fit.tall} px tall, the ship’s status (${fit.statusTall} px) wholly in it`);
    // (main's tool, the chart given the whole dialog, then the list: on a phone the list is the side panel and
    // the stage is hidden, so the list brings the panel back, or the body is empty)
    await click(phone, WIDE);
    const away = await waitFor(phone, () => Boolean(document.querySelector('.navmap[data-wide]')), null, 30000);
    await click(phone, '.navmap-modes button', 0);
    const back = await waitFor(phone, () => document.querySelector('.navmap')?.dataset.mode === 'list' && !document.querySelector('.navmap[data-wide]') && (document.querySelector('.navmap-list')?.getBoundingClientRect().height ?? 0) > 0, null, 30000);
    check(away && back, `${w} × ${h}: the chart given the whole dialog, then the list tapped: the list shows (${away ? 'the panel was away' : 'the panel never went away'})`);
    await phone.waitForSelector('.navmap[data-mode="list"] .navmap-list', SLOW);
    const group = await phone.evaluate(() => {
      const g = document.querySelector('.navmap-group[data-group="system"]');
      g?.scrollIntoView({ block: 'start', behavior: 'instant' });
      return g?.querySelector('.navmap-group-name')?.textContent ?? null;
    });
    const has = await listed(phone, by.name, 'system');
    check(Boolean(group?.startsWith('Star systems')) && has, `${w} × ${h}: the list’s “Star systems” lists ${by.name} (${group})`);
    const scrolls = await phone.evaluate(() => {
      const side = document.querySelector('.navmap-side');
      if (!side) return false;
      if (side.scrollHeight > side.clientHeight) return true;
      const b = side.getBoundingClientRect();
      return [...side.querySelectorAll('.navmap-list li')].every((li) => {
        const r = li.getBoundingClientRect();
        return r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
      });
    });
    check(scrolls, `${w} × ${h}: the side panel scrolls, or holds every row`);
    await jpg(phone, name);
    await phone.context().close();
  }

  // ── 7 ──
  check(!errors.length, `no page errors in the endless mode${errors.length ? ` (${errors.length})` : ''}`);
}
