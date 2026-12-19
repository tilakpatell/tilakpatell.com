/* global window, document, requestAnimationFrame */
// The Star Destroyer walked as one ship, driven in a browser: from the bridge's command walk, aft
// through its door into the passage and back, on foot, by the keys alone.
//   node scripts/imperial-walk-check.mjs [--quality high | ultra,low] [--out lab/imperial-walk] [--port 5297] [--size 1280x720] [--skip-lift]
// It fails when a doorway of the ship's plan (src/runtime/imperial/shipWalk.js's JOINS) is not
// walked through: the room beyond was not built ahead, a loading notice showed, the walker did not
// come out at the same place in the hull (within the doorway's depth) on the same heading, or the
// way back does not work. Writes a picture each side of the door and walk.json (the hull's metres
// before and after, the frames the step took, the rooms that stood built).
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
// (one level, or several in turn: --quality ultra,low)
const qualities = String(args.quality ?? 'high').split(',');
const out = resolve(HERE, String(args.out ?? process.env.OUT ?? 'lab/imperial-walk'));
const port = Number(args.port ?? 5297);
const [sw, sh] = String(args.size ?? '1280x720').split('x').map(Number);
const screen = { width: sw || 1280, height: sh || 720 };
await mkdir(out, { recursive: true });

const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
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
const bad = [];
for (const quality of qualities) {
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const wait = Number(args.wait ?? 300) * 1000;
const fails = [];
const report = { quality, steps: [] };
const hook = (fn, arg) => page.evaluate(fn, arg);
const state = () => hook(() => ({ ...window.__imperialTour.where(), built: window.__imperialTour.built(), yaw: window.__imperialTour.camera().rotation.y, loading: Boolean(document.querySelector('.imperial-status')) }));
const shot = (name) => page.screenshot({ path: join(out, `${name}-${quality}.jpg`), type: 'jpeg', quality: 88, timeout: 180000 });

// Stand at a point of the room facing a heading, hold W until the room changes; count the frames a
// loading notice was up and the frames from the first step to the far side.
async function walkThrough(from, to, at, yaw, deep = 4.5) {
  // (a walk starts in the room it leaves: a step that failed before it is not walked on from)
  const here = await hook(() => window.__imperialTour.room()?.id);
  if (here !== from) {
    fails.push(`${from} → ${to}: the walker is in ${here}`);
    return null;
  }
  await hook(([x, z, heading]) => {
    const c = window.__imperialTour.camera();
    c.position.x = x;
    c.position.z = z;
    c.rotation.set(0, heading, 0);
  }, [...at, yaw]);
  await page.waitForTimeout(400);
  const before = await state();
  await shot(`${from}-to-${to}-before`);
  const seen = await hook(async ([target, limit]) => {
    const t = window.__imperialTour;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    let frames = 0, loading = 0;
    const t0 = performance.now();
    t.key('KeyW', true);
    while (t.room()?.id !== target && performance.now() - t0 < limit) {
      await frame();
      frames++;
      if (document.querySelector('.imperial-status')) loading++;
    }
    t.key('KeyW', false);
    return { frames, loading, ms: Math.round(performance.now() - t0), prompt: document.querySelector('.hud-prompt, .imperial-tour [data-prompt]')?.textContent ?? null };
  }, [to, 240000]);
  await page.waitForTimeout(600);
  const after = await state();
  await shot(`${from}-to-${to}-after`);
  const moved = before.at && after.at ? Math.hypot(...after.at.map((v, i) => v - before.at[i])) : null;
  // (the heading in the hull's frame: a room turned against the hull, the training room, turns a room's own yaw with it)
  const hull = (s) => s.yaw + (s.turn ?? 0);
  const turned = Math.abs(Math.atan2(Math.sin(hull(after) - hull(before)), Math.cos(hull(after) - hull(before))));
  const row = { from, to, before, after, ...seen, moved: moved === null ? null : Math.round(moved * 100) / 100, turned: Math.round(turned * 1000) / 1000 };
  report.steps.push(row);
  if (after.room !== to) fails.push(`${from} → ${to}: still in ${after.room} after ${seen.ms} ms of walking at the door`);
  if (seen.loading) fails.push(`${from} → ${to}: a loading notice showed for ${seen.loading} frames`);
  if (moved === null || moved > deep) fails.push(`${from} → ${to}: came out ${moved} m away in the hull (a doorway is under 3 m deep, a lift’s lobby under 4, and the walk to it under half a metre)`);
  if (row.turned > 0.01) fails.push(`${from} → ${to}: the heading turned ${row.turned} rad in the doorway`);
  return row;
}

// Stand within reach of a door facing it (the bridge's aft door, unless another is named): its
// leaves open in under a second and the pane in the doorway is shown.
async function doorOpen(name, at, yaw, id = 'bridge-aft') {
  await hook(([x, z, heading]) => {
    const c = window.__imperialTour.camera();
    c.position.x = x;
    c.position.z = z;
    c.rotation.set(0, heading, 0);
  }, [...at, yaw]);
  const t0 = Date.now();
  const opened = await page.waitForFunction((door) => (window.__imperialTour.doors()[door] ?? 0) >= 1, id, { timeout: 60000, polling: 100 }).then(() => true, () => false);
  if (!opened) fails.push(`${name}: the door did not open for the walker at it`);
  await page.waitForTimeout(600);
  const pane = await hook(() => {
    const t = window.__imperialTour;
    let seen = false;
    t.room().scene.traverse((o) => { if (o.name === 'door-view' && o.visible) seen = true; });
    return seen;
  });
  if (!pane) fails.push(`${name}: nothing was drawn through the open door`);
  await shot(name);
  report.steps.push({ door: name, opened, ms: Date.now() - t0, pane });
}

try {
  await page.goto(`http://127.0.0.1:${port}/?quality=${quality}#/deathstar/inside?ship=destroyer&view=bridge`);
  await page.waitForFunction(() => window.__imperialTour?.room?.()?.id === 'bridge' && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 });
  // the passage is built ahead, with no notice, while the bridge is walked
  // nothing on the screen is a row of rooms, stations or views: the ship is walked
  const rows = await hook(() => [...document.querySelectorAll('.imperial-rooms button, .imperial-views button, nav[aria-label="Ship views"] button, nav[aria-label="Stations"] button')].map((b) => b.textContent));
  if (rows.length) fails.push(`the button rows are still on the screen: ${rows.join(', ')}`);
  const ahead = await page.waitForFunction(() => window.__imperialTour.built().includes('corridor'), null, { timeout: wait, polling: 250 }).then(() => true, () => false);
  if (!ahead) fails.push('the passage was not built while the walker stood on the bridge');
  await walkThrough('bridge', 'corridor', [0.3, 7.9], Math.PI);
  // the door: its leaves slide open for the walker within reach, and the room beyond is drawn
  // through the opening (src/runtime/imperial/deckDoor.js, doorView.js); a picture each side
  await doorOpen('door-open-from-the-passage', [0.3, -16.3], 0);
  await walkThrough('corridor', 'bridge', [0.3, -17.1], 0);
  await doorOpen('door-open-from-the-bridge', [0.3, 7.1], Math.PI);
  // the passage's port hatch (C6) into the training room, turned 3π/8 against the passage, and back:
  // its leaves slide along the wall and each room is seen through it from the other
  await walkThrough('bridge', 'corridor', [0.3, 7.9], Math.PI);
  await doorOpen('hatch-open-from-the-passage', [-0.6, 4.5], Math.PI / 2, 'training-hatch');
  await walkThrough('corridor', 'training', [-1.2, 4.6], Math.PI / 2);
  {
    // (the training room's door: its plane 8.31 m out along 3π/8 from the room's middle)
    const a = (3 * Math.PI) / 8, [dx, dz] = [Math.cos(a), Math.sin(a)];
    await doorOpen('hatch-open-from-the-training-room', [dx * 6.6, dz * 6.6], Math.atan2(-dx, -dz), 'training-hatch');
    await walkThrough('training', 'corridor', [dx * 7.6, dz * 7.6], Math.atan2(-dx, -dz));
  }
  await walkThrough('corridor', 'bridge', [0.3, -17.1], 0);
  const end = await state();
  report.built = end.built;
  if (!end.built.includes('bridge') || !end.built.includes('corridor')) fails.push(`both rooms should stand built at the door: ${end.built}`);
  // the two people: Vader first, at his own eye; V walks as Piett, at his, where he stood; and
  // each is found where he was left, in whatever room
  const person = () => hook(() => {
    const t = window.__imperialTour, c = t.camera();
    return { who: t.people.who, room: t.room().id, eye: Math.round(c.position.y * 100) / 100, x: Math.round(c.position.x * 100) / 100, z: Math.round(c.position.z * 100) / 100, chip: document.querySelector('.imperial-who')?.textContent ?? null, push: t.power('push').ok };
  });
  const swap = async () => {
    await hook(() => window.__imperialTour.swap());
    await page.waitForFunction(() => !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 });
    await page.waitForTimeout(500);
    return person();
  };
  // the one not walked stands where he was left: Vader, on his own rig, at ease by the bridge's door
  await swap();
  await page.waitForFunction(() => window.__imperialTour.figure()?.root.parent, null, { timeout: wait, polling: 250 }).catch(() => fails.push('Vader does not stand where he was left'));
  await hook(() => {
    const c = window.__imperialTour.camera();
    c.position.set(0.9, 1.62, 4.6);
    c.rotation.set(0.03, Math.PI - 0.17, 0);
  });
  const stands = await hook(async () => {
    const f = window.__imperialTour.figure();
    if (!f?.root.parent) return null;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    let hand = null, top = -Infinity, low = Infinity;
    f.root.updateMatrixWorld(true);
    f.root.traverse((o) => {
      if (/RightHand$/.test(o.name)) hand = o;
      if (o.isBone) {
        const y = o.matrixWorld.elements[13];
        top = Math.max(top, y);
        low = Math.min(low, y);
      }
    });
    const at = () => hand.matrixWorld.elements.slice(12, 15);
    const a = at();
    let moved = 0, last = a;
    for (let i = 0; i < 12; i++) {
      await frame();
      f.root.updateMatrixWorld(true);
      const now = at();
      moved += Math.hypot(...now.map((v, k) => v - last[k]));
      last = now;
    }
    return { who: f.who, at: f.root.position.toArray().map((v) => Math.round(v * 100) / 100), head: Math.round(top * 100) / 100, feet: Math.round(low * 100) / 100, handMoved: Math.round(moved * 1000) / 1000, handY: Math.round(a[1] * 100) / 100 };
  });
  report.stands = stands;
  await page.waitForTimeout(1500);
  await shot('vader-stands');
  if (!stands || stands.who !== 'vader') fails.push(`Vader's figure is not in the room: ${JSON.stringify(stands)}`);
  else {
    if (stands.head < 1.6 || stands.head > 2.05 || Math.abs(stands.feet) > 0.12) fails.push(`Vader does not stand at his height on the deck: ${JSON.stringify(stands)}`);
    if (!(stands.handMoved > 0) || stands.handMoved > 0.2) fails.push(`Vader's stand should breathe, and no more: his hand moved ${stands.handMoved} m in twelve frames`);
    if (stands.handY > 1.25) fails.push(`Vader's hands are not at his sides (${stands.handY} m): the rig's rest, not his stand`);
  }
  await swap();
  await walkThrough('bridge', 'corridor', [0.3, 7.9], Math.PI);
  const vaderLeft = await person();
  await shot('vader-in-the-passage');
  const piett = await swap();
  await shot('piett-on-the-bridge');
  const vaderBack = await swap();
  report.people = { vaderLeft, piett, vaderBack };
  if (vaderLeft.who !== 'vader' || vaderLeft.eye !== 1.89) fails.push(`the walk starts as Vader at his 1.89 m eye: ${JSON.stringify(vaderLeft)}`);
  if (!/Vader/.test(vaderLeft.chip ?? '')) fails.push(`the HUD does not name Vader: ${vaderLeft.chip}`);
  if (piett.who !== 'piett' || piett.room !== 'bridge' || piett.eye !== 1.62 || !/Piett/.test(piett.chip ?? '')) fails.push(`V should walk as Piett, on the bridge at his 1.62 m eye: ${JSON.stringify(piett)}`);
  if (piett.push) fails.push('Piett used the Force');
  if (vaderBack.who !== 'vader' || vaderBack.room !== 'corridor' || vaderBack.x !== vaderLeft.x || vaderBack.z !== vaderLeft.z || vaderBack.eye !== 1.89) fails.push(`Vader should be found where he was left: ${JSON.stringify(vaderBack)} against ${JSON.stringify(vaderLeft)}`);
  // a deck that is not at its room's zero: flight control's booth stands 9.4 m over the hangar's, in
  // the hangar's own frame, and whoever walks it stands on it
  const visit = async (room) => {
    await hook((id) => window.__imperialTour.change(id), room);
    await page.waitForFunction((id) => window.__imperialTour.room()?.id === id && !document.querySelector('.imperial-status'), room, { timeout: wait, polling: 250 });
    return person();
  };
  const booth = await visit('control');
  report.booth = booth;
  if (Math.abs(booth.eye - 11.29) > 0.01) fails.push(`Vader's eye in flight control should be 1.89 m over its deck at 9.4 m: ${booth.eye}`);
  await visit('corridor');
  if (args['skip-lift']) throw Object.assign(new Error('skip'), { skip: true });
  // the lift: down the passage, into the car by its aft door, a deck chosen at the wall panel, the
  // ride, out into the flight deck's passage (the owner's passage placed whole again) and through
  // the hangar's aft airlock onto the flight deck
  await page.waitForFunction(() => window.__imperialTour.built().includes('lift'), null, { timeout: wait, polling: 250 }).catch(() => fails.push('the car was not built while the walker stood in the passage'));
  await walkThrough('corridor', 'lift', [0.2, 17.1], Math.PI, 5.5);
  const ride = await hook(async (limit) => {
    const t = window.__imperialTour;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const c = t.camera();
    c.position.set(0, 1.62, 0.25);
    // (the panel's rows, top down: command 1.71, battery 1.53, flight control 1.35, flight 1.17 m; its face 1.06 m off)
    c.rotation.set(Math.atan2(1.17 - 1.62, 1.06), Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) await frame();
    const prompt = [...document.querySelectorAll('.imperial-tour button')].map((b) => b.textContent).find((text) => /Ride to/.test(text)) ?? null;
    const from = t.where().at;
    t.enter();
    const t0 = performance.now();
    let loading = 0, top = 0, rode = 0, last = t.where().at, half = null, lastFrame = t0;
    while (!(t.car.phase === 'docked' && t.car.deck === 'flight') && performance.now() - t0 < limit) {
      await frame();
      if (document.querySelector('.imperial-status')) loading++;
      // (a software frame is seconds long and the tour caps a frame's step, so there the check runs
      // the car's own clock on between frames, to the last of its run, and the tour brings it in;
      // on a real chip the ride is left to run its own seconds)
      const stamp = performance.now();
      const slow = stamp - lastFrame > 200;
      lastFrame = stamp;
      if (slow && t.car.share() < 0.985) t.car.step(0.4, t.built().includes('flightway'));
      top = Math.max(top, Math.hypot(...t.car.velocity()));
      rode += Math.hypot(...t.where().at.map((v, i) => v - last[i]));
      last = t.where().at;
      if (!half && t.car.share() > 0.5) half = { built: t.built(), phase: t.car.phase };
    }
    return { prompt, from, to: t.where().at, seconds: Math.round((performance.now() - t0) / 100) / 10, loading, top: Math.round(top * 10) / 10, rode: Math.round(rode), half, phase: t.car.phase, deck: t.car.deck, built: t.built() };
  }, 240000);
  report.ride = ride;
  await shot('lift-at-the-flight-deck');
  for (const [name, at, yaw, pitch] of [['lift-door', [0.25, 1.62, 0.8], 0.12, 0], ['lift-aft', [-0.3, 1.62, -0.75], Math.PI - 0.5, -0.08]]) {
    await hook(([p, y, x]) => {
      const c = window.__imperialTour.camera();
      c.position.fromArray(p);
      c.rotation.set(x, y, 0);
    }, [at, yaw, pitch]);
    await page.waitForTimeout(1500);
    await shot(name);
  }
  if (!/flight deck/i.test(ride.prompt ?? '')) fails.push(`the panel’s flight row gave no prompt to ride there: ${ride.prompt}`);
  if (ride.phase !== 'docked' || ride.deck !== 'flight') fails.push(`the car did not reach the flight deck in 240 s: ${ride.phase} for ${ride.deck}`);
  if (ride.loading) fails.push(`a loading notice showed for ${ride.loading} frames of the ride`);
  if (!ride.built.includes('flightway')) fails.push(`the flight deck's passage was not built by the time the car reached its deck: ${ride.built}`);
  if (ride.built.includes('bridge')) fails.push(`the bridge still stood built on the flight deck: ${ride.built}`);
  await walkThrough('lift', 'flightway', [0.2, -0.7], 0, 5.5);
  // (the passage's 36.5 m are walked on a real chip; in software the check stands at its forward door)
  await doorOpen('airlock-open-from-the-flight-deck-passage', [0.3, -16.3], 0, 'hangar-aft');
  await walkThrough('flightway', 'hangar', [0.3, -17.1], 0, 5.5);
  await doorOpen('airlock-open-from-the-hangar', [0.3, 29.4], Math.PI, 'hangar-aft');
  await walkThrough('hangar', 'flightway', [0.2, 30.6], Math.PI, 5.5);
  await walkThrough('flightway', 'lift', [0.2, 17.1], Math.PI, 5.5);
  // up to flight control by the panel's third row: the car's shortest ride, and out by its hatch
  const up = await hook(async (limit) => {
    const t = window.__imperialTour;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const c = t.camera();
    c.position.set(0, 1.62, 0.25);
    c.rotation.set(Math.atan2(1.35 - 1.62, 1.06), Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) await frame();
    const prompt = [...document.querySelectorAll('.imperial-tour button')].map((b) => b.textContent).find((text) => /Ride to/.test(text)) ?? null;
    t.enter();
    const t0 = performance.now();
    let loading = 0;
    while (!(t.car.phase === 'docked' && t.car.deck === 'control') && performance.now() - t0 < limit) {
      await frame();
      if (document.querySelector('.imperial-status')) loading++;
    }
    return { prompt, phase: t.car.phase, deck: t.car.deck, loading, built: t.built(), at: t.where().at };
  }, 240000);
  report.up = up;
  if (!/flight control/i.test(up.prompt ?? '')) fails.push(`the panel’s third row gave no prompt for flight control: ${up.prompt}`);
  if (up.phase !== 'docked' || up.deck !== 'control' || up.loading) fails.push(`the car did not come to flight control cleanly: ${JSON.stringify(up)}`);
  await walkThrough('lift', 'control', [0.2, -0.7], 0, 5.5);
  const booth2 = await person();
  if (booth2.room !== 'control' || Math.abs(booth2.eye - 11.29) > 0.01) fails.push(`out of the car in flight control, on its deck: ${JSON.stringify(booth2)}`);
  await shot('flight-control-from-the-lift');
  // the ship from outside, and back aboard where the walker stood
  const stoodAt = await person();
  await hook(() => window.__imperialTour.outside());
  await page.waitForFunction(() => window.__imperialTour.room()?.id === 'exterior' && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 });
  await page.waitForTimeout(800);
  const aboard = await hook(() => [...document.querySelectorAll('.imperial-tour button')].map((b) => b.textContent).find((text) => /aboard/i.test(text)) ?? null);
  await shot('from-outside');
  if (!aboard) fails.push('outside the ship, nothing offers the way back aboard');
  await hook(() => window.__imperialTour.enter());
  await page.waitForFunction(() => window.__imperialTour.room()?.id === 'control' && !document.querySelector('.imperial-status'), null, { timeout: wait, polling: 250 }).catch(() => fails.push('going aboard did not come back to flight control'));
  const back = await person();
  report.outside = { stoodAt, aboard, back };
  if (back.x !== stoodAt.x || back.z !== stoodAt.z || back.eye !== stoodAt.eye) fails.push(`back aboard where the walker stood: ${JSON.stringify(back)} against ${JSON.stringify(stoodAt)}`);
  // the battery deck: back into the car by flight control's hatch, the panel's second row, out into the
  // battery deck's passage (the owner's passage placed whole again) and through the gunnery room's aft hatch
  await walkThrough('control', 'lift', [0.2, 36.7], Math.PI, 5.5);
  const battery = await hook(async (limit) => {
    const t = window.__imperialTour;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const c = t.camera();
    c.position.set(0, 1.62, 0.25);
    c.rotation.set(Math.atan2(1.53 - 1.62, 1.06), Math.PI / 2, 0);
    for (let i = 0; i < 4; i++) await frame();
    const prompt = [...document.querySelectorAll('.imperial-tour button')].map((b) => b.textContent).find((text) => /Ride to/.test(text)) ?? null;
    t.enter();
    const t0 = performance.now();
    let loading = 0, lastFrame = t0;
    while (!(t.car.phase === 'docked' && t.car.deck === 'battery') && performance.now() - t0 < limit) {
      await frame();
      if (document.querySelector('.imperial-status')) loading++;
      // (as on the ride down: in software the car's own clock is run on between slow frames)
      const stamp = performance.now();
      if (stamp - lastFrame > 200 && t.car.share() < 0.985) t.car.step(0.4, t.built().includes('batteryway'));
      lastFrame = stamp;
    }
    return { prompt, phase: t.car.phase, deck: t.car.deck, loading, built: t.built() };
  }, 240000);
  report.battery = battery;
  if (!/battery deck/i.test(battery.prompt ?? '')) fails.push(`the panel’s second row gave no prompt for the battery deck: ${battery.prompt}`);
  if (battery.phase !== 'docked' || battery.deck !== 'battery' || battery.loading) fails.push(`the car did not come to the battery deck cleanly: ${JSON.stringify(battery)}`);
  if (!battery.built.includes('batteryway')) fails.push(`the battery deck's passage was not built by the time the car reached its deck: ${battery.built}`);
  await walkThrough('lift', 'batteryway', [0.2, -0.7], 0, 5.5);
  await doorOpen('hatch-open-from-the-battery-passage', [0.3, -16.3], 0, 'gunnery-aft');
  await walkThrough('batteryway', 'gunnery', [0.3, -17.1], 0, 5.5);
  await doorOpen('hatch-open-from-the-gunnery-room', [0.3, 4.9], Math.PI, 'gunnery-aft');
  await walkThrough('gunnery', 'batteryway', [0.2, 5.9], Math.PI, 5.5);
} catch (err) {
  if (!err.skip) fails.push(String(err));
}
report.errors = errors;
report.fails = fails;
await writeFile(join(out, `walk-${quality}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length) console.error('page errors:\n  ' + errors.join('\n  '));
bad.push(...fails.map((f) => `${quality}: ${f}`));
await page.close();
}
await browser.close();
await server.close();
if (bad.length) {
  console.error('imperial-walk-check: FAILED\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log('imperial-walk-check: the ship is walked');
