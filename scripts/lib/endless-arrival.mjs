/* global window */
// The endless check's `arrival` step (universe-endless-check.mjs, lane 4b's):
// the gentle minute. A fresh visitor (a page of its own: no start link and
// no saved place, only a ship) loads the universe, and once the ship flies
// the step waits for the director's first event of the visit, by the
// scene's clock: it must come before 60 s of it (ARRIVAL.gentle), and be a
// gentle one that isn't big (director.js's `gentle` and `big` columns),
// never an ambush. The first pick comes 20 to 40 s in (ARRIVAL.first), which
// at the scene's most a frame (0.05 s) is 400 to 800 frames: so the wait
// gives up, failing, at 60 s of the scene's clock or 20 minutes of the
// wall's, whichever comes first, which holds the whole minute at one frame
// a second. Both clocks are printed when it ends, and it's shot
// (`arrival.jpg`), and its row recorded there. It is the check's one long wait.
//
// arrivalStep({ freshPage, quiet, record, base, quality, fail, shots }) → { kind, clock, wall } | undefined

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ARRIVAL, EVENTS } from '../../src/components/universe/director.js';

const WALL = 20 * 60 * 1000; // (the wall's cap, ms)

export async function arrivalStep({ freshPage, quiet, record, base, quality, fail, shots }) {
  await quiet(); // (the route's own page parked: one scene drawn at a time)
  const p = await freshPage();
  const t0 = Date.now();
  try {
    await p.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    // (the ship flying: made, and not held, jumping or on a course)
    const flies = await p
      .waitForFunction(
        () => {
          const d = window.__universeDebug;
          const s = d?.state;
          return Boolean(s?.ship) && !s.held && !s.jump && !s.auto && typeof d.events?.running === 'function';
        },
        null,
        { timeout: 600000, polling: 500 },
      )
      .then(() => true)
      .catch(() => false);
    if (!flies) return fail('arrival: the ship never flew');
    const c0 = await p.evaluate(() => window.__universeDebug.state.clock);
    // (the first registered of the visit; or none by 60 s of the scene's clock, or 20 minutes of the wall's)
    let first = null;
    let clock = c0;
    for (;;) {
      const r = await p.evaluate(() => {
        const d = window.__universeDebug;
        const on = d.events.running();
        return { clock: d.state.clock, first: on.length ? { kind: on[0].kind, big: on[0].big, at: on[0].at } : null, n: on.length };
      });
      clock = r.clock;
      if (r.first) {
        first = { ...r.first, n: r.n };
        break;
      }
      if (clock - c0 > ARRIVAL.gentle || Date.now() - t0 > WALL) break;
      await p.waitForTimeout(500);
    }
    const scene = +(clock - c0).toFixed(2);
    const wall = Math.round((Date.now() - t0) / 1000);
    mkdirSync(shots, { recursive: true });
    await p.screenshot({ path: join(shots, 'arrival.jpg'), type: 'jpeg', quality: 80 });
    await record('arrival', p); // (its row on its own page, lane 4c's ./endless-rows.mjs)
    if (!first) return fail(`arrival: no event by ${scene} s of the scene's clock (${wall} s of the wall's)`);
    const row = EVENTS[first.kind];
    const gentle = Boolean(row?.gentle) && !row.big && !first.big;
    console.log(`arrival   ${first.kind} at ${scene} s of the scene's clock (${wall} s of the wall's; the first pick due ${ARRIVAL.first.join(' to ')} s in), ${gentle ? 'gentle and not big' : 'NOT gentle'}, ${first.n} registered`);
    if (scene > ARRIVAL.gentle) fail(`arrival: ${first.kind} came at ${scene} s, past the gentle minute`);
    if (!gentle) fail(`arrival: the first event was ${first.kind}, which isn't gentle, or is big`);
    return { kind: first.kind, clock: scene, wall };
  } finally {
    await p.context().close();
  }
}
