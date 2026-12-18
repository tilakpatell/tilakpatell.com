/* global window, document */
// The Star Destroyer as a capital ship, looked at in a browser (src/runtime/imperial/capital/): a
// boarding player spawned at each station, the helm taken and put over, the TIE Advanced launched,
// flown and landed back in its bay, a battery taken and fired, the ship's own batteries on a target, the
// engagement won and the ship lost (lib/capital/outcome.js). Each step is checked against the ship's own state (the tour's
// dev hook) and shot. A page error, a step that does not hold, or a view that never loads fails it.
//
//   node scripts/capital-check.mjs [--quality high] [--steps stations,helm,sortie] [--out lab/capital]
//     [--port 5299] [--size 1280x720] [--tablet 1180x820] [--tag new]   (--tablet: the touch step's screen, e.g. 3840x2160)
//
// Shots are <step>-<what>-<quality>-<tag>.jpg; the rows (the ship's numbers at each) go to report-<quality>-<tag>.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { TOUR_DECK } from '../src/runtime/imperial/deckStations.js';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const quality = String(args.quality ?? 'high');
const steps = String(args.steps ?? 'stations,helm,sortie,battery,attacks,damage,end,angles,touch').split(',');
// (on the owner's desktop the proof runner says where pictures go, OUT: what is written anywhere else is not collected)
const out = resolve(HERE, String(process.env.OUT ?? args.out ?? 'lab/capital'));
const port = Number(args.port ?? 5299);
const tag = String(args.tag ?? 'new');
const [sw, sh] = String(args.size ?? '1280x720').split('x').map(Number);
const screen = { width: sw || 1280, height: sh || 720 };
await mkdir(out, { recursive: true });

const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href); // (a file URL: a bare path is no import on Windows, where the desktop's proofs run)
process.chdir(HERE);
const server = await createServer({ root: HERE, server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), webgpu: false, adapter: adapterFor(), uncapped: false }) });
const ctx = await browser.newContext({ viewport: screen, screen });
ctx.setDefaultNavigationTimeout(300000);
await ctx.addInitScript(() => {
  const set = (k, v) => window.localStorage.setItem(k, v);
  set('tp-intro', '1');
  set('tp-sound', 'off');
  set('tp-worlds', JSON.stringify('load'));
  set('tp-software', JSON.stringify('on'));
  set('tp-tour', 'skipped');
  window.__tpNoShaderChecks = true;
});
const page = await ctx.newPage();
const errors = [];
const rows = [];
const fails = [];
page.on('pageerror', (e) => errors.push(String(e)));

const open = (query) => page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&${query}`, { waitUntil: 'domcontentloaded' });
const ready = () => page.waitForFunction(() => (document.querySelector('.imperial-tour[data-ready="true"]') || document.querySelector('.imperial-views button')) && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
const room = (id) => page.waitForFunction((want) => window.__imperialTour?.room?.()?.id === want && !document.querySelector('.imperial-status'), id, { timeout: 300000, polling: 250 }).then(() => true, () => false);
const state = () =>
  page.evaluate(() => {
    const t = window.__imperialTour;
    const ship = t.watch.ship();
    const cam = t.camera();
    return {
      room: t.room()?.id, station: t.watch.station, why: t.watch.why,
      eye: cam ? [cam.position.x, cam.position.z, cam.rotation.y].map((v) => Math.round(v * 100) / 100) : null,
      motion: ship.motion, course: ship.course, bay: ship.bay.phase, ready: ship.bay.ready, last: ship.last,
      turnMax: ship.helm.turnMax, speedMax: ship.helm.speedMax, pose: t.watch.pose, fighter: t.watch.fighter,
      prompt: document.querySelector('.hud-prompt')?.textContent?.trim() ?? null,
      helm: t.helm(), note: document.querySelector('.hud-foot [role=status]')?.textContent?.trim() ?? null,
    };
  });
const keys = (codes, on) => page.evaluate(([c, o]) => c.forEach((k) => window.__imperialTour.key(k, o)), [codes, on]);
// the ship's own clock run on by `seconds` (a frame in software can take a second: the watch's clock, not the wall's)
const run = (seconds) => page.evaluate((s) => new Promise((done) => {
  const w = window.__imperialTour.watch;
  const until = w.now + s;
  const tick = () => (w.now >= until ? done() : setTimeout(tick, 100));
  tick();
}), seconds);
async function shot(step, what, extra = {}) {
  const file = `${step}-${what}-${quality}-${tag}.jpg`;
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 84, timeout: 120000 });
  // (room and view: the names scripts/imperial-tour-sheets.mjs titles a tile by)
  const row = { room: step, view: what.replace(/-/g, ' '), quality, tag, shot: file, ...extra };
  rows.push(row);
  console.log(JSON.stringify(row));
}
const hold = (ok, what) => { if (!ok) { fails.push(what); console.error(`FAIL ${what}`); } };

try {
  if (steps.includes('stations')) {
    // (where the deck's table stands each: src/runtime/imperial/deckStations.js)
    const want = Object.fromEntries(Object.entries(TOUR_DECK.stations).map(([id, s]) => [id, [s.room, s.x, s.z]]));
    for (const [id, [where, x, z]] of Object.entries(want)) {
      await open(`station=${id}`);
      hold(await ready(), `station ${id} loads`);
      const s = await state();
      hold(s.room === where && s.station === id && Math.abs(s.eye[0] - x) < 0.02 && Math.abs(s.eye[1] - z) < 0.02, `spawns at ${id}: ${JSON.stringify(s.eye)} in ${s.room}, standing at ${s.station}`);
      await shot('station', id, { room: s.room, eye: s.eye, standing: s.station, prompt: s.prompt });
    }
  }
  if (steps.includes('helm')) {
    await open('station=command');
    hold(await ready(), 'the bridge loads');
    hold((await state()).prompt?.includes('Take the helm'), 'the command station offers the helm');
    await page.evaluate(() => window.__imperialTour.enter());
    const taken = await state();
    hold(taken.room === 'bridge' && taken.helm && taken.station === 'command' && taken.prompt?.includes('Leave the helm'), `the helm is taken on the bridge itself: ${taken.room}, ${taken.prompt}`);
    await shot('helm', 'taken-on-the-bridge', { motion: taken.motion });
    await keys(['KeyD', 'KeyW'], true);
    await run(4);
    const early = await state();
    await run(26);
    const s = await state();
    await keys(['KeyD', 'KeyW'], false);
    hold(Math.abs(s.eye[0]) < 0.02 && Math.abs(s.eye[1] + 4.4) < 0.02, `the keys steer the ship and do not walk the player: ${JSON.stringify(s.eye)}`);
    hold(early.motion.yawRate > 0 && early.motion.yawRate < s.turnMax, `the turn builds: ${early.motion.yawRate} after 4 s`);
    hold(s.motion.yawRate <= s.turnMax + 1e-9 && s.motion.yawRate > 0.9 * s.turnMax, `the turn holds at its limit: ${s.motion.yawRate} of ${s.turnMax}`);
    hold(s.motion.speed > 0 && s.motion.speed < 0.4 * s.speedMax, `half a minute is nowhere near full speed: ${s.motion.speed} of ${s.speedMax}`);
    hold(s.last?.by === 'player' && s.last.type === 'course', 'the course is the player’s order');
    hold(/Helm · \d{3}°/.test(s.note ?? ''), `the ship is read back: ${s.note}`);
    await shot('helm', 'hard-over', { motion: s.motion, course: s.course, yaw: s.pose.yaw, note: s.note });
    await page.evaluate(() => window.__imperialTour.enter());
    const left = await state();
    hold(!left.helm && left.station === null && left.prompt?.includes('Take the helm'), `the helm is given up where it was taken: ${left.prompt}`);
  }
  if (steps.includes('sortie')) {
    await open('station=hangar');
    hold(await ready(), 'the hangar loads');
    hold((await state()).prompt?.includes('Launch in the TIE Advanced'), 'the hangar station offers the launch');
    await shot('sortie', 'station', {});
    await page.evaluate(() => window.__imperialTour.enter());
    hold(await room('sortie'), 'the fighter’s view loads');
    const s0 = await state();
    hold(s0.bay === 'launching' && s0.ready === 0, `the bay is launching: ${s0.bay}`);
    await run(2.2);
    await shot('sortie', 'release', { bay: (await state()).bay });
    await page.waitForFunction(() => window.__imperialTour.watch.fighter, null, { timeout: 300000, polling: 200 });
    await run(3);
    const s1 = await state();
    hold(s1.bay === 'flying' && s1.last?.by === 'officer', `out in the fighter the ship is the officer’s: ${JSON.stringify(s1.last)}`);
    await shot('sortie', 'away', { bay: s1.bay, speed: s1.fighter.speed, last: s1.last });
    // brought under the bay, slow and climbing: the approach the landing allows, 275 m down the mouth's
    // axis (sortieRules.js's MOUTH, read through the page's own module so the check follows the rules)
    await page.evaluate(async () => {
      const { MOUTH } = await import('/src/runtime/imperial/capital/sortieRules.js');
      const w = window.__imperialTour.watch;
      const p = w.pose;
      const fore = -MOUTH.at[2];
      window.__underMouth = (q) => [q.at[0] + fore * Math.sin(q.yaw), q.at[1] + MOUTH.at[1] - 275, q.at[2] - fore * Math.cos(q.yaw)];
      w.fighter = { ...w.fighter, at: window.__underMouth(p), yaw: p.yaw, pitch: 1.5, yawRate: 0, pitchRate: 0, bank: 0, speed: 40 };
    });
    // held there, throttled back, until the officer has heaved the ship to for it
    await keys(['ArrowDown'], true);
    await page.evaluate(() => new Promise((done) => {
      const w = window.__imperialTour.watch;
      const tick = () => {
        const p = w.pose;
        if (w.ship().motion.speed < 0.5 && document.querySelector('.hud-prompt')?.textContent?.includes('Land in the bay')) return done();
        w.fighter = { ...w.fighter, at: window.__underMouth(p), yaw: p.yaw, pitch: 1.5, speed: 30 };
        setTimeout(tick, 50);
      };
      tick();
      setTimeout(done, 240000);
    }));
    const s2 = await state();
    hold(s2.prompt?.includes('Land in the bay'), `the bay offers the landing: ${s2.prompt}`);
    await shot('sortie', 'approach', { prompt: s2.prompt });
    await page.evaluate(() => window.__imperialTour.enter());
    await keys(['ArrowDown'], false);
    const s3 = await state();
    hold(s3.bay === 'landing', `the land order is taken: ${s3.bay}, ${s3.why}`);
    await run(3);
    await shot('sortie', 'landing', { bay: (await state()).bay });
    hold(await room('hangar'), 'the landing ends in the hangar');
    const s4 = await state();
    hold(s4.bay === 'docked' && s4.ready === 1 && s4.fighter === null, `the fighter is back in its bay: ${s4.bay}, ${s4.ready}`);
    await shot('sortie', 'docked', { bay: s4.bay, eye: s4.eye });
  }
  if (steps.includes('battery')) {
    const guns = () => page.evaluate(() => {
      const t = window.__imperialTour;
      const ship = t.watch.ship();
      const b = ship.batteries[t.fight.manned] ?? null;
      return { manned: t.fight.manned, heat: b?.heat ?? null, bolts: t.fight.battle.bolts.length, foes: t.fight.battle.foes.length, ships: t.fight.battle.foes.filter((f) => !f.small).map((f) => f.kind), last: ship.last, target: ship.target,
        hurt: t.fight.battle.foes.filter((f) => f.shields < f.shieldsMax || f.hull < f.hullMax).length };
    });
    await open('station=gunnery');
    hold(await ready(), 'the gunnery room loads at the gunnery station');
    hold((await state()).prompt?.includes('Take a battery'), 'the gunnery station offers a battery');
    await page.evaluate(() => window.__imperialTour.enter());
    hold(await room('battery'), 'the battery’s view loads');
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
    const g0 = await guns();
    hold(g0.manned === 'starboard-1' && g0.ships[0] === 'moncal', `a starboard heavy gun, the galaxy’s line off the beam: ${g0.manned}, ${g0.ships}`);
    await page.waitForTimeout(4000);
    await shot('battery', 'sight', { manned: g0.manned, line: g0.ships, foes: g0.foes });
    await keys(['Space'], true);
    await run(9);
    const g1 = await guns();
    await shot('battery', 'firing', { bolts: g1.bolts, heat: g1.heat });
    await keys(['Space'], false);
    hold(g1.bolts >= 2 && g1.heat > 0 && g1.last?.by === 'player' && g1.last.type === 'fire', `held fire is the player’s fire order, a bolt each reload, heat on the gun: ${JSON.stringify(g1)}`);
    // the command station's target: the ship's own batteries fight on it, a few a frame, as the officer's orders
    await page.evaluate(() => { const t = window.__imperialTour; t.watch.stand('command'); t.target(); t.watch.stand('gunnery'); });
    await run(14);
    const g2 = await guns();
    hold(g2.target === 'moncal-1' && g2.last?.by === 'officer' && g2.last.type === 'fire' && g2.hurt >= 1, `the ship’s batteries fire on the target and it is hurt: ${JSON.stringify(g2)}`);
    await shot('battery', 'the-ships-fire', { bolts: g2.bolts, target: g2.target, hurt: g2.hurt });
  }
  if (steps.includes('attacks')) {
    const fightNow = () => page.evaluate(() => {
      const t = window.__imperialTour;
      const ship = t.watch.ship();
      const b = t.fight.battle;
      const count = (k) => b.bolts.filter((x) => x.kind === k).length;
      const flag = b.foes.find((f) => f.id === ship.target);
      return { heavy: count('heavy'), ion: count('ion'), friends: b.friends.length, strikes: t.fight.strikes ?? 0, active: Object.keys(ship.active), last: ship.last, shields: flag ? flag.shields / flag.shieldsMax : null, held: Boolean(flag?.held),
        buttons: [...document.querySelectorAll('[aria-label="Heavy attacks"] button')].map((x) => x.textContent.trim()) };
    });
    // ordered from the command station, seen from a battery's seat (the bridge's windows do not show the fight yet)
    const order = (id) => page.evaluate((a) => { const t = window.__imperialTour; t.watch.stand('command'); const r = t.attack(a); t.watch.stand('gunnery'); return r; }, id);
    await open('station=command');
    hold(await ready(), 'the bridge loads at the command station');
    await page.evaluate(() => window.__imperialTour.enter());
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0 && document.querySelector('[aria-label="Heavy attacks"] button'), null, { timeout: 120000, polling: 250 }).catch(() => {});
    hold((await order('broadside')).why === 'target', 'no target, no broadside');
    await page.evaluate(() => { const t = window.__imperialTour; t.watch.stand('command'); t.target(); });
    const at = await fightNow();
    hold(at.buttons.length === 6 && at.buttons[0].includes('Broadside'), `the helm shows the five attacks and the ground target: ${at.buttons}`);
    await shot('attacks', 'at-the-helm', { buttons: at.buttons });
    await page.evaluate(() => window.__imperialTour.change('battery'));
    hold(await room('battery'), 'a battery’s seat, to see the fight from');
    await page.waitForTimeout(3000);
    hold((await order('broadside')).ok, 'the broadside is ordered');
    await run(1.2);
    const b = await fightNow();
    hold(b.heavy >= 2 && b.active.includes('broadside'), `every heavy gun of the beam has fired: ${JSON.stringify(b)}`);
    await shot('attacks', 'broadside', { heavy: b.heavy });
    hold((await order('broadside')).why === 'cooldown', 'a broadside just fired is not ready again');
    await run(6);
    hold((await order('ionBarrage')).ok, 'the ion barrage is ordered');
    await run(2.2);
    const i = await fightNow();
    hold(i.ion >= 1, `the ion guns have fired: ${i.ion}`);
    await shot('attacks', 'ion-barrage', { ion: i.ion, shields: i.shields });
    hold((await order('tractor')).ok && (await run(0.3), (await fightNow()).held), 'the tractor holds the target');
    hold((await order('squadrons')).ok, 'the squadrons are called');
    await run(8);
    const s = await fightNow();
    hold(s.friends === 6, `six fighters are out: ${s.friends}`);
    await shot('attacks', 'fighter-strike', { friends: s.friends, shields: s.shields });
    hold((await order('orbitalStrike')).why === 'target', 'no ground target, no strike');
    await page.evaluate(() => window.__imperialTour.ground());
    hold((await order('orbitalStrike')).ok, 'holding over the world with the ground marked, the strike is ordered');
    await run(4);
    const o = await fightNow();
    hold(o.strikes >= 2, `fire is falling: ${o.strikes}`);
    await shot('attacks', 'orbital-strike', { strikes: o.strikes });
    await page.evaluate(() => window.__imperialTour.watch.holder.hurt('bridge', 1000));
    await run(46);
    hold((await order('broadside')).why === 'bridge', 'with the bridge knocked out there is no broadside');
  }
  if (steps.includes('damage')) {
    const hurt = () => page.evaluate(() => {
      const t = window.__imperialTour;
      const sys = t.watch.ship().systems;
      const share = (id) => Math.round((sys[id].health / sys[id].max) * 100);
      return { shields: share('shields'), engines: share('engines'), out: Object.keys(sys).filter((id) => sys[id].out), enemy: t.fight.battle.bolts.filter((b) => b.by !== 'ship').length, motion: t.watch.ship().motion,
        note: document.querySelector('.hud-foot [role=status]')?.textContent?.trim() ?? null };
    });
    await open('view=battery');
    hold(await room('battery'), 'a battery’s seat loads');
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
    // the enemy's line shoots back: its bolts take their time, then land on the shields
    await run(14);
    const d1 = await hurt();
    hold(d1.shields < 100, `the enemy’s fire has reached the shields: ${JSON.stringify(d1)}`);
    // (each damage frame framed on its own subject from outside: the shield struck abeam, the drives from astern)
    const seen = (v) => page.evaluate((l) => { window.__imperialTour.room().outside.look = l; }, v);
    await seen({ at: [1100, 260, 120], to: [150, 90, 250], fov: 40 });
    await page.waitForTimeout(1200);
    await shot('damage', 'under-fire', { shields: d1.shields, enemyBolts: d1.enemy });
    // the shields and the engines knocked out: hits now land on the hull itself, and the drives burn
    await page.evaluate(() => { const h = window.__imperialTour.watch.holder; h.hurt('shields', 1000); h.hurt('engines', 1000); });
    await page.evaluate(() => { const t = window.__imperialTour; t.watch.stand('command'); t.watch.give({ type: 'course', yaw: 1, pitch: 0, throttle: 1 }); t.watch.stand('gunnery'); });
    // (and the enemy gone, so what is seen next is the crews' work alone)
    await page.evaluate(() => { window.__imperialTour.fight.battle.foes.length = 0; });
    await run(4);
    const d2 = await hurt();
    hold(d2.out.includes('engines') && d2.motion.yawRate === 0 && d2.motion.speed === 0, `engines out: the helm’s course is taken and the ship does not answer: ${JSON.stringify(d2.motion)}`);
    await seen({ at: [-380, 140, 1250], to: [0, 20, 760], fov: 34 });
    await page.waitForTimeout(1200);
    await shot('damage', 'engines-burning', { out: d2.out, engines: d2.engines });
    await run(12);
    const d3 = await hurt();
    hold(d3.engines > d2.engines && !d3.out.includes('engines') && d3.motion.yawRate > 0, `the crews have the engines back, and the ship answers: ${d3.engines}%, ${d3.motion.yawRate}`);
    await shot('damage', 'repaired', { engines: d3.engines, out: d3.out });
    await seen(null);
  }
  if (steps.includes('end')) {
    // the engagement's end (lib/capital/outcome.js): won when the line's capitals are gone, then a fresh
    // page and the ship lost with every core system out, her orders refused and the guns silent
    const ended = () => page.evaluate(() => {
      const t = window.__imperialTour;
      const ship = t.watch.ship();
      return { phase: t.fight.phase, end: t.fight.end, shipEnd: ship.end, ships: t.fight.battle.foes.filter((f) => !f.small).length, own: t.fight.battle.bolts.filter((b) => b.by === 'ship').length };
    });
    await open('station=command');
    hold(await ready(), 'the bridge loads at the command station');
    await page.evaluate(() => window.__imperialTour.enter());
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
    await run(2);
    const e0 = await ended();
    hold(e0.end === null && e0.phase !== 'ended' && e0.ships > 0, `the engagement is on before its end: ${JSON.stringify(e0)}`);
    await page.evaluate(() => { const b = window.__imperialTour.fight.battle; b.foes = b.foes.filter((f) => f.small); });
    await run(1);
    const e1 = await ended();
    hold(e1.end?.how === 'won' && e1.shipEnd?.how === 'won' && e1.phase === 'ended', `won once the line's capitals are gone: ${JSON.stringify(e1)}`);
    await shot('end', 'won', { end: e1.end });
    // (a page of its own: the one ship lives as long as the page, and a fight made again begins anew)
    await open('station=command');
    await page.reload({ waitUntil: 'domcontentloaded' });
    hold(await ready(), 'the bridge loads again');
    await page.evaluate(() => window.__imperialTour.enter());
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
    await page.evaluate(() => { const w = window.__imperialTour.watch; for (const id of ['shields', 'bridge', 'engines', 'hangar', 'sensors', 'tractor']) w.holder.hurt(id, 1000); });
    await run(1);
    const e2 = await ended();
    const refused = await page.evaluate(() => window.__imperialTour.watch.holder.give({ type: 'course', by: 'officer', yaw: 1, pitch: 0, throttle: 1 }, window.__imperialTour.watch.now));
    hold(e2.end?.how === 'lost' && e2.end.why === 'systems' && refused.why === 'lost', `lost with every system out, her orders refused: ${JSON.stringify({ ...e2, refused })}`);
    await shot('end', 'lost', { end: e2.end });
  }
  if (steps.includes('angles')) {
    // what the stations do, from outside: one subject, the ship fighting, from the angles a critic would want
    const look = (v) => page.evaluate((l) => { window.__imperialTour.room().outside.look = l; }, v);
    const order = (id) => page.evaluate((a) => { const t = window.__imperialTour; t.watch.stand('command'); const r = t.attack(a); t.watch.stand('gunnery'); return r; }, id);
    await open('view=battery');
    hold(await room('battery'), 'a battery’s seat loads, for the outside angles');
    await page.waitForFunction(() => window.__imperialTour.fight.battle.foes.length > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
    await page.evaluate(() => { const t = window.__imperialTour; t.watch.stand('command'); t.target(); t.watch.give({ type: 'course', yaw: 1, pitch: 0, throttle: 0.6 }); t.watch.stand('gunnery'); });
    await page.waitForTimeout(6000);
    const ANGLES = [
      ['the-whole-ship-from-the-starboard-bow', { at: [1500, 520, -1500], to: [0, 60, 0], fov: 38 }],
      ['the-starboard-batteries-from-abeam', { at: [900, 160, 250], to: [200, 60, 250], fov: 40 }],
      ['the-tower-and-its-deck-close', { at: [330, 400, 250], to: [0, 250, 520], fov: 36 }],
      ['down-the-deck-from-over-the-stern', { at: [0, 620, 1500], to: [0, 80, -200], fov: 40 }],
      ['the-keel-and-the-bay-from-below', { at: [420, -420, -520], to: [0, -40, -118], fov: 40 }],
      ['the-drives-from-astern', { at: [-500, 120, 1450], to: [0, 20, 760], fov: 36 }],
    ];
    // one battery close: the foremost starboard gun house (lib/capital/destroyerHardpoints.js's starboard-1,
    // [207, 59.4, 162]), its eight barrels seen from above and abaft, laid on the target, then firing and recoiling
    const CLOSE = { at: [262, 96, 118], to: [207, 64, 162], fov: 30 };
    await look(CLOSE);
    await page.waitForTimeout(1500);
    const laid = () => page.evaluate(() => { const t = window.__imperialTour; return { target: t.watch.ship().target, bolts: t.fight.battle.bolts.filter((b) => b.by === 'ship').length }; });
    await shot('outside', 'one-battery-close-laid-on-the-target', await laid());
    const b1 = await order('broadside');
    hold(b1.ok, `the broadside is ordered for the close view: ${JSON.stringify(b1)}`);
    await run(0.15);
    await shot('outside', 'one-battery-close-firing', await laid());
    await run(0.35);
    await shot('outside', 'one-battery-close-recoiling', await laid());
    await run(1);
    for (const [name, v] of ANGLES) {
      await look(v);
      await page.waitForTimeout(1500);
      await shot('outside', name, {});
    }
    // the broadside and the ion barrage leaving the beam: looked at along it, out to the enemy's line
    // (two orders, two frames: each held to have been given, and shot while its bolts are in the air)
    const BEAM = { at: [420, 210, 560], to: [2600, 40, -200], fov: 46 };
    await run(46);
    await look(BEAM);
    const b2 = await order('broadside');
    hold(b2.ok, `the broadside is ordered from abeam: ${JSON.stringify(b2)}`);
    await run(0.6);
    await shot('outside', 'the-broadside-leaving-the-beam', { ...(await laid()), order: b2 });
    await run(8);
    const ion = await order('ionBarrage');
    hold(ion.ok, `the ion barrage is ordered: ${JSON.stringify(ion)}`);
    await run(0.6);
    await shot('outside', 'the-ion-barrage-leaving-the-beam', { ...(await laid()), order: ion });
    // the squadron: the bay's mouth from close under the keel, as the first fighters drop clear of it
    const sq = await order('squadrons');
    hold(sq.ok, `the squadrons are launched: ${JSON.stringify(sq)}`);
    await look({ at: [170, -250, -300], to: [0, -80, -118], fov: 46 });
    await run(1.2);
    await shot('outside', 'the-squadron-leaving-the-bay', { order: sq, friends: await page.evaluate(() => window.__imperialTour.fight.battle.friends.length) });
    await look(null);
  }
  if (steps.includes('touch')) {
    // a supported tablet: a coarse pointer, no keys. The helm's stick and its two engine buttons give the same orders.
    const [tw, th] = String(args.tablet ?? '1180x820').split('x').map(Number);
    const tablet = await browser.newContext({ viewport: { width: tw || 1180, height: th || 820 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 });
    tablet.setDefaultNavigationTimeout(300000); // (as the desk's own context: a first load compiles the tour)
    await tablet.addInitScript(() => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1'); set('tp-sound', 'off'); set('tp-worlds', JSON.stringify('load')); set('tp-software', JSON.stringify('on')); set('tp-tour', 'skipped');
      window.__tpNoShaderChecks = true;
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*coarse/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q));
    });
    const pad = await tablet.newPage();
    pad.on('pageerror', (e) => errors.push(String(e)));
    await pad.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&station=command`, { waitUntil: 'domcontentloaded' });
    const up = await pad.waitForFunction(() => window.__imperialTour?.room?.()?.id === 'bridge' && !document.querySelector('.imperial-status'), null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
    hold(up, 'the bridge loads on a tablet');
    await pad.evaluate(() => window.__imperialTour.enter());
    await pad.waitForSelector('button[aria-label="Engines ahead"]', { timeout: 60000 }).catch(() => {});
    // (the tablet as it stands once the helm is asked for, buttons or none: the frame says why when they are not there)
    await pad.screenshot({ path: join(out, `tablet-helm-taken-${quality}-${tag}.jpg`), type: 'jpeg', quality: 84, timeout: 120000 });
    const ahead = pad.locator('button[aria-label="Engines ahead"]');
    hold((await ahead.count()) === 1 && (await pad.locator('.hud-stick').count()) >= 1, 'the tablet has the stick and the engine buttons');
    const box = (await ahead.count()) ? await ahead.boundingBox() : null;
    hold(box && box.width >= 44 && box.height >= 44, `the engine button is a full touch target: ${box && Math.round(box.width)} px`);
    await ahead.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true });
    await pad.evaluate(() => new Promise((done) => { const w = window.__imperialTour.watch; const until = w.now + 1.5; const tick = () => (w.now >= until ? done() : setTimeout(tick, 100)); tick(); }));
    await ahead.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true });
    const throttle = await pad.evaluate(() => window.__imperialTour.watch.ship().course.throttle);
    hold(throttle > 0.3, `holding Ahead opens the throttle: ${throttle}`);
    const file = `touch-helm-${quality}-${tag}.jpg`;
    await pad.screenshot({ path: join(out, file), type: 'jpeg', quality: 84, timeout: 120000 });
    rows.push({ room: 'tablet', view: 'helm by touch', quality, tag, shot: file, throttle });
    console.log(JSON.stringify(rows.at(-1)));
    await tablet.close();
  }
} finally {
  await writeFile(join(out, `report-${quality}-${tag}.json`), JSON.stringify({ quality, tag, rows, fails, errors }, null, 2));
  await browser.close();
  await server.close();
}
if (errors.length) console.error(`FAIL page errors:\n${errors.join('\n')}`);
process.exit(errors.length || fails.length ? 1 : 0);
