/* global window, document */
// The endless check's `map` step (universe-endless-check.mjs, lane 6b's), and
// the ship on the nav map's chart that the check looks for at every step.
//
// The ship on the chart: after each step's record, and at the end of each leg
// of `travel`, the nav map is opened with M and the ship's marker must be on
// its chart, on its stage (lane 6a's shipOnChart, ./navmap.mjs: a circle till
// main's star chart, a box since). It
// never throws: a map that never comes is a miss, and one it left open is
// closed again.
//   const { map, why, drawn, inside, edge, readout } = await onChart(page)
//   map: 'ok' | 'FAIL'; why: what was wrong, or null
//
// The map step, every wait on a condition:
//   1. By Ledex (E:1,0:0: toSystem), its 3 × 3 × 3 in round the ship, the map
//      opened with M at its open view (the universe level there).
//   2. + till the neighbourhood (four presses: main's map opens 2.2 times
//      wider since 3e884d67e), and once more (about 130,000),
//      each press waited on till its zoom has landed (zoomed); the generated
//      systems on the chart, Ledex among them, and the readout's sector the
//      ship's.
//   3. − and + in turn, each waited on till its zoom has landed and the chart
//      has answered again (each press a new key, so a new answer; 30 s at
//      most for each), till it has answered 20 more times and the turn is
//      whole: the median of those answers' work, the neighbourhood's
//      (sceneChart.js's debug.ms), at most BOUND.
//   4. The worst case. The table filled to its cap with nothing dropped: the
//      systems at hand it doesn't know yet, and twenty of a sector four out,
//      fetched (FAR). Ten turns of the wheel out, with no wait between (about
//      7,000,000 out: main's chart goes on to 48,000,000, and past 3,000,000
//      the scene's pool is asked as at 3,000,000, CHARTED.widest, here
//      WIDEST), and the chart left to go on by itself till nothing is pending
//      (30 s at most): the ids at hand resolved in their chunks, and FAR's
//      sector fetched and settled.
//   5. One press past WIDEST (+ to about 5,000,000), answered again: the
//      pool's ask there is the one made at WIDEST, so what is pending and in
//      flight (debug.pending(), debug.asked()) is as it was. Then + till the
//      chart is under WIDEST (about 2,200,000), where a press is a new ask of
//      the pool, as for a visitor anywhere from 250,000 to 3,000,000.
//   6. + and − in turn there as in 3 (about 1,500,000 and 2,200,000, the
//      universe level): their median, the universe level's with the table
//      full, and the median of the last 20 chunks of the work off them
//      (debug.settleMs), each at most BOUND.
//   7. The cap seen (pastAsk), after the timing so its fetches are in none of
//      it: RIM and OUT known, three turns of the wheel out (about 7,000,000),
//      left to settle, and a press past WIDEST: OUT, 40 sectors out, is never
//      pending or in flight (a watch on the page from before the table takes
//      it) nor drawn, which an ask of the pool that went out with the chart
//      would have it. Escape closes the map.
// Shots (into `shots`): map-neighbourhood.jpg and map-universe-full.jpg.
//
// mapStep({ page, fail, until, shots }) → { neighbourhood, universe, chunks }
//   in ms, or undefined when it stopped short; fail(what) is the check's, and
//   until(fn, arg, ms) its wait on the page
// zoomed(page, act, { timeout }) → whether act's zoom landed
// pressTurns(page, keys, { more, timeout }) → { ok, presses, answers }
// widest(page, { turns, timeout }) → whether the wheel's zoom out landed
// pastWidest(page, { timeout }) → { ok, key, range, same, before, after }:
//   before and after { pending, asked }
// underWidest(page, { most, timeout }) → { ok, presses, range }
// pastAsk(page, { rim, out, turns, timeout }) → { ok, told, range, answered,
//   first, settled, past, seen, drawn, asked }: seen, the sectors of rim and
//   out the watch saw pending or in flight; asked, whether out's was, or out
//   was drawn
// fillTable(page, { far }) → { asked, n, size, cap, hand, far }

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { sectorAt, sectorKey } from '../../src/lib/space/address.js';
import { sectorWords, shipOnChart, systemStop, toSystem } from './navmap.mjs';

export const BOUND = 4; // ms: the chart's ask, and each chunk of its work, a median (the plan's)
// (chart/generated.js's CHARTED.widest: past it the scene's pool is asked as at it, however far the chart pulls out)
export const WIDEST = 3000000;
const ZOOM = 1.5; // (chart/input.js's ZOOM_STEP: a key's zoom)
// (the chunks' median has read 3.2 to 4.05 ms in software GL with other browsers on the machine: one just
// over on a loaded machine wants a second run before it's called red; lane 6b's README, "After the merge")
// twenty systems of a sector four out, past the 3 × 3 × 3 round E:1,0, so one sector is fetched
export const FAR = Object.freeze(Array.from({ length: 20 }, (_, i) => `E:5,-3:${i}`));
// a place you know 40 sectors out (about 4,920,000 from the focus round Ledex, the origin on every grid out
// there), and three nearer it just past the widest ask (33 and 34 sectors, 3,960,000 to 4,080,000): the rim's
// three nearest past the ask, fetched for it, so OUT is fetched only by an ask that reaches it. A view of
// 7,000,000 holds them all; every other place the check knows is within four sectors of Ledex
export const RIM = Object.freeze(['E:33,0:0', 'E:1,-33:0', 'E:1,34:0']);
export const OUT = 'E:41,0:0';
const HOME = 'E:1,0:0'; // Ledex
const MORE = 20; // the answers a median is taken over (sceneChart.js's TIMED)
const WAIT = 30000; // an answer's wait, and the chart's going on by itself
const SLOW = 300000; // the map's coming up and the sectors', in software GL
const STARS = '.navmap-places > li[data-kind="star"]';
const GENERATED = '.navmap-places > li[data-id^="E:"]';
const first = (e) => String(e?.message ?? e).split('\n')[0];
const ms = (n) => +n.toFixed(2);

export async function onChart(page, { look = shipOnChart, timeout = SLOW } = {}) {
  let seen;
  try {
    seen = await look(page, { timeout });
  } catch (e) {
    seen = { drawn: false, inside: false, edge: false, readout: null, error: first(e) };
    if (await page.$('.navmap').catch(() => null)) await page.keyboard.press('Escape'); // (only when open: the flight takes an Escape too)
  }
  const map = seen.drawn && seen.inside ? 'ok' : 'FAIL';
  const why = map === 'ok' ? null : seen.error ? `the nav map never showed the ship (${seen.error})` : !seen.drawn ? 'the ship’s marker isn’t on the nav map’s chart' : `the ship’s marker is outside the chart’s stage (${seen.readout})`;
  return { ...seen, map, why };
}

// A zoom landed: the chart's range (its data-range: the star chart has no
// range rings since main's redesign) moved, then held still for three
// frames, so the glide is over and the view drawn is the one the next press
// zooms from. (A key's zoom reads the view the chart last drew once a glide
// is over, and a glide is one frame here: a press sent before that frame is
// drawn zooms from the same view as the one before it, so ten quick presses
// can land as one.) True once landed; false when the range never moved.
export async function zoomed(page, act, { timeout = WAIT } = {}) {
  const was = await page.evaluate(() => document.querySelector('.navmap-chart')?.dataset.range ?? '');
  await act();
  const moved = await page.waitForFunction((w) => (document.querySelector('.navmap-chart')?.dataset.range ?? '') !== w, was, { polling: 'raf', timeout }).then(
    () => true,
    () => false,
  );
  if (!moved) return false;
  return page.evaluate(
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
          if (still >= 3 || ++n > 600) done(still >= 3);
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      }),
  );
}

// The keys pressed in turn, each waited on till its zoom has landed and the
// chart has answered again, till it has answered `more` times since the first
// and a whole turn of the keys is pressed (so the view ends where it began).
export async function pressTurns(page, keys, { more = MORE, timeout = WAIT } = {}) {
  const count = () => page.evaluate(() => window.__universeDebug.charted.answers());
  const from = await count();
  let now = from;
  let presses = 0;
  while (now - from < more || presses % keys.length) {
    const key = keys[presses % keys.length];
    presses++;
    const landed = await zoomed(page, () => page.keyboard.press(key), { timeout });
    const grew =
      landed &&
      (await page.waitForFunction((was) => window.__universeDebug.charted.answers() > was, now, { polling: 500, timeout }).then(
        () => true,
        () => false,
      ));
    if (!grew) return { ok: false, presses, answers: now - from };
    now = await count();
  }
  return { ok: true, presses, answers: now - from };
}

// Out past the widest view the scene's pool is asked for (chart/generated.js's
// CHARTED.widest, 3,000,000; main's chart goes on to 48,000,000): ten turns of the
// wheel (or `turns`) over the chart's middle, out, with no wait between, each a zoom of
// about ZOOM_STEP. A wheel's zoom is made from the view as it is when it
// lands, so turns sent on a busy page all count (keys' don't: zoomed's note).
export async function widest(page, { turns = 10, timeout = WAIT } = {}) {
  const mid = await page.$eval('.navmap-chart', (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(mid.x, mid.y);
  return zoomed(
    page,
    async () => {
      for (let i = 0; i < turns; i++) await page.mouse.wheel(0, 100);
    },
    { timeout },
  );
}

const range = (page) => page.evaluate(() => Number(document.querySelector('.navmap-chart')?.dataset.range ?? NaN));
const askOf = (page) => page.evaluate(() => ({ pending: window.__universeDebug.charted.pending(), asked: window.__universeDebug.charted.asked() }));

// One press out past the widest ask (+, or − where a + would land under it),
// waited on till its zoom has landed and the chart has answered again: the
// pool's ask there is the one made at CHARTED.widest, so nothing new is
// pending or in flight (`same`). ok: the press landed past it and was answered.
export async function pastWidest(page, { timeout = WAIT } = {}) {
  const key = (await range(page)) / ZOOM > WIDEST ? '+' : '-';
  const before = await askOf(page);
  const was = await page.evaluate(() => window.__universeDebug.charted.answers());
  const landed = await zoomed(page, () => page.keyboard.press(key), { timeout });
  const at = await range(page);
  const answered =
    landed &&
    (await page.waitForFunction((w) => window.__universeDebug.charted.answers() > w, was, { polling: 500, timeout }).then(
      () => true,
      () => false,
    ));
  const after = await askOf(page);
  const same = JSON.stringify(before) === JSON.stringify(after);
  return { ok: answered && at > WIDEST, key, range: at, same, before, after };
}

// + till the chart is under the widest ask (`most` presses at most), each
// waited on till its zoom has landed: there each press is a new ask.
export async function underWidest(page, { most = 6, timeout = WAIT } = {}) {
  let presses = 0;
  while ((await range(page)) >= WIDEST && presses < most) {
    presses++;
    if (!(await zoomed(page, () => page.keyboard.press('+'), { timeout }))) break;
  }
  const at = await range(page);
  return { ok: at < WIDEST, presses, range: at };
}

// The pool past the widest ask, seen to stop: `rim` and `out` known (the
// table's oldest let go to take them), the wheel turned out `turns` times
// (about 7,000,000 from under WIDEST), answered there, and left to settle,
// then one press past WIDEST (pastWidest). A watch on the page notes every
// sector of theirs pending or in flight, from before the table takes them,
// every 50 ms and at each poll of a wait (`seen`); settled out there, out is
// looked for on the chart (`drawn`: the chart draws every place the scene
// has found in its range). The rim's three are asked for (as they are under
// WIDEST, the nearest past the ask) and out never is: asked, out's sector
// seen or out drawn. An ask of the pool that went out with the chart reaches
// out at 7,000,000 and at the press, so out's sector is pending from that
// answer till its build lands, and then it is drawn.
export async function pastAsk(page, { rim = RIM, out = OUT, turns = 3, timeout = WAIT } = {}) {
  const sectorOf = (id) => id.split(':').slice(0, 2).join(':');
  const key = sectorOf(out);
  const told = await page.evaluate(
    async ([ids, keys]) => {
      const c = window.__universeDebug.charted;
      const seen = [];
      const look = () => {
        for (const k of [...c.pending(), c.asked()]) if (keys.includes(k) && !seen.includes(k)) seen.push(k);
        return seen;
      };
      clearInterval(window.__pastAsk?.watch);
      window.__pastAsk = { look, watch: setInterval(look, 50) };
      const n = await c.know(ids);
      look();
      return n;
    },
    [[...rim, out], [...rim, out].map(sectorOf)],
  );
  const stop = () =>
    page.evaluate(() => {
      const w = window.__pastAsk;
      clearInterval(w?.watch);
      return w ? w.look() : [];
    });
  try {
    const was = await page.evaluate(() => window.__universeDebug.charted.answers());
    const wait = (fn, arg) =>
      page.waitForFunction(fn, arg, { polling: 50, timeout }).then(
        () => true,
        () => false,
      );
    const landed = await widest(page, { turns, timeout });
    const answered =
      landed &&
      (await wait((w) => {
        window.__pastAsk.look();
        return window.__universeDebug.charted.answers() > w;
      }, was));
    const first = await askOf(page);
    const settled =
      answered &&
      (await wait(() => {
        window.__pastAsk.look();
        return window.__universeDebug.charted.pending().length === 0;
      }));
    const at = await range(page);
    const drawn = await page.evaluate((id) => Boolean(document.querySelector(`.navmap-places > li[data-id="${id}"]`)), out);
    const past = settled ? await pastWidest(page, { timeout }) : null;
    const seen = await stop();
    const asked = drawn || seen.includes(key) || [first, past?.before, past?.after].some((a) => a && (a.pending.includes(key) || a.asked === key));
    return { ok: answered && settled && Boolean(past?.ok), told, range: at, answered, first, settled, past, seen, drawn, asked };
  } finally {
    await stop().catch(() => null); // (the watch let go however the step ends)
  }
}

export function fillTable(page, { far = FAR } = {}) {
  return page.evaluate(async (far) => {
    const d = window.__universeDebug;
    const c = d.charted;
    const have = new Set(c.known().map((k) => k.id));
    const room = Math.max(0, c.cap - have.size);
    const out = far.filter((id) => !have.has(id)).slice(0, room);
    const skip = new Set(far);
    const hand = [];
    for (const s of d.expanse.sectors().values()) for (const y of s.systems ?? []) if (hand.length < room - out.length && !have.has(y.id) && !skip.has(y.id)) hand.push(y.id);
    const ids = [...hand, ...out];
    const n = ids.length ? await c.know(ids) : 0;
    return { asked: ids.length, n, size: c.known().length, cap: c.cap, hand: hand.length, far: out.length };
  }, far);
}

export async function mapStep({ page, fail, until, shots }) {
  const say = (s) => console.log(`map       ${s}`);
  const answers = () => page.evaluate(() => window.__universeDebug.charted.answers());
  const level = () => page.evaluate(() => document.querySelector('.navmap-chart')?.dataset.level ?? null);
  const timed = () => page.evaluate(() => ({ ms: window.__universeDebug.charted.ms(), settle: window.__universeDebug.charted.settleMs() }));
  const shot = async (name) => {
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, name), type: 'jpeg', quality: 80 });
  };

  // 1. by Ledex, its sectors in round the ship, and the map opened
  let sys;
  try {
    sys = await toSystem(page, HOME, { timeout: SLOW });
  } catch (e) {
    return fail(`map: never by ${HOME} (${first(e)})`);
  }
  const key = sectorKey(...sectorAt(...systemStop(sys)));
  if (!(await until((key) => window.__universeDebug.expanse.sector() === key && window.__universeDebug.expanse.loaded().length >= 27, key, SLOW))) return fail(`map: ${key} never loaded round the ship`);
  await page.keyboard.press('m');
  if (!(await until(() => Boolean(document.querySelector('.navmap .navmap-ship')), null, SLOW))) return fail('map: the nav map never opened');
  try {
    const opened = await level();
    say(`by ${sys.name} (${HOME}), in ${key}: the map opens at the ${opened} level`);

    // 2. + till the neighbourhood, and once more
    let ins = 0;
    while ((await level()) !== 'neighbourhood' && ins < 4) {
      ins++;
      if (!(await zoomed(page, () => page.keyboard.press('+')))) return fail(`map: + never moved the chart (press ${ins})`);
    }
    if ((await level()) !== 'neighbourhood') return fail(`map: + never brought the neighbourhood (${ins} presses)`);
    const a0 = await answers();
    if (!(await zoomed(page, () => page.keyboard.press('+')))) return fail('map: one more + never moved the chart');
    if (!(await until((a) => window.__universeDebug.charted.answers() > a, a0, WAIT))) return fail('map: one more + brought no answer');
    const there = await until(([s, g, id]) => document.querySelectorAll(s).length > 0 && Boolean(document.querySelector(`${g}[data-id="${id}"]`)), [STARS, GENERATED, HOME], 120000);
    const seen = await page.evaluate(([s, g]) => ({ stars: document.querySelectorAll(s).length, generated: document.querySelectorAll(g).length, readout: document.querySelector('.navmap-readout')?.textContent ?? null, ship: window.__universe().ship, level: document.querySelector('.navmap-chart')?.dataset.level }), [STARS, GENERATED]);
    const sector = sectorWords(seen.ship);
    say(`${ins} presses of + to the neighbourhood and one more (${seen.level}): ${seen.stars} systems on the chart of ${seen.generated} generated marks, ${HOME} ${there ? 'among them' : 'NOT among them'}; the readout “${seen.readout}”`);
    if (!there) fail(`map: no generated systems on the chart at the neighbourhood, or no ${HOME} (${seen.stars} systems)`);
    if (!seen.readout?.startsWith(sector)) fail(`map: the readout “${seen.readout}” doesn’t start “${sector}”`);
    await shot('map-neighbourhood.jpg');

    // 3. the neighbourhood's answers, timed
    const near = await pressTurns(page, ['-', '+']);
    const n = await timed();
    say(`the neighbourhood (${await level()}): ${near.answers} answers over ${near.presses} presses of − and +, a median of ${ms(n.ms)} ms (bound ${BOUND})`);
    if (!near.ok) fail(`map: at the neighbourhood, a press brought no answer in ${WAIT / 1000} s (${near.answers} of ${MORE})`);
    if (n.ms > BOUND) fail(`map: the neighbourhood’s answer takes ${ms(n.ms)} ms (bound ${BOUND})`);

    // 4. the table full, at the universe level, left to settle by itself
    const fill = await fillTable(page);
    say(`the table filled to its cap: ${fill.hand} systems at hand and ${fill.far} of ${FAR[0].split(':').slice(0, 2).join(':')}, ${fill.n} new, ${fill.size} of ${fill.cap} known`);
    if (fill.n !== fill.asked || fill.size !== fill.cap) return fail(`map: the table took ${fill.n} of ${fill.asked} and holds ${fill.size}, not its cap of ${fill.cap}`);
    if (!(await widest(page)) || (await level()) !== 'universe') return fail(`map: ten turns of the wheel out never brought the universe level (${await level()})`);
    const a1 = await answers();
    if (!(await until((a) => window.__universeDebug.charted.answers() > a, a1, WAIT))) return fail('map: no answer at the universe level');
    const t0 = Date.now();
    const settled = await until(() => window.__universeDebug.charted.pending().length === 0, null, WAIT);
    const left = await page.evaluate(() => window.__universeDebug.charted.pending());
    say(`the universe level, the table full: ${settled ? `nothing pending ${((Date.now() - t0) / 1000).toFixed(1)} s on` : `still pending after ${WAIT / 1000} s: ${left.join(' ')}`}`);
    if (!settled) fail(`map: the chart never settled by itself (${left.length} sectors pending: ${left.slice(0, 8).join(' ')})`);
    await shot('map-universe-full.jpg');

    // 5. a press past the widest ask asks nothing new; then + till under it, where a press is a new ask
    const past = await pastWidest(page);
    const asked = (a) => `${a.pending.length} pending, ${a.asked ?? 'nothing'} in flight`;
    say(`one press of ${past.key} past ${WIDEST}, to ${past.range}: ${asked(past.before)} before, ${asked(past.after)} after`);
    if (!past.ok) fail(`map: a press of ${past.key} past the widest ask ${past.range > WIDEST ? 'brought no answer' : `landed under it (${past.range})`}`);
    else if (!past.same) fail(`map: a press past the widest ask asked for more (${asked(past.before)} → ${asked(past.after)})`);
    const under = await underWidest(page);
    say(`${under.presses} press${under.presses === 1 ? '' : 'es'} of + to ${under.range}, under ${WIDEST} (${await level()})`);
    if (!under.ok || (await level()) !== 'universe') return fail(`map: + never brought the chart under the widest ask at the universe level (${under.range}, ${await level()})`);

    // 6. the universe level's answers there, timed, and the chunks
    const wide = await pressTurns(page, ['+', '-']);
    const u = await timed();
    say(`the universe level (${await level()}), the table full: ${wide.answers} answers over ${wide.presses} presses of + and −, a median of ${ms(u.ms)} ms (bound ${BOUND})`);
    say(`the chunks of its work, the last ${MORE}: a median of ${ms(u.settle)} ms (bound ${BOUND})`);
    if (!wide.ok) fail(`map: at the universe level, a press brought no answer in ${WAIT / 1000} s (${wide.answers} of ${MORE})`);
    if (u.ms > BOUND) fail(`map: the universe level’s answer, the table full, takes ${ms(u.ms)} ms (bound ${BOUND})`);
    if (u.settle > BOUND) fail(`map: a chunk of the chart’s work takes ${ms(u.settle)} ms (bound ${BOUND})`);

    // 7. a place you know past the widest ask, never asked for out there
    const cap = await pastAsk(page);
    say(`${RIM.length + 1} places known past the widest ask (${cap.told} new), the wheel out to ${cap.range}: ${asked(cap.first)} at first, ${cap.settled ? 'settled' : 'never settled'}${cap.past ? `, then one press of ${cap.past.key} to ${cap.past.range}: ${asked(cap.past.after)}` : ''}; the watch saw ${cap.seen.join(' ') || 'nothing'} asked for; ${OUT} ${cap.asked ? `ASKED FOR${cap.drawn ? ' (drawn)' : ''}` : 'never asked for, nor drawn'}`);
    if (!cap.ok) fail(`map: past the widest ask, ${!cap.answered ? 'the wheel brought no answer' : !cap.settled ? 'the chart never settled with the rim’s three known' : 'a press past it brought no answer'} (${cap.range})`);
    if (cap.asked) fail(`map: ${OUT}, 40 sectors out, was asked of the pool past the widest ask`);
    return { neighbourhood: ms(n.ms), universe: ms(u.ms), chunks: ms(u.settle) };
  } finally {
    if (await page.$('.navmap').catch(() => null)) {
      await page.keyboard.press('Escape');
      if (!(await until(() => !document.querySelector('.navmap'), null, SLOW))) fail('map: Escape left the nav map open');
    }
  }
}
