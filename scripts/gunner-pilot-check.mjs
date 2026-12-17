/* global window, KeyboardEvent */
// A solo gunner's fight, recorded (the record: docs/superpowers/landed/combat-ui/2026-12-17-han-flies-when-you-gun-alone.md):
// the Falcon's gun seat taken with no human pilot (the dev hook, __universeDebug.gunner), the pair's pilot flying it
// (src/components/universe/ride/gunnerPilot.js), the hunters sent by the scene, and a bot on the guns that aims at the
// nearest foe in the arc (the dev hook again: only the aim wanted, the turret slewing at its own rate) and holds the
// trigger. Over `SECONDS` of the fight's own clock (in software GL a frame is about a second, the clock's steps
// capped), every frame read: the pilot's choice, the ship's speed, the foes in the arc and the gun's reach, shots,
// foes downed and shields; a strip of frames every `EVERY` seconds of the clock. A pair of TIEs
// is sent at the start, and again two seconds after the last is gone, as the lane's cost bench keeps its fight.
// With the dev server up (npx vite --port 5173):
//   node scripts/gunner-pilot-check.mjs [out dir] [quality]
//   SECONDS (30), EVERY (3), W, H (1280 × 720), PORT (5173), CHROME, BOT=0 (no bot aim: the turret held where the
//   seat starts it and the trigger held, so what comes into the sight is the pilot's doing alone)
// The bot's aim is the foe's true position this frame, nearest in the arc and the reach: no lead of its own (the
// seat's assist bends a shot onto the lead within its cone, as for a person), and the turret slews at its own rate.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? 'gunner-pilot';
const quality = process.argv[3] ?? 'low';
const SECONDS = Number(process.env.SECONDS ?? 30);
const EVERY = Number(process.env.EVERY ?? 3);
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('falcon'));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${process.env.PORT ?? 5173}/?quality=${quality}#/universe`, { timeout: 300000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__universeDebug?.state?.ship && window.__universeDebug.state.model, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__universeDebug.gunner('falcon'));
  await page.waitForFunction(() => window.__universeDebug.gunner()?.ridden, null, { timeout: 120000, polling: 250 });
  // the fight, as the lane's cost bench starts one (scripts/lib/hud-cost-scenes.mjs's pack): where the director would
  // send none, the seat's own ask (scene.js's SOLO_QUIET) waits, so the check sends a pair of TIEs at the ship
  await page.evaluate(() => window.__universeDebug.hunters.pack('empire', window.__universeDebug.state.ship, { size: 2, ace: false, kinds: ['tie', 'tie'], skill: 'regular', more: 0 }));
  // the bot's trigger: F held (ride.js keeps F in the seat)
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' })));

  // one frame, read in the page: the bot aims, then the fight as it stands
  const bot = process.env.BOT !== '0';
  const read = () =>
    page.evaluate((bot) => {
      const u = window.__universeDebug;
      const s = u.state;
      const d = u.gunner();
      const p = d.pilot;
      const sh = s.ship;
      // (the ship's frame: R = Ry(heading)·Rx(pitch)·Rz(−bank), rideRules.js's toWorld)
      const toWorld = ([x, y, z], { heading = 0, pitch = 0, bank = 0 }) => {
        const cb = Math.cos(-bank), sb = Math.sin(-bank);
        const x1 = cb * x - sb * y, y1 = sb * x + cb * y;
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        const y2 = cp * y1 - sp * z, z2 = sp * y1 + cp * z;
        const ch = Math.cos(heading), shh = Math.sin(heading);
        return [ch * x1 + shh * z2, y2, -shh * x1 + ch * z2];
      };
      const ax = [toWorld([1, 0, 0], sh), toWorld([0, 1, 0], sh), toWorld([0, 0, 1], sh)];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      let best = null;
      let bd = Infinity;
      let inArc = 0;
      const foes = (u.hunters?.targets ?? []).filter((f) => !f.prey);
      // (who went down: a foe gone from the targets since the last read that the hunters hold as dead, or no longer hold)
      const was = window.__gpFoes ?? new Set();
      const now = new Set(foes.map((f) => f.id));
      let down = 0;
      for (const id of was) if (!now.has(id)) {
        const h = (u.hunters?.live ?? []).find((x) => x.id === id || x.target?.id === id);
        if (!h || !h.alive) down += 1;
      }
      window.__gpFoes = now;
      // (the fight kept going for the whole run, as the cost bench keeps its own: a new pair two seconds after the last is gone)
      window.__gpQuiet = foes.length ? s.clock : (window.__gpQuiet ?? s.clock);
      if (!foes.length && s.clock - window.__gpQuiet > 2) {
        u.hunters.pack('empire', sh, { size: 2, ace: false, kinds: ['tie', 'tie'], skill: 'regular', more: 0 });
        window.__gpQuiet = s.clock;
      }
      for (const f of foes) {
        const r = [f.at.x - sh.x, f.at.y - sh.y, f.at.z - sh.z];
        const dist = Math.hypot(...r);
        const el = Math.asin(Math.max(-1, Math.min(1, dot(r, ax[1]) / dist)));
        if (dist < 40 && el >= -0.12 && el <= 1.45) {
          inArc += 1;
          if (dist < bd) {
            bd = dist;
            best = r;
          }
        }
      }
      if (best && bot) {
        // the bot's aim: the nearest in the arc, in the ship's frame (turret.js's aimOf)
        const l = [dot(best, ax[0]), dot(best, ax[1]), dot(best, ax[2])];
        const n = Math.hypot(...l);
        u.gunner('falcon', { y: Math.atan2(-l[0], -l[2]), p: Math.asin(l[1] / n) });
      }
      return { clock: s.clock, mode: p?.mode ?? null, speed: p?.speed ?? sh.speed, bank: p?.bank ?? 0, foes: foes.length, inArc, near: Number.isFinite(bd) ? bd : null, shots: d.shots, down, shield: s.shield, target: d.target };
    }, bot);

  const rows = [];
  const t0 = (await read()).clock;
  let nextShot = 0;
  let wall = Date.now();
  for (;;) {
    const r = await read();
    r.t = r.clock - t0;
    rows.push(r);
    if (r.t >= nextShot) {
      await page.screenshot({ path: `${out}/frame-${String(Math.round(nextShot)).padStart(2, '0')}s.png` });
      nextShot += EVERY;
    }
    if (r.t >= SECONDS || Date.now() - wall > 40 * 60 * 1000) break;
    await page.waitForTimeout(150);
  }
  wall = Date.now() - wall;

  // the numbers: share of the fight's clock with a foe in the arc and the reach, still, the pilot's choices
  let inArc = 0;
  let still = 0;
  let first = null;
  let downs = 0;
  const modes = {};
  for (let i = 1; i < rows.length; i++) {
    const dt = rows[i].t - rows[i - 1].t;
    if (rows[i - 1].inArc > 0) {
      inArc += dt;
      if (first === null) first = rows[i - 1].t;
    }
    if (rows[i - 1].speed < 0.5) still += dt;
    downs += rows[i].down;
    modes[rows[i - 1].mode] = (modes[rows[i - 1].mode] ?? 0) + dt;
  }
  const last = rows[rows.length - 1];
  const sum = { bot, seconds: +last.t.toFixed(1), frames: rows.length, wallSeconds: Math.round(wall / 1000), inArc: +(inArc / last.t).toFixed(2), firstInArc: first === null ? null : +first.toFixed(1), still: +still.toFixed(1), shots: last.shots - rows[0].shots, downs, shield: [rows[0].shield, last.shield], modes: Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, +v.toFixed(1)])), errors: errors.slice(0, 5) };
  writeFileSync(`${out}/fight.json`, JSON.stringify({ sum, rows }, null, 1));
  console.log(JSON.stringify(sum));
} finally {
  await browser.close();
}
