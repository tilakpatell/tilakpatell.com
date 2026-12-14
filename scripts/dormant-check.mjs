/* global window, document, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame */
// A unique part after a skill reset (lane 2, slice 8), checked in a browser against a dev server already up:
//
//   node scripts/dormant-check.mjs [flight|galaxy|yard|tablet ...] [--url http://127.0.0.1:5188] [--shot dir]
//
// With none named, all four.
//   flight, galaxy  in flight (the universe map's Falcon, the galaxy's X-wing), with the Blue sky cluster fitted and
//                   the rest of the loadout filling the reactor to within less than its 1 MW: no skill, it is
//                   dormant, its line the stock rack's; the skill retaken, there's no room, so it stays dormant and
//                   a round fired is the stock one; a bigger reactor (the Reactor at Mk II), and it's live.
//   yard, tablet    the Shipyard (1280 × 720, and a tablet at 1024 × 768 by touch), the cluster bought and fitted,
//                   its skill not taken: its row in the Ordnance says “Needs its skill”, seen (a box inside the
//                   screen, shown, on top at its middle), its picture taken.
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many FAILs.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openGalaxy, openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const shotDir = flag('shot') ? resolve(flag('shot')) : null;
const RUNS = ['flight', 'galaxy', 'yard', 'tablet'];
const asked = argv.filter((a, i) => RUNS.includes(a) && !String(argv[i - 1] ?? '').startsWith('--'));
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
if (shotDir) await mkdir(shotDir, { recursive: true });

// (the cluster, and the rest filling each ship's reactor to within less than its 1 MW: outfit.dormant.test.js's search)
const TIGHT = {
  xwing: { guns: 'burst', shields: 'fastcharge', fins: 'council', secondary: 'flak', ordnance: 'crystal' },
  falcon: { thrusters: 'rcs', guns: 'fusion', shields: 'fastcharge', fins: 'council', secondary: 'flak', ordnance: 'crystal' },
};

async function flight(galaxy) {
  const map = galaxy ? 'the galaxy: ' : 'the map: ';
  const { browser, page, errors } = galaxy ? await openGalaxy(url) : await openUniverse(url);
  try {
    const got = await page.evaluate(
      async ({ galaxy, tight }) => {
        const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
        const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
        const kind = d.state.kind;
        const line = async () => {
          for (let i = 0; i < 3; i++) await frame();
          const a = d.arms();
          a.select(2);
          return { id: a.id, asleep: d.asleep() };
        };
        d.fit(tight[kind]);
        d.skills({ arms: [] });
        const reset = await line();
        d.skills({ arms: ['crystal'] });
        const noRoom = await line();
        // (a round fired now: the stock rack's, a heavy round in flight)
        const flight = () => window.__fp.inFlight(galaxy ? '__galaxyDebug' : '__universeDebug').rounds;
        const before = flight();
        for (let i = 0; i < 30 && flight() <= before; i++) {
          d.state.fireBtn = true;
          await frame();
        }
        d.state.fireBtn = false;
        const fired = flight() > before;
        d.cores({ ...(d.state.tiers ?? {}), reactor: 2 });
        const room = await line();
        return { kind, reset, noRoom, fired, room };
      },
      { galaxy, tight: TIGHT },
    );
    const sleeps = (r) => r.id === 'heavy' && r.asleep.includes('ordnance');
    say(sleeps(got.reset), `${map}the cluster fitted, no skill: dormant, the line the stock rack (${got.reset.id}; asleep: ${got.reset.asleep.join(', ') || 'none'})`);
    say(sleeps(got.noRoom), `${map}the skill retaken with no room on the reactor: still dormant (${got.noRoom.id})`);
    say(got.fired, `${map}and a round fired then is the stock one (${got.fired ? 'a heavy round away' : 'none'})`);
    say(got.room.id === 'crystal' && !got.room.asleep.includes('ordnance'), `${map}the Reactor at Mk II: room for it, and it's live (${got.room.id})`);
  } catch (e) {
    say(false, `${map}${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${map}no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

async function yard(tablet) {
  const map = tablet ? 'the Shipyard on a tablet: ' : 'the Shipyard: ';
  const store = { 'tp-universe-ship': '"xwing"', 'tp-hangar-tab': '"shipyard"', 'tp-universe-loadout': JSON.stringify({ xwing: { ordnance: 'crystal' } }) };
  const { browser, page, errors } = await openUniverse(url, { viewport: tablet ? { width: 1024, height: 768 } : { width: 1280, height: 720 }, touch: tablet, store });
  try {
    // (the cluster bought, as it would have been with its skill, before a reset: the wallet's, then the page again)
    await page.evaluate(() => {
      const e = window.__universeDebug.economy;
      e.grant(['part:ordnance:crystal']);
      e.flush?.();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
    await page.waitForTimeout(1500);
    const yardEl = page.locator('.yz');
    for (let i = 0; i < 8 && !(await yardEl.count()); i++) {
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.keyboard.press('h');
      await page.waitForTimeout(2000);
    }
    await yardEl.waitFor({ timeout: 60000 });
    if (await yardEl.locator('.yl-back').count()) await yardEl.locator('.yl-back').click();
    await yardEl.locator('.yl-cat[data-slot="ordnance"]').click();
    await page.waitForTimeout(800);
    const row = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.yl-row')].find((el) => el.textContent.includes('Blue sky cluster'));
      const st = r?.querySelector('.yl-status');
      if (!st) return { text: '', kind: null, seen: 'not there' };
      st.scrollIntoView({ block: 'center' });
      const b = st.getBoundingClientRect();
      let seen = 'seen';
      if (!(b.width > 0 && b.height > 0)) seen = 'no box';
      else if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight) seen = 'cut by the screen’s edge';
      else if (getComputedStyle(st).visibility !== 'visible' || getComputedStyle(st).display === 'none') seen = 'hidden';
      else {
        const top = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
        if (!top || !(top === st || st.contains(top) || top.contains(st))) seen = `under ${top?.className || top?.tagName}`;
      }
      return { text: st.textContent.trim(), kind: st.dataset.kind, seen };
    });
    if (shotDir) await page.screenshot({ path: join(shotDir, `dormant-${tablet ? 'tablet' : 'yard'}.png`) });
    say(row.kind === 'dormant' && row.text === 'Needs its skill', `${map}the cluster's row says “${row.text}” (${row.kind})`);
    say(row.seen === 'seen', `${map}and it's seen (${row.seen})`);
  } catch (e) {
    say(false, `${map}${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${map}no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

for (const name of asked.length ? asked : RUNS) {
  if (name === 'flight') await flight(false);
  if (name === 'galaxy') await flight(true);
  if (name === 'yard') await yard(false);
  if (name === 'tablet') await yard(true);
}
process.exit(failed);
