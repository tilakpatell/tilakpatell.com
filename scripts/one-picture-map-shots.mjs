/* global window, document */
// The Universe map's ship and Home station, each from the side its star lights and from the
// opposite side, the Home stations with the sun behind them and Middle-earth from its night side,
// on High and on Low: twelve pictures at fixed poses, so a change to the map's light has a before
// and an after of the same frames.
//
//   node scripts/one-picture-map-shots.mjs [suffix] [--out <dir>] [--quality high,low] [--base http://127.0.0.1:5187]
//                      [--only ship-lit,station-unlit] [--notes <file.json>]
//
//   suffix   'before' unless given ('after' for the second set): the files are
//            <pose>[-low]-<suffix>.jpg, <pose> one of POSES' names (High has no level in its name)
//   --out    where they go: docs/superpowers/evidence/one-picture-map unless given
//   --notes  what each frame was taken with (pose, lights as the scene had them, the pace's level,
//            the middle of the frame's colour): lab/one-picture-map/shots-<suffix>.json unless given (lab/* is git-ignored)
//
// It needs the dev server up (the poses go through scene.js's DEV hooks, which a build leaves out):
//   npx vite --port 5187 --strictPort --host 127.0.0.1
// and reads the repository, never writes to it but for the pictures.
//
// How a frame is made (as scripts/universe-check.mjs makes its own, and where it differs, said):
// - headless Chromium, SwiftShader, 1280 × 720 at a device pixel ratio of 1, a desktop;
// - past the intro and into the map by localStorage (tp-intro, tp-start), the Falcon flown
//   (tp-universe-ship), the level pinned by ?quality=<level> and tp-quality, ?calibrate=off;
// - the pace never judged (window.__RUNTIME__.quality.hold, asked for from the page's first
//   script): a software frame takes a second or more, and the pace would otherwise step the level
//   down and, at its floor, take the bloom and the rest of the passes away for good. Each frame is
//   checked to have been drawn at the pace's level 0, the floor never reached. universe-check.mjs
//   does not do this (its --level holds a step, after the fact);
// - window.__universe().pose('station') first: the map's own held pose (the worlds' clock at 0,
//   hunters, meteors, mines and events cleared, the arrival's crossing ended, what the place loads
//   waited for); then the ship and the camera are put where POSES says, through the same held
//   state the pose uses (state.ship, state.held.view), and frames are drawn until the scene's
//   lights (they ease to where they are), the map's turn and the camera have stood still;
// - the page's clock held for the frame that is kept: the map's places move by the seconds since
//   the scene began (a station's wheel turns, its lights blink, it eases round to face the camera),
//   which no held pose stops, so two runs would catch the station at two turns. The page's first
//   script puts performance.now and requestAnimationFrame's time behind a clock of this script's
//   (window.__mapClock: real time until told otherwise); once a pose's lights have stood still the
//   clock is put seven seconds short of a fixed reading of the scene's own seconds (CLOCK_AT:
//   1,800 s for the first pose, 3,600 for the second, and so on) and stopped (a stopped clock
//   brings the station round to the camera at once), walked up to the reading a tenth of a second
//   a frame (seventy frames: the probe round the ship takes the map again every three seconds of
//   frames, a face a frame, so one whole taking is of the scene as it now stands), stopped there
//   while the last frames are drawn and the picture is kept, then let go from that reading.
//   universe-check.mjs does not do this;
// - the grain off (post.grain(0)), everything on the page but the map's canvas hidden, as
//   universe-check.mjs's shots.
//
// The poses are in the map's own axes (the group scene.js turns by state.yaw), the worlds' clock
// at 0: the home sun at the origin, the Home station at (0, 0, 286). The universe map has no
// window.__FILM__ (lib/three/film.js's face is other worlds'): the camera is held by
// state.held.view = { target, quat, dist }, which scene.js's flightView returns before any other.
// The lens is the map's own (34° vertical, flight.js's FOV); nothing here sets it.

import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const args = { _: [] };
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) args._.push(argv[i]);
  else if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) args[argv[i].slice(2)] = true;
  else args[argv[i].slice(2)] = argv[++i];
}
const SUFFIX = args._[0] ?? 'before';
const OUT = resolve(args.out ?? join(REPO, 'docs/superpowers/evidence/one-picture-map'));
const BASE = String(args.base ?? process.env.BASE ?? 'http://127.0.0.1:5187').replace(/\/$/, '');
const TIERS = String(args.quality ?? 'high,low').split(',').map((s) => s.trim()).filter(Boolean);
const ONLY = typeof args.only === 'string' ? args.only.split(',').map((s) => s.trim()) : null;
const NOTES = resolve(args.notes ?? join(REPO, `lab/one-picture-map/shots-${SUFFIX}.json`));
const CHROME = process.env.CHROMIUM ?? process.env.CHROME ?? '/opt/pw-browsers/chromium';
const [W, H] = [1280, 720];

// ── The poses ──
// The home sun is at the origin and the Home station at STATION (layout.js's POSITIONS.home with
// the worlds' clock at 0, checked on the page before a frame is taken), so the way to the star
// from the station is −z, and +x runs along its orbit.
const STATION = [0, 0, 286];
const STAR = [0, 0, 0];
// The ship: beside the station on its orbit, 45 off its middle (as far as the autopilot parks,
// and out of the station's shadow, which the `station` pose's own park is in), its nose along +x
// and rolled 0.65 rad so its top is turned to the star (a level saucer takes the star edge on).
const SHIP = { x: 45, y: 0.3, z: 286, heading: -Math.PI / 2, pitch: 0, bank: -0.65 };
// A camera `dist` from `look`, `el` degrees above the level and `az` degrees round from the way
// to the star (toward +x); side +1 is the star's side, −1 the point straight through `look` from it.
const eyeOf = ({ look, dist, el, az }, side) => {
  const [e, a] = [(el * Math.PI) / 180, (az * Math.PI) / 180];
  const way = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
  return look.map((v, i) => +(v + way[i] * dist * side).toFixed(4));
};
// the ship's hull about a third of the frame's width; the station, mast to bay, about two thirds of its height
const SUBJECTS = {
  ship: { look: [SHIP.x, SHIP.y, SHIP.z], dist: 0.8, el: 25, az: 25 },
  station: { look: [STATION[0], 3.7, STATION[2]], dist: 150, el: 20, az: 30 }, // (3.7: the middle of its box, sign to bay)
};
// (`sun`: the Home stations from beyond them with the home sun low in the frame behind, where the grey
// of the old fill and ambient showed most)
SUBJECTS.sun = { look: [STATION[0], 3.7, STATION[2]], dist: 220, el: 8, az: 12 };
// A hand-made world from its night side, read on the page (its place at the worlds' clock 0, its radius,
// its star: WORLDS below): the camera WORLD.dist radii off, the ship parked behind the camera
const WORLD = { dist: 3.2, el: 15, az: 35 };
const POSES = [
  { name: 'ship-lit', subject: 'ship', side: 1 },
  { name: 'ship-unlit', subject: 'ship', side: -1 },
  { name: 'station-lit', subject: 'station', side: 1 },
  { name: 'station-unlit', subject: 'station', side: -1 },
  { name: 'stations-sun', subject: 'sun', side: -1 },
  { name: 'middleearth-night', subject: 'world', world: 'middleearth', side: -1 },
].map((p) => (p.world ? { ...p, fov: 34 } : { ...p, ship: SHIP, star: STAR, look: SUBJECTS[p.subject].look, eye: eyeOf(SUBJECTS[p.subject], p.side), fov: 34 }));
// a world's pose, once the page has said where the world and its star are
const worldPose = (p, { at, r, star }) => {
  // (eyeOf's axes, turned so that its −z is the way from the world to its star)
  const to = star.map((v, i) => v - at[i]);
  const n = Math.hypot(...to);
  const [fx, fy, fz] = to.map((v) => v / n);
  const right = [-fz, 0, fx].map((v) => v / Math.hypot(fx, fz));
  const up = [right[1] * fz - right[2] * fy, right[2] * fx - right[0] * fz, right[0] * fy - right[1] * fx];
  const local = eyeOf({ look: [0, 0, 0], dist: WORLD.dist * r, el: WORLD.el, az: WORLD.az }, p.side);
  const eye = at.map((v, i) => +(v + local[0] * right[i] + local[1] * up[i] - local[2] * [fx, fy, fz][i]).toFixed(4));
  const behind = eye.map((v, i) => v + (v - at[i]) * 0.3);
  return { ...p, star, look: at.map((v) => +v.toFixed(4)), eye, ship: { ...SHIP, x: behind[0], y: behind[1], z: behind[2] } };
};

// the scene's own seconds (since it began) each pose's frame is taken at: far past what a load takes
const CLOCK_AT = (i) => 1800 * (i + 1);
// and how the clock comes to it: stopped LEAD ms short, then STEP ms a frame
const [LEAD, STEP] = [7000, 100];

const fileOf = (pose, tier) => `${pose.name}${tier === 'high' ? '' : `-${tier}`}-${SUFFIX}.jpg`;

// ── In the page: the ship and the camera put, and frames drawn until the picture stands still ──
async function place(p) {
  const d = window.__universeDebug;
  const T = d.THREE;
  const u = window.__universe();
  const s = d.state;
  if (!s.ship) throw new Error('no ship flying');
  const Y = new T.Vector3(0, 1, 0);
  const map = d.scene.children.find((c) => c.isGroup);
  // (the scene's own lights, whatever they are after a change: today a key and a fill, both directional, an
  // ambient kept hidden as a value, and the probe that stands in for it)
  const lights = d.scene.children.filter((c) => c.isLight);
  const [key = null, fill = null] = lights.filter((c) => c.isDirectionalLight);
  const ambient = lights.find((c) => c.isAmbientLight) ?? null;
  const station = map.children.find((c) => c.isGroup && c.position.distanceTo(new T.Vector3(...p.station)) < 0.01);
  if (!station) throw new Error(`no station at ${p.station} in the map`);
  const turning = [];
  station.traverse((o) => o.isGroup && turning.push(o));

  s.ship = { ...s.ship, ...p.ship, speed: 0, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, leanV: 0, edge: false };
  const eye = new T.Vector3(...p.eye);
  const look = new T.Vector3(...p.look);
  const quat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, look, Y));
  s.held = { name: `map-shots ${p.name}`, view: { target: look.clone(), quat, dist: eye.distanceTo(look) }, t: 0 };
  d.post?.grain?.(0);

  const lit = () => [...lights.flatMap((l) => [l.intensity, ...l.position.toArray(), ...l.color.toArray()]), s.yaw, d.camera.fov, ...d.camera.position.toArray(), ...d.camera.quaternion.toArray()];
  const whole = () => [...lit(), ...turning.flatMap((o) => o.quaternion.toArray())];
  let frames = 0;
  const still = async (read, under, most) => {
    let last = read();
    let calm = 0;
    for (let n = 0; n < most && calm < 4; n++) {
      await u.frames(1);
      frames++;
      const now = read();
      calm = Math.max(...now.map((v, i) => Math.abs(v - last[i]))) < under ? calm + 1 : 0;
      last = now;
    }
    if (calm < 4) throw new Error(`the picture never stood still (${frames} frames)`);
  };
  // the clock going: the lights eased to where they are here, the map's turn and the camera with them
  await still(lit, 1e-5, 600);
  // (what the ship's move set loading)
  const began = Date.now();
  while (((d.landing?.pending?.() ?? 0) > 0 || !(d.landing?.settled?.() ?? true)) && Date.now() - began < 120000) await u.frames(1);
  // the clock stopped short of this pose's reading (the station round to the camera at once), walked up to it
  // (the probe round the ship takes the map as it now stands), and stopped there
  const stopAt = p.t0 + p.at * 1000;
  if (window.__mapClock.last() > stopAt - p.lead) throw new Error(`the scene is ${((window.__mapClock.last() - p.t0) / 1000).toFixed(0)} s old, past this pose's ${p.at} s`);
  window.__mapClock.stopAt(stopAt - p.lead);
  await u.frames(4);
  frames += 4;
  window.__mapClock.walkTo(stopAt, p.step);
  for (let n = 0; n < 600 && window.__mapClock.last() < stopAt; n++) {
    await u.frames(1);
    frames++;
  }
  if (window.__mapClock.last() !== stopAt) throw new Error(`the clock never came to ${p.at} s`);
  // (a taking begun on the last step: six faces, and what is made from them)
  await u.frames(16);
  frames += 16;
  await still(whole, 1e-7, 60);

  const round = (v, n = 4) => +v.toFixed(n);
  const inMap = (v) => v.clone().applyAxisAngle(Y, -s.yaw).toArray().map((x) => round(x));
  const hex = (c) => `#${c.getHexString()}`;
  const camDir = new T.Vector3(...p.eye).sub(new T.Vector3(...p.look)).normalize();
  const told = (l) => l && { type: l.type, toward: inMap(l.position.clone().normalize()), intensity: round(l.intensity), colour: hex(l.color), linear: l.color.toArray().map((x) => round(x)), drawn: l.visible };
  const rt = window.__RUNTIME__;
  const at = (window.__mapClock.last() - p.t0) / 1000; // (still stopped: let go once the frame is kept)
  return {
    frames,
    clock: at,
    station: { turn: turning.map((o) => round(o.rotation.y)).filter((v) => v !== 0) },
    camera: { at: inMap(d.camera.position), fov: d.camera.fov, near: round(d.camera.near) },
    // (the directions point from the scene toward each light, in the map's axes)
    key: told(key),
    fill: told(fill),
    ambient: told(ambient),
    lights: lights.map(told),
    // the cosine between the way to the star and the way from the subject to the camera: over 0, the camera is on the star's side
    // (by the scene's key, which is the way from the camera to the star; and by where the star is from the subject)
    facing: key ? round(key.position.clone().normalize().applyAxisAngle(Y, -s.yaw).dot(camDir)) : null,
    facingStar: round(new T.Vector3(...p.star).sub(new T.Vector3(...p.look)).normalize().dot(camDir)),
    plan: d.light?.plan ?? null,
    traced: (() => { const t = d.light?.traced?.(); return t ? { on: t.on, casters: t.casters } : null; })(),
    pace: { level: rt?.quality?.level ?? null, scale: rt?.quality?.scale ?? null, floored: Boolean(s.low), held: Boolean(window.__paceHeld) },
    stationAO: (globalThis.__stationAO ?? []).length,
    shipPx: u.shipPx(),
    ratio: d.renderer.getPixelRatio(),
    exposure: d.renderer.toneMappingExposure,
  };
}

// the mean colour of a patch of the picture, and the share of the frame its commonest colour takes
async function patch(png, { x, y, size = 40 }) {
  const { data } = await sharp(png).extract({ left: Math.round(x - size / 2), top: Math.round(y - size / 2), width: size, height: size }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 3) for (let c = 0; c < 3; c++) sum[c] += data[i + c];
  return sum.map((v) => Math.round(v / (data.length / 3)));
}
async function dominant(png) {
  const { data, info } = await sharp(png).resize(160, 90, { kernel: 'nearest' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 3) {
    const k = `${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`;
    buckets.set(k, (buckets.get(k) ?? 0) + 1);
  }
  return Math.max(...buckets.values()) / (info.width * info.height);
}

mkdirSync(OUT, { recursive: true });
const notes = { suffix: SUFFIX, base: BASE, viewport: [W, H], dpr: 1, station: STATION, taken: new Date().toISOString(), shots: {} };
let failed = 0;
const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=4096'] });
try {
  for (const tier of TIERS) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript((q) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-ship', '"falcon"');
      window.__tpKeepFrames = true;
      // (the page's clock behind one that can be put at a reading and stopped: above)
      const realNow = window.performance.now.bind(window.performance);
      const realRaf = window.requestAnimationFrame.bind(window);
      const clock = { offset: 0, frozen: null, last: 0, step: 0, until: 0, beat: -1 };
      const read = (real) => clock.frozen ?? real + clock.offset;
      window.performance.now = () => read(realNow());
      window.requestAnimationFrame = (f) =>
        realRaf((ts) => {
          // (walking: on by one step for each of the screen's frames, however many callbacks it has)
          if (clock.frozen !== null && clock.step && ts !== clock.beat) clock.frozen = Math.min(clock.until, clock.frozen + clock.step);
          clock.beat = ts;
          f((clock.last = read(ts)));
        });
      window.__mapClock = {
        last: () => clock.last,
        stopAt: (ms) => ((clock.frozen = ms), (clock.step = 0)),
        walkTo: (ms, step) => ((clock.until = ms), (clock.step = step)),
        go: () => clock.frozen !== null && ((clock.offset = clock.frozen - realNow()), (clock.frozen = null), (clock.step = 0)),
      };
      // (the pace held unjudged from the moment the runtime is there: above)
      setInterval(() => {
        const quality = window.__RUNTIME__?.quality;
        if (quality?.hold) quality.hold(1e10), (window.__paceHeld = true);
      }, 50);
    }, tier);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    const t0 = Date.now();
    const secs = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;
    try {
      await page.goto(`${BASE}/?quality=${tier}&calibrate=off#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      // the scene made and the ship's model in; then the canvas drawn and out from under the loading veil
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 900000, polling: 250 });
      await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 900000, polling: 500 });
      await page.waitForTimeout(2000);
      console.log(`${tier}: the map is up (${secs()})`);
      const held = await page.evaluate(() => window.__universe().pose('station'));
      // (the home stations' occlusion, baked in a worker on every level but Low: all six in before a frame is kept)
      if (tier !== 'low') await page.waitForFunction(() => (globalThis.__stationAO ?? []).length >= 6, null, { timeout: 180000, polling: 500 }).catch(() => console.warn(`warn ${tier}: the stations' occlusion was still baking after 180 s`));
      const home = await page.evaluate(async () => (await import('/src/components/universe/layout.js')).POSITIONS.home);
      if (Math.hypot(home[0] - STATION[0], home[1] - STATION[1], home[2] - STATION[2]) > 0.01) throw new Error(`the Home station is at ${home}, not ${STATION}: the poses are worked out from where it was`);
      // when the scene began, on the page's clock: the station's lights are handed the scene's seconds each frame it
      // is in view (stations.js's uTime), as it is from the map's own pose
      const began = await page.evaluate(async (at) => {
        const d = window.__universeDebug;
        const map = d.scene.children.find((c) => c.isGroup);
        const station = map.children.find((c) => c.isGroup && Math.hypot(c.position.x - at[0], c.position.y - at[1], c.position.z - at[2]) < 0.01);
        let timed = null;
        station?.traverse((o) => { if (!timed && o.material?.uniforms?.uTime) timed = o.material.uniforms.uTime; });
        if (!timed) return null;
        const out = [];
        for (let i = 0; i < 3; i++) {
          await window.__universe().frames(1);
          out.push(window.__mapClock.last() - timed.value * 1000);
        }
        return out;
      }, STATION);
      if (!began || Math.max(...began) - Math.min(...began) > 1 || !(began[0] > 0)) throw new Error(`the scene's clock couldn't be read (${JSON.stringify(began)})`);
      const t0 = began[2];
      console.log(`${tier}: held at the map's own '${held.name}' pose, the Home station at ${home.map((v) => +v.toFixed(2))}, the scene began at ${(t0 / 1000).toFixed(1)} s of the page (${secs()})`);
      await page.evaluate(() => {
        const canvas = window.__universeDebug.renderer.domElement;
        canvas.setAttribute('data-measured', '');
        const style = document.createElement('style');
        style.textContent = 'body * { visibility: hidden !important; } canvas[data-measured] { visibility: visible !important; }';
        document.head.append(style);
      });
      for (const [i, pose] of POSES.entries()) {
        if (ONLY && !ONLY.includes(pose.name)) continue;
        const file = join(OUT, fileOf(pose, tier));
        if (pose.world) {
          const where = await page.evaluate(async (id) => {
            const d = window.__universeDebug;
            const map = d.scene.children.find((c) => c.isGroup);
            const p = d.planets.find((q) => q.id === id);
            const { systemOf } = await import('/src/components/universe/systems.js');
            const { LIGHTS } = await import('/src/components/universe/lighting.js');
            const at = map.worldToLocal(p.group.getWorldPosition(new d.THREE.Vector3())).toArray();
            return { at, r: p.radius, star: [...LIGHTS.find((l) => l.id === systemOf(id).light).at] };
          }, pose.world);
          Object.assign(pose, worldPose(pose, where));
        }
        const seen = await page.evaluate(place, { ...pose, station: STATION, t0, at: CLOCK_AT(i), lead: LEAD, step: STEP });
        const canvas = await page.evaluate(() => {
          const c = window.__universeDebug.renderer.domElement;
          let opacity = 1;
          for (let e = c; e; e = e.parentElement) opacity *= Number(window.getComputedStyle(e).opacity);
          return { inPage: c.isConnected, drawn: c.matches("[data-gl='on'] > canvas"), opacity };
        });
        await page.evaluate(() => window.__universe().frames(2));
        const png = await page.screenshot({ type: 'png', timeout: 180000 });
        await page.evaluate(() => window.__mapClock.go());
        await sharp(png).jpeg({ quality: 88 }).toFile(file);
        const meta = await sharp(file).metadata();
        const bytes = statSync(file).size;
        const middle = await patch(png, { x: W / 2, y: H / 2 }); // (the look-at point: the hull's middle, the station's hub)
        const one = await dominant(png);
        const wrong = [];
        if (!canvas.inPage || !canvas.drawn || canvas.opacity < 0.99) wrong.push(`the map's canvas isn't the one on screen (${JSON.stringify(canvas)})`);
        if (meta.width !== W || meta.height !== H) wrong.push(`${meta.width} × ${meta.height}`);
        if (bytes >= 1e6) wrong.push(`${bytes} bytes`);
        if (one > 0.98) wrong.push(`blank (${one.toFixed(3)} one colour)`);
        if (seen.pace.level !== 0 || seen.pace.floored) wrong.push(`the pace stepped (level ${seen.pace.level}${seen.pace.floored ? ', floored' : ''})`);
        if (Math.sign(seen.facing ?? seen.facingStar) !== pose.side || Math.sign(seen.facingStar) !== pose.side) wrong.push(`the camera is on the wrong side of the light (facing ${seen.facing}, the star ${seen.facingStar})`);
        if (Math.abs(seen.clock - CLOCK_AT(i)) > 0.001) wrong.push(`the scene's clock read ${seen.clock} s`);
        if (Math.abs(seen.camera.fov - pose.fov) > 0.01) wrong.push(`the lens is ${seen.camera.fov}°`);
        if (Math.hypot(...seen.camera.at.map((v, i) => v - pose.eye[i])) > 0.01) wrong.push(`the camera is at ${seen.camera.at}`);
        notes.shots[fileOf(pose, tier)] = { tier, pose: { name: pose.name, ship: pose.ship, eye: pose.eye, look: pose.look, fov: pose.fov, clock: CLOCK_AT(i) }, seen, middle, bytes, wrong, errors: [...new Set(errors)].slice(0, 5) };
        if (wrong.length) failed++;
        console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${file}  ${(bytes / 1024).toFixed(0)} kB  key ${seen.key ? `${seen.key.intensity} ${seen.key.colour}` : 'none'}  facing ${seen.facing ?? seen.facingStar}  middle rgb(${middle.join(', ')})  pace ${seen.pace.level}  ${seen.frames} frames  (${secs()})${wrong.length ? `  ${wrong.join('; ')}` : ''}`);
      }
    } catch (e) {
      failed++;
      console.log(`FAIL ${tier}: ${String(e.message ?? e).split('\n')[0]}`);
    }
    if (errors.length) console.log(`${tier} page errors: ${[...new Set(errors)].slice(0, 5).join(' | ')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  mkdirSync(resolve(NOTES, '..'), { recursive: true });
  writeFileSync(NOTES, `${JSON.stringify(notes, null, 2)}\n`);
  console.log(`wrote ${NOTES}`);
}
process.exit(failed ? 1 : 0);
