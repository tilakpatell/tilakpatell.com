/* global window, document, requestAnimationFrame */
// Gathering cargo with the ship, in a browser (src/components/universe/cargo/):
// out in the Expanse in the RV, it parks by a rock of the nearest asteroid
// field and takes the draw calls and frame time with nothing loose; presses E
// (ore breaks loose at the rock's face), moves the ship near the spill and
// waits for the tractor to draw it in to the hold and the gauge to say so;
// chips a rock with the guns' hits until a piece breaks off; has a ship shot
// down shed a canister; mines a lone rock of the lattice; salvages a mined-out
// moon's workings; fills the hold and checks the gauge warns; jettisons with K and the pad's
// View; and on a tablet,
// taps the prompt to mine. Draw calls and frame times with pieces loose are
// taken beside the ones with none. Pictures and a JSON of the numbers in
// --out (lab/cargo). Exit 1 on any miss.
//
//   node scripts/cargo-check.mjs [--url http://127.0.0.1:5173] [--out lab/cargo] [--quality low|mid] [--before] [--only touch|grade|tiers|map|workings|lone|lone-scan|ring|heal|park|still|shots|lump|meteor|meteor-cost]
//
// --only grade: the ore grades' step alone (the scan's readout and its course to a rich field, the
// autopilot there, a rich and a lean field's prompt, haul and tag, the course's size on a tablet)
// --only map: the nav map's step alone (a rich field marked after a scan, a lean one never, its list row's
// course; at 1280 × 800, 1024 × 768 and 744 × 1133)
// --only workings: a mined-out moon's workings alone (where a press's pieces break loose, their speed, the draws
// and triangles before and after: it runs on main's checkout too, with --url)
// --only lone-scan: the scan finds a rich lone rock at Mk I, its course parks in E's reach, its mark on the map, a pulse's time
// --only park: parked off a lone rock and an ice shard at 48 moments, the camera outside each as drawn (on main too)
// --only heal: a lone rock mined out keeps its chips; its rest ended, they clear and it's mined again
// --only ring: the band's dust in its ring: lit motes inside it, none over it, the draws and triangles at both (on main too)
// --only lone: a lone rock flown at nose-on, the ship stopped at the face it's drawn with, inside its ball (on main too)
// --only still: parked as a course parks off a lone rock and an ice shard, left 10 s: untouched, unmoved (on main too)
// --only shots: the trigger held 10 s in a field: the hit test's own time a frame and its narrow raycasts (on main too)
// --only lump: a bolt at a lump past a field rock's old ball: a spark on it here, through it on main (on main too)
// --only meteor: a bolt at a lump past a meteor's old ball: popped here, through it on main (on main too)
// --only meteor-cost: a stream, 20 s: the meteors' collision step and their bolts' hit test a frame (on main too)
// --before: on a checkout without the cargo (main's), only the park, its
// numbers, E's press and its picture: the pictures before.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createHealStep } from './cargo-check-heal.mjs';
import { createParkStep } from './cargo-check-park.mjs';
import { createSteps } from './cargo-check-steps.mjs';
import { createFaceSteps } from './cargo-check-face.mjs';
import { createShotsStep } from './cargo-check-shots.mjs';
import { createMeteorSteps } from './cargo-check-meteor.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[++i];
}
const OUT = resolve(ROOT, typeof args.out === 'string' ? args.out : 'lab/cargo');
const BEFORE = Boolean(args.before);
const Q = typeof args.quality === 'string' ? args.quality : 'low'; // (--quality mid: the tier most desktops fly at)
const ONLY = typeof args.only === 'string' ? args.only : null; // (--only touch: the touch screen's step alone)

// ── the server: the dev server, as market-check.mjs starts it ──
const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 60000) throw new Error('the dev server never answered');
    await new Promise((r) => setTimeout(r, 300));
  }
}

const exe = args.chromium ?? process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
await mkdir(OUT, { recursive: true });
let failed = 0;
const numbers = {};
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};
const pass = (what) => console.log(`ok   ${what}`);
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms, polling: 250 }).then(() => true, () => false);

// the map, flying the RV out past the Core, sectors loaded round it
// (mk: the RV's tier, every system, granted in the wallet (economy.grant, the page's tiers, so nothing resets
// it): Mk III unless said, where a press always breaks off a unit or more (market/yields.js's YIELD_TIER))
async function open(viewport, touch = false, { mk = 3 } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript((q) => {
    localStorage.setItem('tp-intro', '1');
    localStorage.setItem('tp-start', '"universe"');
    localStorage.setItem('tp-quality', JSON.stringify(q));
    localStorage.setItem('tp-universe-ship', '"rv"');
    window.__tpKeepFrames = true;
    // (a standard pad, plugged in and at rest, its buttons pressed by the check: __pad(i, down))
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'check pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    window.__pad = (i, down) => {
      buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 };
      pad.timestamp += 1;
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null], configurable: true });
  }, Q);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`page error: ${e.message}`));
  await page.goto(`${base}/?quality=${Q}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__universeDebug?.state?.model, null, { timeout: 300000, polling: 250 });
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  if (!(await until(page, () => [...window.__universeDebug.expanse.sectors().values()].some((s) => s.extras?.field?.length), null, 300000))) throw new Error('no field loaded');
  if (mk > 1) {
    await until(page, () => Boolean(window.__universeDebug.economy?.grant), null, 60000);
    await page.evaluate((mk) => {
      const systems = ['engines', 'pulse', 'hyperdrive', 'shields', 'scanner', 'hold', 'reactor'];
      window.__universeDebug.economy.grant(systems.flatMap((s) => Array.from({ length: mk - 1 }, (_, i) => `tier:rv:${s}:${i + 2}`)));
    }, mk);
    if (!(await until(page, (mk) => (window.__universeDebug.core().tiers.engines ?? 1) === mk, mk, 60000))) throw new Error(`the RV not at Mk ${mk}`);
  }
  await page.waitForTimeout(3000);
  return { ctx, page };
}

// a rock of the nearest field, and a park `off` units from its skin, facing it (heading 0 faces −z)
const parkByRock = (page, off) =>
  page.evaluate(async (off) => {
    const d = window.__universeDebug;
    const { fieldRocks } = await import('/src/components/universe/things/layout.js');
    const s = d.state.ship;
    let best = null;
    for (const sec of d.expanse.sectors().values())
      for (const r of sec.extras?.field ?? []) {
        const dd = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
        if (!best || dd < best.dd) best = { r, dd };
      }
    const row = best.r;
    const rocks = fieldRocks(row, 48).map((q) => ({ at: [row.at[0] + q.x, row.at[1] + q.y, row.at[2] + q.z], r: (q.r * row.size) / 60 }));
    const rock = rocks.sort((a, b) => b.r - a.r)[3];
    d.teleport(rock.at[0], rock.at[1] + 2, rock.at[2] + rock.r + off, 0, 0);
    return { id: row.id, rock };
  }, off);

// the frame: median ms over n frames, and the draw calls of the last
const frames = (page, n = 40) =>
  page.evaluate(
    (n) =>
      new Promise((res) => {
        const ts = [];
        const tick = (t) => {
          ts.push(t);
          if (ts.length <= n) requestAnimationFrame(tick);
          else {
            const dts = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b);
            res({ ms: +dts[Math.floor(dts.length / 2)].toFixed(1), calls: window.__universe().calls, triangles: window.__universe().triangles });
          }
        };
        requestAnimationFrame(tick);
      }),
    n,
  );
const debug = (page, fn, arg) => page.evaluate(fn, arg);
const hold = (page) => debug(page, () => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used);

async function tiers() {
  numbers.tiers = {};
  for (const [mk, skip] of [[1, 0], [3, 3]]) {
    const { ctx, page } = await open({ width: 1280, height: 800 }, false, { mk });
    const picks = (await debug(page, async () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const { fieldRocks } = await import('/src/components/universe/things/layout.js');
      return [...d.expanse.sectors().values()]
        .flatMap((sec) => sec.extras?.field ?? [])
        .filter((r) => r.kind === 'field')
        .sort((a, b) => Math.hypot(a.at[0] - s.x, a.at[2] - s.z) - Math.hypot(b.at[0] - s.x, b.at[2] - s.z))
        .slice(0, 6)
        .map((row) => {
          const q = fieldRocks(row, 48).map((k) => ({ at: [row.at[0] + k.x, row.at[1] + k.y, row.at[2] + k.z], r: (k.r * row.size) / 60 })).sort((a, b) => b.r - a.r)[3];
          return { id: row.id, name: row.name, rock: q };
        });
    })).slice(skip, skip + 3);
    const per = [];
    let dust = 0;
    for (const f of picks) {
      await debug(page, (f) => {
        const d = window.__universeDebug;
        const h = d.market().hold('rv', d.state.core.hold);
        for (const g of h.goods()) h.remove(g.id, g.n);
        d.teleport(f.rock.at[0], f.rock.at[1] + 2, f.rock.at[2] + f.rock.r + 16, 0, 0);
      }, f);
      await until(page, (id) => window.__universeDebug.thingPlay.near()?.id === id, f.id, 60000);
      for (let i = 0; i < 5; i++) {
        const before = await debug(page, () => ({ ids: window.__universeDebug.cargo.debug.drift.pieces.map((p) => p.id), held: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used }));
        await page.keyboard.press('e');
        await page.waitForTimeout(900);
        const after = await debug(page, (was) => {
          const d = window.__universeDebug;
          const fresh = d.cargo.debug.drift.pieces.filter((p) => !was.ids.includes(p.id) && /iron|titanium/.test(p.good)).length;
          return { n: fresh + (d.market().hold('rv', d.state.core.hold).used - was.held), note: d.state.note?.text ?? '' };
        }, before);
        per.push(after.n);
        if (after.n === 0 && /dust/i.test(after.note)) {
          // (the first press that broke off nothing, its line on screen: the prompt's note, waited for)
          if (!dust) {
            await until(page, () => /dust/i.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 3000);
            await debug(page, () => (window.__universeDebug.state.note.until += 10)); // (held up for the slow picture, as on the tablet)
            await page.screenshot({ path: join(OUT, `tier-mk${mk}-dust.png`) });
          }
          dust++;
        }
      }
    }
    await page.screenshot({ path: join(OUT, `tier-mk${mk}.png`) });
    const mean = +(per.reduce((a, n) => a + n, 0) / per.length).toFixed(2);
    const tierNow = await debug(page, () => window.__universeDebug.core().tiers.engines ?? 1);
    numbers.tiers[`mk${mk}`] = { tier: tierNow, presses: per.length, units: per, mean, dust };
    const fits = tierNow === mk && (mk === 1 ? per.every((n) => n <= 2) && mean < 1.5 : per.every((n) => n >= 1) && mean > 1.5);
    if (fits) pass(`at Mk ${mk === 1 ? 'I' : 'III'}, fifteen presses broke loose ${JSON.stringify(per)}: ${mean} a press (the yields' mean ${mk === 1 ? '0.825' : '1.725'})${dust ? `, ${dust} only dust, said so` : ''}`);
    else fail(`the presses at Mk ${mk}: ${JSON.stringify(numbers.tiers[`mk${mk}`])}`);
    await ctx.close();
  }
  // a Mk I tablet (1024 × 768): presses till one breaks off nothing, its line on screen
  const tab = await open({ width: 1024, height: 768 }, true, { mk: 1 });
  const rocks = await debug(tab.page, async () => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const { fieldRocks } = await import('/src/components/universe/things/layout.js');
    return [...d.expanse.sectors().values()]
      .flatMap((sec) => sec.extras?.field ?? [])
      .filter((r) => r.kind === 'field')
      .sort((a, b) => Math.hypot(a.at[0] - s.x, a.at[2] - s.z) - Math.hypot(b.at[0] - s.x, b.at[2] - s.z))
      .slice(0, 3)
      .map((row) => ({ id: row.id, rock: fieldRocks(row, 48).map((k) => ({ at: [row.at[0] + k.x, row.at[1] + k.y, row.at[2] + k.z], r: (k.r * row.size) / 60 })).sort((a, b) => b.r - a.r)[3] }));
  });
  // (goods aboard first, so the gauge shows a count: a dust press leaves its count and its line as they were)
  await debug(tab.page, () => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).add('iron', 3));
  await until(tab.page, () => document.querySelector('.universe-cargo')?.hasAttribute('data-goods'), null, 30000);
  const gauge = () => tab.page.evaluate(() => ({ count: document.querySelector('.universe-cargo-count')?.textContent.trim() ?? '', line: document.querySelector('.universe-cargo-line')?.textContent.trim() ?? '', shown: !document.querySelector('.universe-cargo')?.hidden }));
  let line = null;
  let pre = null;
  let post = null;
  for (const f of rocks) {
    if (line) break;
    await debug(tab.page, (f) => window.__universeDebug.teleport(f.rock.at[0], f.rock.at[1] + 2, f.rock.at[2] + f.rock.r + 16, 0, 0), f);
    await until(tab.page, (id) => window.__universeDebug.thingPlay.near()?.id === id, f.id, 60000);
    for (let i = 0; i < 5 && !line; i++) {
      // (the last press's pieces drawn in and its “took” line gone: the gauge at rest before this one)
      await until(tab.page, () => window.__universeDebug.cargo.loose() === 0, null, 30000);
      await tab.page.waitForTimeout(3000);
      const was = await gauge();
      await tab.page.keyboard.press('e');
      await tab.page.waitForTimeout(500);
      const shown = await tab.page.locator('.universe-prompt').innerText().catch(() => '');
      if (/dust/i.test(shown)) {
        line = shown.replace(/\s+/g, ' ').trim();
        pre = was;
        post = await gauge();
        // (the line is up its 3.5 s, but software GL takes seconds over a picture: held up for it, and only for it)
        await debug(tab.page, () => (window.__universeDebug.state.note.until += 10));
        await tab.page.screenshot({ path: join(OUT, 'tier-mk1-dust-tablet.png') });
      }
    }
  }
  numbers.tiers.tabletDust = line;
  numbers.tiers.tabletGauge = { before: pre, after: post };
  // (nothing came aboard: with goods already aboard, the hold's gauge the same before and after the press, no “+0”)
  if (pre && post && pre.shown && /^\d+\/\d+$/.test(pre.count) && Number(pre.count.split('/')[0]) > 0 && JSON.stringify(pre) === JSON.stringify(post) && !/\+\s*0\b/.test(post.line)) pass(`and with ${pre.count} aboard the hold's gauge is the same before and after it: count ${post.count}, line “${post.line}”, no “+0”`);
  else fail(`the gauge round a dust press: ${JSON.stringify({ pre, post })}`);
  if (line) pass(`on a Mk I tablet, a press that broke off nothing said so on screen: “${line}”`);
  else fail('on a Mk I tablet, no press broke off nothing in fifteen');
  await tab.ctx.close();
}

const { gradedSpot, navmap, workings, loneScan, ringDust } = createSteps({ open, debug, until, frames, pass, fail, numbers, OUT });
const { loneRock, parkedStill } = createFaceSteps({ open, debug, until, pass, fail, numbers, OUT, before: BEFORE });
const { shotsCost, lumpShot } = createShotsStep({ open, debug, until, pass, fail, numbers, OUT, before: BEFORE, tier: Q });
const { meteorLump, meteorCost } = createMeteorSteps({ open, debug, until, pass, fail, numbers, OUT, before: BEFORE, tier: Q });
const parkView = createParkStep({ open, debug, until, pass, fail, numbers, OUT });
const chipsHeal = createHealStep({ open, debug, until, pass, fail, numbers, OUT });

async function grades() {
  const { ctx, page } = await open({ width: 1280, height: 800 });
  const pick = await gradedSpot(page);
  if (!pick.rich) {
    fail(`no spot with a rich and a lean field in a scan's reach: ${JSON.stringify(pick)}`);
    await ctx.close();
    return;
  }
  // the scan, from beside the first of them (well off its rocks)
  await debug(page, (p) => window.__universeDebug.teleport(p.at[0], p.at[1] + p.size * 1.5, p.at[2] + p.size * 1.5, 0, 0), pick);
  await page.waitForTimeout(2500);
  await page.keyboard.press('z');
  const read = await until(page, () => document.querySelector('.survey-ore'), null, 30000);
  const line = await page.locator('.survey-ore').innerText().catch(() => '');
  await page.screenshot({ path: join(OUT, 'scan-grades.png') });
  // (a lean one by its name alone, never “· lean”; the lattice's lone rocks among them, so the lean field may be past the four)
  if (read && line.includes(`${pick.rich.name} · rich`) && !line.includes('· lean')) pass(`the scan's readout: “${line}” (${line.includes(pick.lean.name) ? `${pick.lean.name}, lean, by its name alone` : `${pick.lean.name}, lean, past the four`}, no “· lean”)`);
  else fail(`the scan's readout “${line}”, wanted ${pick.rich.name} · rich and no “· lean”`);
  numbers.grades = { scan: line };
  // the lead: the rich field's course in the readout (a lean one has none), pressed, the autopilot there
  const lean = await page.locator(`[aria-label="Set course to ${pick.lean.name}, rich ore"]`).count();
  const course = page.locator(`[aria-label="Set course to ${pick.rich.name}, rich ore"]`);
  const offered = (await course.count()) === 1 && lean === 0;
  const from = await debug(page, (f) => { const s = window.__universeDebug.state.ship; return Math.hypot(s.x - f.at[0], s.y - f.at[1], s.z - f.at[2]); }, pick.rich);
  const t0 = Date.now();
  if (offered) await course.click();
  // (under way: the autopilot, a jump or a hop, whichever the trip takes)
  const went = offered && (await until(page, () => { const st = window.__universeDebug.state; return Boolean(st.auto || st.jump); }, null, 15000));
  const by = went ? await debug(page, () => (window.__universeDebug.state.jump ? 'a jump' : 'the autopilot')) : 'neither the autopilot nor a jump seen';
  const came = offered && (await until(page, (f) => { const d = window.__universeDebug; const s = d.state.ship; return !d.state.auto && !d.state.jump && Math.hypot(s.x - f.at[0], s.y - f.at[1], s.z - f.at[2]) < f.size * 1.5; }, pick.rich, 240000));
  const trip = { from: Math.round(from), seconds: +((Date.now() - t0) / 1000).toFixed(1) };
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, 'lead-arrived.png') });
  // parked at the field's edge (places/park.js): its nearest rock's skin from the ship and from the camera,
  // and its middle in front of the camera
  const edge = await debug(page, async (id) => {
    const d = window.__universeDebug;
    const { fieldRocks } = await import('/src/components/universe/things/layout.js');
    const row = [...d.expanse.sectors().values()].flatMap((sec) => sec.extras?.field ?? []).find((r) => r.id === id);
    const s = d.state.ship;
    // (the camera in the map's own frame: the map's group is turned to keep the camera behind the ship)
    const cam = d.camera.getWorldPosition(new d.THREE.Vector3());
    let group = d.state.model?.group ?? null;
    while (group?.parent && group.parent !== d.scene) group = group.parent;
    if (group) group.worldToLocal(cam);
    const skin = (p) => Math.min(...fieldRocks(row, 240).map((q) => Math.hypot(p[0] - row.at[0] - q.x, p[1] - row.at[1] - q.y, p[2] - row.at[2] - q.z) - (q.r * row.size) / 60));
    const on = d.places.screen(id);
    const w = window.innerWidth;
    const h = window.innerHeight;
    return { ship: +skin([s.x, s.y, s.z]).toFixed(1), camera: +skin([cam.x, cam.y, cam.z]).toFixed(1), off: +Math.hypot(s.x - row.at[0], s.z - row.at[2]).toFixed(1), size: row.size, inView: Boolean(on && on.z > 0 && on.x > 0 && on.x < w && on.y > 0 && on.y < h), group: Boolean(group) };
  }, pick.rich.id);
  numbers.grades.edge = edge;
  if (edge.ship >= 16 && edge.camera >= 0 && edge.inView) pass(`arrived at the field's edge, ${edge.off} off its middle (its size ${Math.round(edge.size)}): the nearest rock's skin ${edge.ship} from the ship, ${edge.camera} from the camera, the field in view`);
  else fail(`the arrival at ${pick.rich.id}: ${JSON.stringify(edge)}`);
  numbers.grades.lead = { offered, by, came, ...trip };
  if (offered && came) pass(`the readout's course to ${pick.rich.name} (rich; none for ${pick.lean.name}) took the ship there (${by}): ${trip.from} units in ${trip.seconds} s`);
  else fail(`the lead to ${pick.rich.id}: ${JSON.stringify(numbers.grades.lead)}`);
  await page.locator('[aria-label="Dismiss survey"]').click().catch(() => {});
  for (const f of [pick.rich, pick.lean]) {
    await debug(page, async (f) => {
      const d = window.__universeDebug;
      const h = d.market().hold('rv', d.state.core.hold);
      for (const g of h.goods()) h.remove(g.id, g.n);
      const { fieldRocks } = await import('/src/components/universe/things/layout.js');
      const row = [...d.expanse.sectors().values()].flatMap((sec) => sec.extras?.field ?? []).find((r) => r.id === f.id);
      const rocks = fieldRocks(row, 48).map((q) => ({ at: [row.at[0] + q.x, row.at[1] + q.y, row.at[2] + q.z], r: (q.r * row.size) / 60 }));
      const rock = rocks.sort((a, b) => b.r - a.r)[3];
      d.teleport(rock.at[0], rock.at[1] + 2, rock.at[2] + rock.r + 16, 0, 0);
    }, f);
    const there = await until(page, (id) => window.__universeDebug.thingPlay.near()?.id === id, f.id, 60000);
    // (the prompt, once a sector's or a line's note has cleared off it)
    await until(page, (name) => document.querySelector('.universe-prompt')?.textContent.includes(name), f.name, 30000);
    const near = await debug(page, () => window.__universeDebug.thingPlay.near());
    const prompt = await page.locator('.universe-prompt').innerText().then((t) => t.replace(/\s+/g, ' ')).catch(() => '');
    await page.screenshot({ path: join(OUT, `prompt-${f.grade}.png`) });
    const ids = new Set(await debug(page, () => window.__universeDebug.cargo.debug.drift.pieces.map((p) => p.id)));
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('e');
      await page.waitForTimeout(1200);
    }
    // what broke loose, loose or already aboard, by its good
    const haul = await debug(page, (ids) => {
      const d = window.__universeDebug;
      const out = {};
      for (const p of d.cargo.debug.drift.pieces) if (!ids.includes(p.id)) out[p.good] = (out[p.good] ?? 0) + 1;
      for (const g of d.market().hold('rv', d.state.core.hold).goods()) out[g.id] = (out[g.id] ?? 0) + g.n;
      return out;
    }, [...ids]);
    numbers.grades[f.grade] = { id: f.id, name: f.name, prompt, haul };
    if (there && near?.grade === f.grade && prompt.includes(`${f.name} · ${f.grade}`) && Object.values(haul).reduce((a, n) => a + n, 0) >= 5) pass(`parked at a ${f.grade} field: “${prompt}”, five presses broke loose ${JSON.stringify(haul)}`);
    else fail(`the ${f.grade} field ${f.id}: near ${JSON.stringify(near)}, prompt “${prompt}”, haul ${JSON.stringify(haul)}`);
  }
  // from a distance, nose on each. The HUD names one place at a time (89c74777: while the aim is on a star, nothing
  // else is named for being near the nose), so the rich field, the trip's goal, is named “· rich”; the lean one may go
  // unnamed, and where it is named its tag is its name alone: no tag ever says “· lean”
  for (const f of [pick.rich, pick.lean]) {
    await debug(page, (f) => {
      const d = window.__universeDebug;
      d.teleport(f.at[0], f.at[1] + f.size * 0.6, f.at[2] + f.size * 6, 0, -0.1);
    }, f);
    const shown = await until(page, (name) => [...document.querySelectorAll('.universe-place-tag b')].some((b) => b.textContent.startsWith(name)), f.name, f.grade === 'rich' ? 60000 : 8000);
    const tags = await debug(page, () => [...document.querySelectorAll('.universe-place-tag b')].map((b) => b.textContent));
    const tag = tags.find((t) => t.startsWith(f.name)) ?? null;
    if (f.grade === 'rich') await page.screenshot({ path: join(OUT, 'tag-rich.png') });
    numbers.grades[`tag-${f.grade}`] = tag;
    const lean = tags.filter((t) => t.includes('· lean'));
    if (f.grade === 'rich') {
      if (shown && tag === `${f.name} · rich`) pass(`its tag from ${Math.round(f.size * 6)} off: “${tag}”`);
      else fail(`the rich field's tag: “${tag}”, wanted “${f.name} · rich”`);
    } else if (!lean.length && (tag === null || tag === f.name)) pass(`the lean field from ${Math.round(f.size * 6)} off: ${tag ? `its tag “${tag}”, its name alone` : 'not named while the aim is on a star (the HUD names one place)'}, and no tag says “· lean”`);
    else fail(`the lean field's tags: ${JSON.stringify({ tag, lean })}`);
  }
  // J at a field: off as it ships (state.jumpToFields, pacing's call), the nose on one 3,000 off; then on, the
  // aim takes it, J's line names it rich, and J jumps out at its edge
  const jFrom = await debug(page, (f) => {
    const d = window.__universeDebug;
    d.state.jumpToFields = false;
    d.teleport(f.at[0], f.at[1], f.at[2] + 3000, 0, 0);
    return 3000;
  }, pick.rich);
  await page.waitForTimeout(3000);
  const offAim = await debug(page, () => window.__universeDebug.state.aim ?? null);
  await page.screenshot({ path: join(OUT, 'j-off.png') });
  if (offAim !== pick.rich.id) pass(`J's aim with the switch off, as it ships: not the field (${offAim ?? 'nothing'})`);
  else fail(`J's aim took ${pick.rich.id} with the switch off`);
  // (on: the aim takes the field where the nose is truer on it than on any star in the cone, as aim.js weighs a
  // system as near, places/scenePlaces.js's fieldTargets: so round it, 3,000 off, till a side has no star truer)
  await debug(page, () => (window.__universeDebug.state.jumpToFields = true));
  let aimed = false;
  let side = null;
  for (let k = 0; k < 8 && !aimed; k++) {
    await debug(page, ({ f, k }) => {
      const a = (k / 8) * 2 * Math.PI;
      const d = window.__universeDebug;
      d.teleport(f.at[0] + Math.sin(a) * 3000, f.at[1], f.at[2] + Math.cos(a) * 3000, a, 0);
    }, { f: pick.rich, k });
    aimed = await until(page, (id) => window.__universeDebug.state.aim === id, pick.rich.id, 6000);
    if (aimed) side = k;
  }
  await until(page, (name) => document.querySelector('.universe-prompt')?.textContent.includes(`Jump · ${name}`), pick.rich.name, 15000);
  const jLine = await page.locator('.universe-prompt').innerText().then((t) => t.replace(/\s+/g, ' ')).catch(() => '');
  await page.screenshot({ path: join(OUT, 'j-aim.png') });
  const j0 = Date.now();
  if (aimed) await page.keyboard.press('j');
  const jumped = aimed && (await until(page, (f) => { const d = window.__universeDebug; const s = d.state.ship; return !d.state.auto && !d.state.jump && Math.hypot(s.x - f.at[0], s.z - f.at[2]) < f.size * 1.5; }, pick.rich, 120000));
  const jSeconds = +((Date.now() - j0) / 1000).toFixed(1);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, 'j-arrived.png') });
  numbers.grades.j = { from: jFrom, side, aimed, line: jLine, jumped, seconds: jSeconds };
  if (aimed && jLine.includes(`Jump · ${pick.rich.name} · rich`) && jumped) pass(`J with the switch on: the aim took ${pick.rich.name} from ${jFrom} off (side ${side} of 8), “${jLine}”, and the jump came out at its edge in ${jSeconds} s`);
  else fail(`J at ${pick.rich.id}: ${JSON.stringify(numbers.grades.j)}`);
  await debug(page, () => (window.__universeDebug.state.jumpToFields = false));
  await ctx.close();
  // on a tablet, both ways up: the course to a rich field is a 44 px target, and the readout stands
  // clear of the hold gauge (the gauge given goods, so it's at its tallest)
  for (const [w, h] of [[1024, 768], [744, 1133]]) {
    const tab = await open({ width: w, height: h }, true);
    await debug(tab.page, (p) => {
      const d = window.__universeDebug;
      d.market().hold('rv', d.state.core.hold).add('iron', 3);
      d.teleport(p.at[0], p.at[1] + p.size * 1.5, p.at[2] + p.size * 1.5, 0, 0);
    }, pick);
    await until(tab.page, () => document.querySelector('.universe-cargo')?.hasAttribute('data-goods'), null, 30000);
    await tab.page.waitForTimeout(2500);
    await tab.page.locator('.survey-scan').tap({ force: true });
    await until(tab.page, () => document.querySelector('.survey-ore-course'), null, 30000);
    const box = await tab.page.locator('.survey-ore-course').first().boundingBox().catch(() => null);
    const [readout, gauge] = await Promise.all([tab.page.locator('.survey-readout').boundingBox().catch(() => null), tab.page.locator('.universe-cargo').boundingBox().catch(() => null)]);
    const meets = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const at = (r) => r && `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`;
    await tab.page.screenshot({ path: join(OUT, `lead-tablet-${w}x${h}.png`) });
    numbers.grades[`tablet-${w}x${h}`] = { course: box && { w: Math.round(box.width), h: Math.round(box.height) }, readout: at(readout), gauge: at(gauge) };
    if (box && box.height >= 44) pass(`on a ${w}×${h} tablet, the course to a rich field is ${Math.round(box.width)}×${Math.round(box.height)}`);
    else fail(`the ${w}×${h} tablet's course button: ${JSON.stringify(box)}`);
    if (readout && gauge && !meets(readout, gauge)) pass(`on a ${w}×${h} tablet, the readout (${at(readout)}) is clear of the hold gauge (${at(gauge)})`);
    else fail(`on a ${w}×${h} tablet, the readout ${at(readout)} meets the hold gauge ${at(gauge)}`);
    await tab.ctx.close();
  }
}

try {
  const { ctx, page } = ONLY ? { ctx: null, page: null } : await open({ width: 1280, height: 800 });
  if (page) {
  const park = await parkByRock(page, 14);
  await page.waitForTimeout(5000);
  numbers.still = await frames(page);
  pass(`parked by a rock of ${park.id} (${park.rock.r.toFixed(1)} across), ${Q}: ${numbers.still.ms} ms a frame, ${numbers.still.calls} draws, ${numbers.still.triangles} triangles with nothing loose`);
  const near = await debug(page, () => (window.__universeDebug.thingPlay ? window.__universeDebug.thingPlay.near() : null));
  if (!BEFORE) {
    if (near?.verb === 'mine') pass(`E's prompt there: ${near.verb} · ${near.name}`);
    else fail(`no Mine prompt by the rock: ${JSON.stringify(near)}`);
  }
  await page.screenshot({ path: join(OUT, 'park.png') });
  const was = await hold(page);
  await page.keyboard.press('e');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(OUT, 'mine.png') });
  if (BEFORE) {
    numbers.pressed = { hold: (await hold(page)) - was };
    pass(`E straight into the hold: +${numbers.pressed.hold}`);
  } else {
    const loose = await debug(page, () => window.__universeDebug.cargo.loose());
    if (loose > 0 && (await hold(page)) === was) pass(`E broke ${loose} loose at the rock's face, and nothing went straight into the hold`);
    else fail(`after E: ${loose} loose, the hold ${was} → ${await hold(page)}`);
    numbers.loose = await frames(page);
    numbers.looseDraws = await debug(page, () => window.__universeDebug.cargo.debug.draws());
    pass(`with ${loose} loose: ${numbers.loose.ms} ms a frame, ${numbers.loose.calls} draws (cargo's own: ${numbers.looseDraws})`);
    // closer: the tractor draws it in, the gauge says what came aboard
    await debug(page, () => {
      const d = window.__universeDebug;
      const p = d.cargo.debug.drift.pieces[0];
      d.teleport(p.at[0], p.at[1] + 1, p.at[2] + 6, 0, 0);
    });
    const took = await until(page, () => window.__universeDebug.cargo.loose() === 0, null, 120000);
    const line = await page.locator('.universe-cargo-line').innerText().catch(() => '');
    await page.screenshot({ path: join(OUT, 'gathered.png') });
    if (took && (await hold(page)) > was) pass(`the tractor drew it in: hold ${was} → ${await hold(page)}, the gauge “${await page.locator('.universe-cargo').innerText().then((t) => t.replace(/\s+/g, ' '))}”`);
    else fail(`not drawn in: ${await debug(page, () => window.__universeDebug.cargo.loose())} loose, hold ${await hold(page)}, line “${line}”`);
    // the sounds of it: each event's cue once (breaking loose, the beam taking it, aboard)
    const cues = await debug(page, () => window.__universeDebug.cargo.debug.cues());
    numbers.cues = cues;
    if (cues.loose === 1 && cues.tractor >= 1 && cues.aboard >= 1) pass(`its sounds played: ${JSON.stringify(cues)}`);
    else fail(`the cues after one press gathered: ${JSON.stringify(cues)}`);
    // (with the site's sound off: the next break plays nothing)
    await page.evaluate(() => localStorage.setItem('tp-sound', 'off'));
    const muted = await debug(page, () => window.__universeDebug.cargo.debug.cues().loose ?? 0);
    // the guns: three hits on the rock break a piece off (the bolt's way, as guns.step hands it)
    const before = await debug(page, () => window.__universeDebug.cargo.loose());
    const shot = await debug(page, (rock) => {
      const d = window.__universeDebug;
      d.teleport(rock.at[0], rock.at[1], rock.at[2] + rock.r + 30, 0, 0);
      const from = { x: rock.at[0], y: rock.at[1], z: rock.at[2] + rock.r + 29 };
      const to = { x: rock.at[0], y: rock.at[1], z: rock.at[2] };
      const hits = [];
      for (let i = 0; i < 3; i++) hits.push(d.cargo.hit(from, to));
      return hits.map((h) => h && { broke: h.broke });
    }, park.rock);
    const after = await debug(page, () => window.__universeDebug.cargo.loose());
    // the rock's face where it broke, close (its chip, the facets and the grain)
    await debug(page, (rock) => window.__universeDebug.teleport(rock.at[0] + 4, rock.at[1] + 3, rock.at[2] + rock.r + 16, 0.25, -0.1), park.rock);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(OUT, 'chipped.png') });
    numbers.close = await frames(page, 20);
    if (shot.every(Boolean) && shot[2].broke && after > before) pass(`three hits on the rock broke ${after - before} loose: “${shot[2].broke}”`);
    else fail(`the shots: ${JSON.stringify(shot)}, loose ${before} → ${after}`);
    // (from the mid tier up a field draws more than the low tier's 48 rocks: one past them is hit too)
    if (Q !== 'low') {
      const far = await debug(page, async (id) => {
        const d = window.__universeDebug;
        const { fieldRocksAt } = await import('/src/components/universe/cargo/rocks.js');
        const row = [...d.expanse.sectors().values()].flatMap((sec) => sec.extras?.field ?? []).find((r) => r.id === id);
        const rocks = fieldRocksAt(row, 96);
        const rock = rocks.slice(48).sort((a, b) => b.r - a.r)[0];
        const from = { x: rock.at[0], y: rock.at[1], z: rock.at[2] + rock.r + 20 };
        d.teleport(from.x, from.y, from.z + 1, 0, 0);
        const was = d.cargo.loose();
        const hits = [];
        for (let i = 0; i < 3; i++) hits.push(d.cargo.hit(from, { x: rock.at[0], y: rock.at[1], z: rock.at[2] }));
        return { k: rock.k, hits: hits.map((h) => Boolean(h)), broke: hits[2]?.broke ?? null, more: d.cargo.loose() - was };
      }, park.id);
      if (far.hits.every(Boolean) && far.more > 0) pass(`a rock past the low tier's 48 (number ${far.k + 1} of the field's) was hit and broke ${far.more} loose`);
      else fail(`a rock past the low tier's 48: ${JSON.stringify(far)}`);
    }
    const mutedAfter = await debug(page, () => window.__universeDebug.cargo.debug.cues().loose ?? 0);
    if (after > before && mutedAfter === muted) pass(`with the sound off, a break played nothing (loose cues ${muted} → ${mutedAfter})`);
    else fail(`with the sound off: loose cues ${muted} → ${mutedAfter}`);
    await page.evaluate(() => localStorage.removeItem('tp-sound'));
    // a ship shot down: the kills that shed (cargo/work.js's dropOf), one of them
    const shed = await debug(page, async () => {
      const d = window.__universeDebug;
      const { dropOf } = await import('/src/components/universe/cargo/work.js');
      let k = 0;
      while (!dropOf(`test:${k}`).length) k++;
      const s = d.state.ship;
      const was = d.cargo.loose();
      d.cargo.wreck([s.x, s.y, s.z - 5], `test:${k}`);
      return { was, now: d.cargo.loose() };
    });
    if (shed.now > shed.was) pass(`a ship shot down shed ${shed.now - shed.was}`);
    else fail(`nothing shed: ${JSON.stringify(shed)}`);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, 'shot.png') });
    // a lone rock of the lattice: E's prompt within reach of its skin
    const lone = await debug(page, async () => {
      const d = window.__universeDebug;
      const { THING_KINDS, thingRow } = await import('/src/components/expanse/shared/gen.js');
      const s = d.state.ship;
      let best = null;
      // (one clear of every field, so it's the nearest thing to mine there)
      const fields = [...d.expanse.sectors().values()].flatMap((sec) => [...(sec.extras?.field ?? []), ...(sec.extras?.icefield ?? [])]);
      const clear = (at) => fields.every((f) => Math.hypot(f.at[0] - at[0], f.at[1] - at[1], f.at[2] - at[2]) > f.size * 1.2 + 400);
      for (const sec of d.expanse.sectors().values()) {
        const th = sec.things;
        for (let i = 0; i < (th?.count ?? 0); i++) {
          if (THING_KINDS[th.kind[i]].kind !== 'rock') continue;
          const at = [sec.origin[0] + th.at[i * 3], sec.origin[1] + th.at[i * 3 + 1], sec.origin[2] + th.at[i * 3 + 2]];
          const dd = Math.hypot(at[0] - s.x, at[1] - s.y, at[2] - s.z);
          if ((!best || dd < best.dd) && clear(at)) best = { dd, at, size: th.size[i], id: thingRow(sec, i).id };
        }
      }
      d.teleport(best.at[0], best.at[1], best.at[2] + best.size * 2.3 + 12, 0, 0);
      return best;
    });
    await until(page, (id) => window.__universeDebug.thingPlay.near()?.id === id, lone.id, 60000);
    const loneNear = await debug(page, () => window.__universeDebug.thingPlay.near());
    const l0 = await debug(page, () => window.__universeDebug.cargo.loose());
    // (mined with the pad's X, held a moment and let go; the prompt then names X, not E)
    await debug(page, () => window.__pad(2, true));
    const padMined = await until(page, (n) => window.__universeDebug.cargo.loose() > n, l0, 30000);
    await debug(page, () => window.__pad(2, false));
    await page.waitForTimeout(1500);
    const l1 = await debug(page, () => window.__universeDebug.cargo.loose());
    const cap = await until(page, () => document.querySelector('.universe-prompt-key')?.textContent === 'X', null, 30000);
    if (padMined && cap) pass(`a pad's X mined the lone rock, and the prompt says X while the pad's in use`);
    else fail(`the pad: mined ${padMined}, the prompt's key “${await page.locator('.universe-prompt-key').textContent().catch(() => '')}”`);
    await page.screenshot({ path: join(OUT, 'lone-rock.png') });
    if (loneNear?.id === lone.id && l1 > l0) pass(`a lone rock (${Math.round(lone.size)} across): “${loneNear.verb} · ${loneNear.name}”, ${l1 - l0} broke loose`);
    else fail(`the lone rock ${lone.id}: near ${JSON.stringify(loneNear)}, loose ${l0} → ${l1}`);
    // a full hold: the gauge warns, and E works nothing
    await debug(page, () => {
      const d = window.__universeDebug;
      const h = d.market().hold('rv', d.state.core.hold);
      h.add('scrap', h.free);
    });
    await until(page, () => document.querySelector('.universe-cargo')?.dataset.level === 'full', null, 30000);
    const full = await page.locator('.universe-cargo').getAttribute('data-level');
    await page.screenshot({ path: join(OUT, 'full.png') });
    if (full === 'full') pass(`full: the gauge “${await page.locator('.universe-cargo').innerText().then((t) => t.replace(/\s+/g, ' '))}”`);
    else fail(`the gauge's level with the hold full: ${full}`);
    // jettison in flight (K): the cheapest lot goes out behind the ship, isn't taken straight back, and is
    // gathered again once the ship has been away from it and comes back through it
    const dump0 = await debug(page, () => ({ used: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used, loose: window.__universeDebug.cargo.loose(), dumps: window.__universeDebug.cargo.debug.cues().dump ?? 0 }));
    const chip = await page.locator('.universe-cargo-dump').isVisible();
    await page.keyboard.press('k');
    await page.waitForTimeout(1500);
    const dump1 = await debug(page, () => ({ used: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used, loose: window.__universeDebug.cargo.loose(), dumps: window.__universeDebug.cargo.debug.cues().dump ?? 0, note: window.__universeDebug.state.note?.text ?? '', ids: window.__universeDebug.cargo.debug.drift.pieces.filter((p) => p.cast).map((p) => p.id) }));
    const out = dump0.used - dump1.used;
    // (the spill is behind the ship: turned round once they're out, the picture sees them drifting off)
    await debug(page, () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      d.teleport(s.x, s.y, s.z, (s.heading ?? 0) + Math.PI, -0.1);
    });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(OUT, 'jettison.png') });
    if (chip && out > 0 && dump1.loose - dump0.loose === out && /Jettisoned/.test(dump1.note) && dump1.dumps === dump0.dumps + 1) pass(`K jettisoned ${out} (the gauge's chip was up): “${dump1.note}”`);
    else fail(`the jettison: chip ${chip}, ${JSON.stringify({ dump0, dump1 })}`);
    await page.waitForTimeout(3000);
    const kept = await debug(page, () => window.__universeDebug.cargo.loose());
    if (kept === dump1.loose) pass(`the jettisoned pieces weren't taken straight back (${kept} loose)`);
    else fail(`the jettisoned pieces: ${dump1.loose} → ${kept} loose by the ship`);
    await debug(page, () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      d.teleport(s.x + 40, s.y, s.z, s.heading, 0);
    });
    await page.waitForTimeout(2500);
    await debug(page, (ids) => {
      const d = window.__universeDebug;
      // (the jettisoned pieces alone: others loose far off, at the lone rock, would pull the middle away)
      const ps = d.cargo.debug.drift.pieces.filter((p) => ids.includes(p.id));
      const c = ps.reduce((a, p) => [a[0] + p.at[0] / ps.length, a[1] + p.at[1] / ps.length, a[2] + p.at[2] / ps.length], [0, 0, 0]);
      d.teleport(c[0], c[1] + 1, c[2] + 5, 0, 0);
    }, dump1.ids);
    const regained = await until(page, (n) => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used >= n, dump0.used, 120000);
    if (regained) pass(`flown away and back through them, the jettisoned ${out} were gathered again`);
    else fail(`not gathered again: hold ${await hold(page)} of ${dump0.used}`);
    // the pad's View does what K does, read in fly() with lane F1's presses
    const view0 = await debug(page, () => ({ used: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used, dumps: window.__universeDebug.cargo.debug.cues().dump ?? 0 }));
    await debug(page, () => window.__pad(8, true));
    await page.waitForTimeout(600);
    await debug(page, () => window.__pad(8, false));
    await page.waitForTimeout(600);
    const view1 = await debug(page, () => ({ used: window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used, dumps: window.__universeDebug.cargo.debug.cues().dump ?? 0 }));
    if (view1.dumps === view0.dumps + 1 && view1.used < view0.used) pass(`a pad's View jettisoned once: hold ${view0.used} → ${view1.used}`);
    else fail(`the pad's View: ${JSON.stringify({ view0, view1 })}`);
    // a mined-out moon's workings, salvaged from inside the band round it: cargo-check-steps.mjs
    await workings(page);
    numbers.after = await frames(page);
  }
  await ctx.close();
  }

  // ore grades (market/yields.js's gradeOf): a scan names the rich and lean fields in reach; parked at a
  // rich one and a lean one, E's prompt says so, and five presses' haul at each is counted by its good
  if (!BEFORE && (!ONLY || ONLY === 'grade')) await grades();
  // a mined-out moon's workings alone (its draws and triangles, and where its pieces break loose: run on main too)
  if (ONLY === 'workings') {
    const w = await open({ width: 1280, height: 800 });
    await workings(w.page);
    await w.ctx.close();
  }
  // a mined-out rock's chips clear when its rest ends (cargo/heal.js): cargo-check-heal.mjs
  if (!BEFORE && (!ONLY || ONLY === 'heal')) await chipsHeal();
  // parked off a lone rock and an ice shard, the camera outside each as it's drawn (run on main too): cargo-check-park.mjs
  if (!ONLY || ONLY === 'park') await parkView({ before: BEFORE });
  // the band's dust in the ring: lit inside it, none over it, and the draws and triangles at both (run on main too)
  if (!ONLY || ONLY === 'ring') {
    const w = await open({ width: 1280, height: 800 });
    await ringDust(w.page, { before: BEFORE });
    await w.ctx.close();
    // (and on a 744×1133 tablet, by touch; RING_TABLET=0 leaves it out, for frame-time pairs)
    if (process.env.RING_TABLET !== '0') {
      const tab = await open({ width: 744, height: 1133 }, true);
      await ringDust(tab.page, { before: BEFORE, tag: '-tablet' });
      await tab.ctx.close();
    }
  }
  // the scan finds the lone rocks: named, a course that parks in E's reach, a mark on the map, a pulse's time
  if (!BEFORE && (!ONLY || ONLY === 'lone-scan')) await loneScan();
  // a lone rock flown at nose-on: the ship stops at the face it's drawn with (run on main too): cargo-check-face.mjs
  if (!ONLY || ONLY === 'lone') await loneRock();
  // parked off a lone rock and an ice shard as a course parks, left 10 s: untouched, unmoved (run on main too)
  if (!ONLY || ONLY === 'still') await parkedStill();
  // a field's rocks met where they're drawn: what the trigger held costs the hit test (run on main too): cargo-check-shots.mjs
  if (!ONLY || ONLY === 'shots') await shotsCost();
  if (!ONLY || ONLY === 'lump') await lumpShot();
  // a meteor met at its drawn face, a bolt's and the ship's (run on main too): cargo-check-meteor.mjs
  if (!ONLY || ONLY === 'meteor') await meteorLump();
  if (!ONLY || ONLY === 'meteor-cost') await meteorCost();
  // the nav map's rich fields: marked after a scan, never a lean one, and a course from the list
  if (!BEFORE && (!ONLY || ONLY === 'map')) await navmap();
  // mining by the ship's tier (market/yields.js's YIELD_TIER): at Mk I and at Mk III, fifteen presses on three
  // fresh fields each, the units each broke loose counted (a Mk I press now and then breaks off nothing)
  if (!BEFORE && (!ONLY || ONLY === 'tiers')) await tiers();

  // a touch screen (a tablet's: a phone is sent to the classic site): the prompt tapped mines, and the gauge sits clear of the stick
  if (!BEFORE && (!ONLY || ONLY === 'touch')) {
    const phone = await open({ width: 1024, height: 768 }, true);
    await parkByRock(phone.page, 14);
    await until(phone.page, () => document.querySelector('.universe-prompt')?.dataset.key === 'E', null, 60000);
    // (the prompt settled: still E's a moment on, nothing said over it)
    await phone.page.waitForTimeout(3000);
    await until(phone.page, () => document.querySelector('.universe-prompt')?.dataset.key === 'E', null, 60000);
    const was = await debug(phone.page, () => window.__universeDebug.cargo.loose());
    await phone.page.locator('.universe-prompt').tap({ force: true });
    await phone.page.waitForTimeout(1500);
    const now = await debug(phone.page, () => window.__universeDebug.cargo.loose());
    await phone.page.screenshot({ path: join(OUT, 'touch.png') });
    if (now > was) pass(`on a touch screen, a tap on the prompt mined: ${now - was} loose`);
    else fail(`the touch screen's tap: loose ${was} → ${now}`);
    // (the finger the last input: the line said as the rock comes in reach again names no key, a note no finger
    // presses, and the prompt after it reads as the button it is, its cap hidden, still a finger's)
    const noteTouch = await debug(phone.page, async () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      const back = { x: s.x, y: s.y, z: s.z, h: s.heading };
      d.teleport(s.x, s.y + 4000, s.z, s.heading, 0);
      await new Promise((r) => setTimeout(r, 1500));
      d.teleport(back.x, back.y, back.z, back.h, 0);
      for (let i = 0; i < 40 && !/Mine ·/.test(d.state.note?.text ?? ''); i++) await new Promise((r) => setTimeout(r, 100));
      return { touch: d.state.touchSeen === true, note: d.state.note?.text ?? null };
    });
    await until(phone.page, () => document.querySelector('.universe-prompt')?.dataset.key === 'E', null, 30000);
    const shownTouch = await phone.page.locator('.universe-prompt').innerText().then((t) => t.replace(/\s+/g, ' ').trim()).catch(() => '');
    await phone.page.screenshot({ path: join(OUT, 'touch-prompt.png') });
    if (noteTouch.touch && noteTouch.note && /^Mine · /.test(noteTouch.note) && /^Mine · /.test(shownTouch)) pass(`on a touch screen, the line said in reach names no key (“${noteTouch.note}”), and the prompt reads “${shownTouch}”, a finger's to press`);
    else fail(`the touch screen's prompt: ${JSON.stringify({ ...noteTouch, shownTouch })}`);
    // the gauge's Jettison chip by touch: goods aboard, the chip tapped, the lot gone behind the ship
    await debug(phone.page, () => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).add('iron', 3));
    await until(phone.page, () => document.querySelector('.universe-cargo')?.hasAttribute('data-goods'), null, 30000);
    await phone.page.screenshot({ path: join(OUT, 'touch-gauge.png') });
    const box = await phone.page.locator('.universe-cargo-dump').boundingBox();
    const h0 = await hold(phone.page);
    await phone.page.locator('.universe-cargo-dump').tap();
    const tapped = await until(phone.page, (n) => window.__universeDebug.market().hold('rv', window.__universeDebug.state.core.hold).used < n, h0, 30000);
    if (tapped && box && box.height >= 44) pass(`on a touch screen, the gauge's Jettison chip (${Math.round(box.width)}×${Math.round(box.height)}) dumped a lot: hold ${h0} → ${await hold(phone.page)}`);
    else fail(`the touch screen's Jettison: ${JSON.stringify({ tapped, box })}`);
    await phone.ctx.close();
  }
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  if (!ONLY) await writeFile(join(OUT, BEFORE ? 'numbers-before.json' : 'numbers.json'), JSON.stringify(numbers, null, 2));
  await browser.close();
  server?.kill();
}
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
