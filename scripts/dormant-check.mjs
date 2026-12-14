/* global window, document, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame */
// A unique part after a skill reset (lane 2, slice 8), checked in a browser against a dev server already up:
//
//   node scripts/dormant-check.mjs [flight|galaxy|yard|tablet ...] [--url http://127.0.0.1:5188] [--shot dir]
//
// With none named, all ten.
//   flight, galaxy  in flight (the universe map's Falcon, the galaxy's X-wing), with the Blue sky cluster fitted and
//                   the rest of the loadout filling the reactor to within less than its 1 MW: no skill, it is
//                   dormant, its line the stock rack's; the skill retaken, there's no room, so it stays dormant and
//                   a round fired is the stock one; a bigger reactor (the Reactor at Mk II), and it's live.
//   yard, tablet    the Shipyard (1280 × 720, and a tablet at 1024 × 768 by touch), the cluster bought and fitted,
//                   its skill not taken: its row in the Ordnance says “Needs its skill”, seen (a box inside the
//                   screen, shown, on top at its middle), its picture taken.
//   hud, galaxy-hud, hud-tablet, hud-portrait, galaxy-hud-tablet
//                   in flight on the ordnance line, dormant for its skill and then for power: the line's name is
//                   what fires, and the mark beside it says “Blue sky cluster · Needs its skill” / “· Needs power”
//                   (the arms' block on a desk, beside the thumbs by touch, at 1024 × 768 and 744 × 1133), seen, clear
//                   of the reticle's ring and, by touch, of the rocker and every button; a picture of each.
//   strip           on a desk at 1280 × 800, 1440 × 900 and 1024 × 768, in a fight, the guns' block (its mark in)
//                   overlaps neither the hold's panel, the strip nor the powers, and is inside the screen.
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
const RUNS = ['flight', 'galaxy', 'yard', 'tablet', 'hud', 'galaxy-hud', 'hud-tablet', 'hud-portrait', 'galaxy-hud-tablet', 'strip'];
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

// ── the mark in flight (lane 2, slice 9): the line's name what fires, and beside it the dormant unique and why ──
// (on a desk the arms' block, by touch beside the thumbs; a fight's key pressed so the quiet HUD has them out)
const HUDS = {
  hud: { galaxy: false, viewport: { width: 1280, height: 720 }, touch: false },
  'galaxy-hud': { galaxy: true, viewport: { width: 1280, height: 720 }, touch: false },
  'hud-tablet': { galaxy: false, viewport: { width: 1024, height: 768 }, touch: true },
  'hud-portrait': { galaxy: false, viewport: { width: 744, height: 1133 }, touch: true },
  'galaxy-hud-tablet': { galaxy: true, viewport: { width: 1024, height: 768 }, touch: true },
};
async function hudMark(name) {
  const { galaxy, viewport, touch } = HUDS[name];
  const map = `${name} (${viewport.width} × ${viewport.height}${touch ? ', touch' : ''}): `;
  const store = touch ? { 'tp-universe-controls': JSON.stringify({ ad: 'strafe' }) } : null; // (the rocker out, to be kept clear of)
  const open = galaxy ? openGalaxy : openUniverse;
  const { browser, page, errors } = await open(url, { viewport, touch, store });
  try {
    for (const why of ['skill', 'power']) {
      await page.keyboard.press('3'); // (the ordnance line, a fight key: the quiet HUD has the guns out six seconds)
      const got = await page.evaluate(
        async ({ galaxy, tight, why, touch }) => {
          const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
          const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
          d.fit(tight[d.state.kind]);
          d.skills({ arms: why === 'skill' ? [] : ['crystal'] });
          const a = d.arms();
          a.select(2);
          d.hurt?.(5); // (a hit: the quiet HUD has the guns out a fight's while)
          for (let i = 0; i < 2; i++) await frame();
          await new Promise((done) => setTimeout(done, 400)); // (its fade in)
          await frame();
          const fight = document.querySelector('.hud-cluster')?.hasAttribute('data-fight') ?? null;
          const mark = document.querySelector(touch ? '.universe-weapon-sleep' : '.hud-arms-sleep');
          const box = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
          };
          const seen = (el) => {
            if (!el) return 'not there';
            const r = el.getBoundingClientRect();
            if (!(r.width > 0 && r.height > 0)) return 'no box';
            if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return `cut by the screen's edge (${Math.round(r.left)}, ${Math.round(r.top)} to ${Math.round(r.right)}, ${Math.round(r.bottom)})`;
            const cs = getComputedStyle(el);
            if (cs.display === 'none') return 'display none';
            if (cs.visibility !== 'visible') return 'hidden';
            let op = 1;
            for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
            if (op < 0.3) return `faint (opacity ${op.toFixed(2)})`;
            const let_ = [];
            for (let e = el; e; e = e.parentElement) {
              if (getComputedStyle(e).pointerEvents === 'none') {
                let_.push([e, e.style.pointerEvents]);
                e.style.pointerEvents = 'auto';
              }
            }
            const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
            for (const [e, v] of let_) e.style.pointerEvents = v;
            if (!top || !(top === el || el.contains(top))) return `under ${top ? top.className || top.tagName : 'nothing'}`;
            return 'seen';
          };
          // (what it must keep clear of: the reticle's ring, the rocker, and by touch every button in the grid)
          const ring = box(document.querySelector('.universe-reticle'));
          const rocker = box(document.querySelector('.universe-strafes'));
          const buttons = touch ? [...document.querySelectorAll('.universe-thumbs button')].map((b) => ({ cls: b.className, at: box(b) })).filter((b) => b.at) : [];
          return {
            id: a.id,
            hudName: touch ? a.name : (document.querySelector('.hud-arms-name')?.textContent ?? ''),
            name: mark?.querySelector(touch ? '.universe-weapon-sleep-name' : '.hud-arms-sleep-name')?.textContent ?? '',
            why: mark?.querySelector(touch ? '.universe-weapon-sleep-why' : '.hud-arms-sleep-why')?.textContent ?? '',
            seen: seen(mark),
            at: box(mark),
            ring,
            rocker,
            buttons,
            asleep: d.asleep(),
            fight,
          };
        },
        { galaxy, tight: TIGHT, why, touch },
      );
      const words = why === 'skill' ? 'Needs its skill' : 'Needs power';
      const meets = (a, b) => Boolean(a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b);
      const pad = (b, k) => b && { l: b.l - k, t: b.t - k, r: b.r + k, b: b.b + k };
      say(got.id === 'heavy' && got.asleep.includes('ordnance'), `${map}dormant for its ${why}: the stock rack fires (${got.id})`);
      say(got.hudName && !/Blue sky/.test(got.hudName), `${map}the line's name is what fires (“${got.hudName}”)`);
      say(got.name === 'Blue sky cluster' && got.why === words, `${map}the mark: “${got.name} · ${got.why}”`);
      say(got.seen === 'seen', `${map}and it's seen (${got.seen}; the fight's HUD ${got.fight ? 'out' : 'not out'})`);
      say(!meets(got.at, pad(got.ring, 8)), `${map}clear of the reticle's ring${got.ring ? '' : ' (no ring drawn)'}`);
      if (touch) {
        say(Boolean(got.rocker) && !meets(got.at, got.rocker), `${map}clear of the rocker${got.rocker ? '' : ' (no rocker: FAIL, it should be out)'}`);
        const over = got.buttons.filter((b) => meets(got.at, b.at)).map((b) => b.cls);
        say(over.length === 0, `${map}over no button in the grid${over.length ? ` (${over.join(', ')})` : ''}`);
      }
      if (shotDir) {
        await page.keyboard.press('3');
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(shotDir, `dormant-mark-${name}-${why}.png`) });
      }
    }
  } catch (e) {
    say(false, `${map}${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${map}no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

// ── the guns out for a fight on a desk, clear of the hold (lane 2, slice 9): once the strip's frame stopped clipping
// them, they sat over the hold's panel at 1280 and 1024 wide. At each desk size, the arms' block in a fight (with the
// dormant mark, its widest) overlaps neither the hold, the strip nor the powers, and is inside the screen ──
const DESKS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
];
async function strip() {
  for (const viewport of DESKS) {
    const map = `the guns on a desk (${viewport.width} × ${viewport.height}): `;
    const { browser, page, errors } = await openUniverse(url, { viewport });
    try {
      const got = await page.evaluate(async (tight) => {
        const d = window.__universeDebug;
        const frame = () => window.__universe().frames(1);
        d.fit(tight[d.state.kind]);
        d.skills({ arms: [] });
        d.arms().select(2);
        d.hurt?.(5);
        for (let i = 0; i < 3; i++) await frame();
        await new Promise((done) => setTimeout(done, 500));
        await frame();
        const box = (s) => {
          const e = document.querySelector(s);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
        };
        return { fight: document.querySelector('.hud-cluster')?.hasAttribute('data-fight') ?? false, arms: box('.hud-arms'), hold: box('.universe-cargo'), row: box('.fc-quiet .hud-cluster-row'), powers: box('.hud-powers'), w: innerWidth, h: innerHeight };
      }, TIGHT);
      const meets = (a, b) => Boolean(a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b);
      const px = (b) => (b ? `${Math.round(b.l)}–${Math.round(b.r)} × ${Math.round(b.t)}–${Math.round(b.b)}` : 'none');
      say(got.fight && Boolean(got.arms), `${map}the fight's HUD out, the guns drawn (${px(got.arms)})`);
      say(Boolean(got.hold) && !meets(got.arms, got.hold), `${map}clear of the hold (${px(got.hold)})`);
      say(!meets(got.arms, got.row), `${map}clear of the strip (${px(got.row)})`);
      say(!meets(got.arms, got.powers), `${map}clear of the powers (${px(got.powers)})`);
      say(Boolean(got.arms) && got.arms.l >= 0 && got.arms.t >= 0 && got.arms.r <= got.w && got.arms.b <= got.h, `${map}inside the screen`);
      if (shotDir) await page.screenshot({ path: join(shotDir, `guns-desk-${viewport.width}.png`) });
    } catch (e) {
      say(false, `${map}${String(e.message ?? e).split('\n')[0]}`);
    } finally {
      say(errors.length === 0, `${map}no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
      await browser.close();
    }
  }
}

for (const name of asked.length ? asked : RUNS) {
  if (name === 'strip') await strip();
  if (HUDS[name]) await hudMark(name);
  if (name === 'flight') await flight(false);
  if (name === 'galaxy') await flight(true);
  if (name === 'yard') await yard(false);
  if (name === 'tablet') await yard(true);
}
process.exit(failed);
