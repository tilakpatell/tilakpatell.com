/* global window, requestAnimationFrame, performance */
// A body's air crossed between two frames (the coordinator's, from E2's dive): the ship flown at a generated moon, its
// air thin (0.2 of its radius), checked in a browser against a dev server already up:
//
//   node scripts/air-crossing-check.mjs [boost|cruise ...] [--url http://127.0.0.1:5173] [--shot dir]
//
// With none named, both. Each opens the universe map at low, goes by hyperspace to Clecaecal III (E:1,0:256:3:2, an
// icy moon of a giant, its radius 7.6, its air 1.5 deep), waits there, then puts the ship just short of its air
// flying at its middle (sceneLanding.js's diveAt), the throttle held:
//   boost   at the boost, held: the air takes it, the dive (it's too fast to land, so the rough one), not the map's
//           crash. In software GL a frame is long enough to cross the air and meet the solid in one step, which was
//           the crash: entry.js's entering() tested where the ship was, not the segment it flew, and the step's
//           crash was handled before the air was asked (scene.js)
//   cruise  at the cruise: the dive, as it always was
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many FAILs.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5173')).replace(/\/$/, '');
const shotDir = flag('shot') ? resolve(flag('shot')) : null;
const RUNS = { boost: 12, cruise: 3.3 };
const asked = argv.filter((a, i) => a in RUNS && !String(argv[i - 1] ?? '').startsWith('--'));
const MOON = 'E:1,0:256:3:2';
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
if (shotDir) await mkdir(shotDir, { recursive: true });

async function run(name) {
  const { browser, page, errors } = await openUniverse(url);
  const until = async (fn, arg, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await page.evaluate(fn, arg)) return true;
      await page.waitForTimeout(500);
    }
    return false;
  };
  try {
    if (!(await until((id) => Boolean(window.__universeDebug.places.resolve(id)), MOON, 300000))) return say(false, `${name}: ${MOON} never loaded`);
    await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), MOON);
    const there = await until(
      (id) => {
        const d = window.__universeDebug;
        const b = d.landing.ball(id);
        const s = d.state.ship;
        return Boolean(b) && !d.state.jump && !d.state.auto && Math.hypot(s.x - b.at[0], s.y - b.at[1], s.z - b.at[2]) < 200;
      },
      MOON,
      400000,
    );
    if (!there) return say(false, `${name}: never came to ${MOON}`);
    await page.waitForTimeout(15000); // (the trip's own frames over: the page's jump, the arrival)
    const got = await page.evaluate(
      async ({ id, speed, boost }) => {
        const d = window.__universeDebug;
        const b = d.landing.ball(id);
        if (!d.landing.diveAt(id, speed, [1, 0, 0.3])) return { skipped: 'diveAt would not' };
        d.state.keys.up = true;
        d.state.keys.boost = boost;
        const t0 = performance.now();
        let frames = 0;
        while (performance.now() - t0 < 30000) {
          await new Promise((done) => requestAnimationFrame(() => done()));
          frames++;
          const st = d.landing.state();
          if (d.state.crash) return { outcome: 'crash', id: d.state.crash.id ?? null, frames, r: b.r };
          if (st.diving) return { outcome: 'dive', how: st.how, frames, r: b.r };
        }
        return { outcome: 'nothing', frames, r: b.r };
      },
      { id: MOON, speed: RUNS[name], boost: name === 'boost' },
    );
    if (got.skipped) return say(false, `${name}: ${got.skipped}`);
    if (shotDir) {
      await page.waitForTimeout(1200);
      await page.screenshot({ path: join(shotDir, `air-crossing-${name}.png`) });
    }
    say(got.outcome === 'dive', `${name}: flown at Clecaecal III (r ${got.r.toFixed(1)}): ${got.outcome === 'dive' ? `the air takes it, the dive (${got.how})` : got.outcome === 'crash' ? `the map's crash into ${got.id}` : 'nothing'}, after ${got.frames} frame${got.frames === 1 ? '' : 's'}`);
  } catch (e) {
    say(false, `${name}: ${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${name}: no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

for (const name of asked.length ? asked : Object.keys(RUNS)) await run(name);
process.exit(failed);
