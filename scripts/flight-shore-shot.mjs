/* global window, document, requestAnimationFrame */
// Pictures of a planet's shore from its flight (/fly/<planet>), low, for
// judging the sea's edge by eye and timing it: the ship comes down at
// <planet>@lat,lon, finds the nearest shore round it (a point at the sea's
// level with water 60 m one way and land the other, by the flight's dev hook
// __FLIGHT__), and hovers there. Through the dev server (npx vite --port 5188).
//
//   OUT=lab/shore node scripts/flight-shore-shot.mjs <planet>@lat,lon[@name] …
//   VIEWS=out,along,in,far,here,low,plant,eye … (from the land looking out; low over the water along the shore; from the
//                             sea looking in; from the land higher up, the shore running past a kilometre; over the spot itself, looking down ahead: a bank, a reef, no shore sought;
//                             low over the spot, looking ahead along the ground: what grows on it; the nearest
//                             plant of the ground cover, close by the ship's side; eye: there, out of the cockpit at a walker's 1.7 m)
//   CLEAR=1 …                 (a crash's furrow and rest circle cleared ahead of the seat before the shot)
//   TUFTS=off …               (the ground cover's tufts hidden: a before on the same page)
//   CRUISE=<m/s> …           (risen, the frames timed flown on at that speed 4 m over the ground: the cost of
//                             streaming; `landing`, the frames a tuft chunk came in on against the rest, and `flown`, metres)
//   POSE=x,z,ground …         (the plant and eye views' place, fixed: the same before and after)
//   QUALITY=low|mid|high …    (the device tier; mid by default)
//   WIDTH=1024 HEIGHT=768 TOUCH=1 …   (a tablet's screen, by touch)
//   LABEL=<word> …            (in the file's name: before, after)
//   FRAMES=<n> …             (frames timed after each shot, 180 by default; fewer where a frame takes seconds)
//   FREEZE=<ms> …             (the page's clock pinned there: the flight's events go by the wall clock, so every run meets the same weather)
//
// Each shot waits first for the ground to settle (none of its leaves flying or
// waiting to be made, at most two minutes, said if not), so no square is shot
// before its leaf is in.
// Each shot prints where it hovered, then the frame's draw calls and
// triangles, and the mean, the median and the worst of the frames after it.
// (Software GL's frames come in 16.7 ms steps: the mean is the finer measure.)

import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.env.OUT ?? 'lab/shore';
const base = process.env.BASE ?? 'http://127.0.0.1:5188';
const quality = process.env.QUALITY ?? 'mid';
const label = process.env.LABEL ? `-${process.env.LABEL}` : '';
const size = { width: Number(process.env.WIDTH ?? 1280), height: Number(process.env.HEIGHT ?? 720) };
const views = (process.env.VIEWS ?? 'out,along').split(',');
const frames = Number(process.env.FRAMES ?? 180);
mkdirSync(out, { recursive: true });
// the longest a shot waits for the ground to settle
const SETTLE_MS = 120000;
let failed = 0;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const arg of process.argv.slice(2)) {
  const [id, spot, name = ''] = arg.split('@');
  const ctx = await browser.newContext({ viewport: size, ...(process.env.TOUCH ? { hasTouch: true, isMobile: false } : {}) });
  await ctx.addInitScript((q) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-quality', q);
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-worlds', JSON.stringify('load'));
  }, quality);
  // (the page's clock pinned: the flight's events are by the wall clock, so every run meets the same weather)
  if (process.env.FREEZE) {
    await ctx.addInitScript((t0) => {
      const p0 = window.performance.now();
      Date.now = () => t0 + (window.performance.now() - p0);
    }, Number(process.env.FREEZE));
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
  try {
    await page.goto(`${base}/?quality=${quality}#/fly/${id}?at=${spot},0`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.__FLIGHT__ && window.__RUNTIME__?.status === 'on' && Number.isFinite(window.__FLIGHT__.groundUnder()), null, { timeout: 600000 });
    await page.waitForFunction(() => window.__FLIGHT__.stats().leaves > 60, null, { timeout: 180000 }).catch(() => {});
    await page.waitForFunction(() => !document.body.innerText.includes('Coming down over'), null, { timeout: 180000 }).catch(() => {});
    // (every kit model in before the ship moves: a leaf made before its kind's model is in keeps the code-built
    // stand-in for its life, a tree as a cone, and a shot must never show one)
    const t0 = Date.now();
    await page.waitForFunction(() => { const k = window.__FLIGHT__.stats().kit; return !k || k.ready === k.kinds.length; }, null, { timeout: 300000, polling: 500 }).catch(() => console.log(`note ${arg}: the kit's models not all in after 300 s`));
    await page.waitForTimeout(3000);
    // (the code-built stand-ins drawn for kinds the kit draws, once its models are in: none, or the shot says so;
    // a pool's free slots are scaled to nothing, so only a slot with a scale counts)
    const standIns = () => page.evaluate(() => { const k = window.__FLIGHT__.stats().kit; let n = 0; if (k) window.__FLIGHT__.scene.traverse((o) => { if (!o.isInstancedMesh || !o.visible || !k.kinds.some((kind) => o.name === `flight-${kind}`)) return; const a = o.instanceMatrix.array; for (let i = 0; i < o.count; i++) if (a[i * 16] || a[i * 16 + 1] || a[i * 16 + 2]) n++; }); return n; });
    // (what a player sees where they came down: the stand-ins left on the leaves made before the kit was in)
    const landed = await standIns();
    console.log(`kit ${arg}: in ${Math.round((Date.now() - t0) / 100) / 10} s after the first leaves, ${landed} stand-ins round the landing`);
    // (those leaves let go: the ship 6 km off till the ground there is in, so every leaf round a shot is made with the kit's models)
    if (landed) {
      const home = await page.evaluate(() => { const s = window.__FLIGHT__.ship; return { x: s.x, z: s.z, y: s.y }; });
      const away = { ...home, x: home.x + 6000 };
      await page.evaluate((p) => (window.__FLIGHT__.ship = { x: p.x, z: p.z, y: p.y + 200, speed: 0 }), away);
      await page.waitForTimeout(2000);
      await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).catch(() => {});
      for (let i = 0; i < 6; i++) {
        await page.evaluate((p) => (window.__FLIGHT__.ship = { x: p.x, z: p.z, y: p.y, speed: 0 }), home);
        await page.waitForTimeout(500);
      }
      await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).catch(() => {});
      await page.waitForTimeout(2000);
    }
    for (const v of views) {
      const plan = await page.evaluate(([v]) => {
        const f = window.__FLIGHT__;
        const s = f.ship;
        const sx = s.x;
        const sz = s.z;
        const level = f.scene.getObjectByName('flight-water')?.position.y ?? 0;
        // (plant: the nearest of the ground cover's plants, the kits' pools of Plant_, Fern_, Grass_ and
        // Clover_ over the sea's level, the ship hovering 3 m up 12 m to its side and 8 m short of it, so it stands by the ship)
        if (v === 'plant' || v === 'eye') {
          const root = f.scene.getObjectByName('flight-ground');
          let near = null;
          let wet = 0;
          f.scene.traverse((g) => {
            if (!/^kit:(Plant|Fern|Grass|Clover)_/.test(g.name ?? '')) return;
            g.traverse((m) => {
              if (!m.isInstancedMesh) return;
              const M = new m.matrixWorld.constructor();
              for (let i = 0; i < m.count; i++) {
                m.getMatrixAt(i, M);
                M.premultiply(m.matrixWorld);
                const [px, py, pz] = [M.elements[12] - root.position.x, M.elements[13] - root.position.y, M.elements[14] - root.position.z];
                if (M.elements[0] === 0 && M.elements[5] === 0) continue;
                if (py < level + 0.5) { wet++; continue; }
                const d = Math.hypot(px - sx, pz - sz);
                if (!near || d < near.d) near = { d, px, py, pz, name: g.name };
              }
            });
          });
          if (!near) return null;
          // (eye: the same place, out of the cockpit 1.7 m over the ground, a walker's eye)
          if (v === 'eye') return { plant: near.name, wet, level, x: near.px + 12, z: near.pz + 8, y: near.py + 1.7, yaw: 0, pitch: -0.03, cockpit: true };
          return { plant: near.name, wet, level, x: near.px + 12, z: near.pz + 8, y: near.py + 3, yaw: 0, pitch: -0.05 };
        }
        // (low: 6 m over the ground under the spot, looking ahead along it: what grows on it)
        if (v === 'low') return { x: sx, z: sz, y: Math.max(level, Number.isFinite(f.groundUnder()) ? f.groundUnder() : level) + 6, yaw: 0, pitch: -0.08 };
        // (here: 40 m over the ground or the sea under the spot, whichever is higher)
        if (v === 'here') return { x: sx, z: sz, y: Math.max(level, Number.isFinite(f.groundUnder()) ? f.groundUnder() : level) + 40, yaw: 0, pitch: -0.35 };
        // (the ground drawn under a point: the dev hook reads it under the ship, so the ship is put there a moment)
        const H = (x, z) => {
          f.ship = { x, z };
          return f.groundUnder();
        };
        // the nearest shore point: at the level, with water 60 m one way and land the other
        let pick = null;
        for (let r = 0; r <= 2500 && !pick; r += 40) {
          const n = Math.max(1, Math.round((2 * Math.PI * r) / 40));
          for (let k = 0; k < n && !pick; k++) {
            const x = sx + Math.cos((k / n) * 2 * Math.PI) * r;
            const z = sz + Math.sin((k / n) * 2 * Math.PI) * r;
            const h = H(x, z);
            if (!Number.isFinite(h) || Math.abs(h - level) > 1.5) continue;
            let lo = null;
            let hi = null;
            for (let a = 0; a < 16; a++) {
              const t = (a / 16) * Math.PI * 2;
              const q = H(x + Math.cos(t) * 60, z + Math.sin(t) * 60);
              if (!Number.isFinite(q)) continue;
              if (!lo || q < lo.h) lo = { h: q, t };
              if (!hi || q > hi.h) hi = { h: q, t };
            }
            if (lo && hi && lo.h < level - 2 && hi.h > level + 2) pick = { x, z, t: lo.t, hi: hi.h - level, lo: lo.h - level };
          }
        }
        f.ship = { x: sx, z: sz };
        if (!pick) return null;
        // (toward the water)
        const dx = Math.cos(pick.t);
        const dz = Math.sin(pick.t);
        if (v === 'out') return { ...pick, x: pick.x - dx * 120, z: pick.z - dz * 120, y: level + Math.max(40, pick.hi + 30), yaw: Math.atan2(-dx, -dz), pitch: -0.25 };
        // in: out over the sea, looking back at the land
        // far: from the land, higher and further back, the shore running out past a kilometre
        if (v === 'far') return { ...pick, x: pick.x - dx * 250, z: pick.z - dz * 250, y: level + Math.max(110, pick.hi + 90), yaw: Math.atan2(-dx, -dz) + 0.6, pitch: -0.12 };
                if (v === 'in') return { ...pick, x: pick.x + dx * 170, z: pick.z + dz * 170, y: level + 28, yaw: Math.atan2(dx, dz), pitch: -0.1 };
        // along: out over the water, looking along the shore with the land to one side
        return { ...pick, x: pick.x + dx * 45, z: pick.z + dz * 45, y: level + 12, yaw: Math.atan2(dz, -dx), pitch: -0.06 };
      }, [v]);
      if (!plan) {
        failed++;
        console.log(`FAIL ${arg}: no shore within 2.5 km`);
        continue;
      }
      // (POSE=x,z,ground: the plant and eye views from one place, the same before and after)
      if (process.env.POSE && (v === 'plant' || v === 'eye')) {
        const [px, pz, pg] = process.env.POSE.split(',').map(Number);
        Object.assign(plan, { x: px, z: pz, y: pg + (v === 'eye' ? 1.7 : 3) });
      }
      if (plan.cockpit) await page.keyboard.press('v');
      // (held there while the chase camera catches up)
      for (let i = 0; i < 12; i++) {
        await page.evaluate((p) => (window.__FLIGHT__.ship = { x: p.x, z: p.z, y: p.y, yaw: p.yaw, pitch: p.pitch, roll: 0, speed: 0 }), plan);
        await page.waitForTimeout(400);
      }
      // (the ground settled first: none flying or waiting to be made, so no square is shot before its leaf is in;
      // a leaf given up on never holds a shot past the time-out, which says so)
      const settled = await page.waitForFunction(() => { const s = window.__FLIGHT__.stats(); return s.flying === 0 && s.pending === 0 && (s.tufts?.waiting ?? 0) === 0; }, null, { timeout: SETTLE_MS, polling: 250 }).then(() => true, () => false);
      if (!settled) console.log(`note ${arg} ${v}: the ground still streaming after ${SETTLE_MS / 1000} s; shot as it stands`);
      const file = `${out}/${id.replace(/[:,]/g, '_')}${name ? `-${name}` : ''}${label}-${v}-${quality}${process.env.TOUCH ? '-touch' : ''}.png`;
      // (TUFTS=off: the tufts hidden before the shot and the frames, the same page's ground without them, a fair before)
      if (process.env.TUFTS === 'off') await page.evaluate(() => window.__FLIGHT__.scene.traverse((o) => { if (o.name === 'flight-tufts') o.visible = false; }));
      // (CLEAR=1: a crash's way cleared straight ahead of the seat, as an arrival would: a furrow 56 m long, 4 m
      // either side, and a rest circle of 8 m at its near end, by the flight's own ground.clear; the shot then shows what it took)
      if (process.env.CLEAR) {
        await page.evaluate((p) => window.__FLIGHT__.clear([{ a: [p.x, p.z - 70], b: [p.x, p.z - 14], r: 4 }, { a: [p.x, p.z - 14], r: 8 }]), plan);
        await page.waitForTimeout(1500);
      }
      const stood = await standIns();
      if (stood) {
        failed++;
        console.log(`FAIL ${arg} ${v}: ${stood} stand-ins drawn for the kit's kinds`);
      }
      await page.screenshot({ path: file, timeout: 180000 });
      // (CRUISE: risen off the ground first (S), so the flight, not the landing, owns the ship)
      if (Number(process.env.CRUISE ?? 0)) {
        await page.keyboard.press('s');
        await page.waitForTimeout(2500);
      }
      const frame = await page.evaluate(([n, cruise]) => new Promise((done) => {
        const gaps = [];
        const run = { on: [], off: [], landed: null, start: null, at: null };
        let last = 0;
        // (the frames a tuft chunk came in against the rest: their mean, and how many of them went over the p95)
        const mean = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null);
        const landing = (r, p95) => ({ flown: Math.round(Math.hypot(r.at[0] - r.start[0], r.at[1] - r.start[1])), landing: { frames: r.on.length, mean: mean(r.on), others: mean(r.off), overP95: r.on.filter((g) => g > p95).length } });
        const tick = (t) => {
          if (last) gaps.push(t - last);
          // (CRUISE: flown on at that speed, held 4 m over the ground drawn, the ground and the tufts streaming;
          // a frame over 50 ms the frame a tuft chunk came in is counted, with how far the ship went)
          if (cruise) {
            const f = window.__FLIGHT__;
            const g = f.groundUnder();
            f.ship = { speed: cruise, pitch: 0, roll: 0, ...(Number.isFinite(g) ? { y: g + 4 } : {}) };
            const landed = f.stats().tufts?.landed ?? 0;
            if (last) (landed !== run.landed ? run.on : run.off).push(t - last);
            run.landed = landed;
            run.start ??= [f.ship.x, f.ship.z];
            run.at = [f.ship.x, f.ship.z];
          }
          last = t;
          if (gaps.length < n) return requestAnimationFrame(tick);
          const i = window.__RUNTIME__?.gfx?.renderer?.info?.render;
          const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
          gaps.sort((a, b) => a - b);
          done({ calls: i?.drawCalls ?? i?.calls, tris: i?.triangles, mean: Math.round(mean * 10) / 10, median: Math.round(gaps[Math.floor(n / 2)]), p95: Math.round(gaps[Math.min(n - 1, Math.floor(n * 0.95))]), worst: Math.round(gaps[n - 1]), tufts: window.__FLIGHT__.stats().tufts ?? null, ...(cruise ? landing(run, gaps[Math.min(n - 1, Math.floor(n * 0.95))]) : {}) });
        };
        requestAnimationFrame(tick);
      }), [frames, Number(process.env.CRUISE ?? 0)]);
      if (plan.cockpit) await page.keyboard.press('v');
      frame.standIns = stood;
      console.log(file, JSON.stringify(plan), JSON.stringify(frame));
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${arg}: ${String(e.message ?? e).split('\n')[0]}`);
  }
  if (errors.length) console.log('errors:', errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
process.exit(failed);
