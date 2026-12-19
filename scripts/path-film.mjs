/* global window */
// The path, played and filmed as it is: from the ship coming down to it lifting
// off (P1 to P10, docs/architecture/on-foot.md), with a visitor's own keys on a
// ground, each step filmed as a strip of frames on the GAME's clock (page.clock:
// however slowly software GL draws, a strip's frames are the same game times),
// with what a strip cannot show by eye measured (scripts/lib/path-film/rules.mjs)
// from a probe in the page that needs nothing under src/ (lib/path-film/probe.mjs).
//
//   node scripts/path-film.mjs --ground map [--planet rickmorty] [--ship falcon|xwing|cruiser|rv]
//        [--quality low|high|ultra] [--size 1280x720] [--out <dir>] [--steps P1,P2,…] [--fps 15]
//   node scripts/path-film.mjs --ground tatooine --path [--quality low|high] [--only flat-keys,…]
//        the character on #/tatooine?path (lib/path-film/tatooine-path.mjs, measured by character.mjs)
//
// Starts its own dev server on a free port unless BASE is set. Writes under --out
// (default lab/path-film): a sheet a strip, `<ground>-<ship>-<quality>-<step>.jpg`
// (its frames in reading order, the game time, the ground, the step, the hand and
// the level under each), the worst frame of each strip at full size (`…-worst.jpg`),
// and `path.json` with every number and every break. Where a step is reached by a
// dev hook rather than a visitor's hands, its row says so.
// On the owner's card, unchanged: node scripts/desktop/proof.mjs script --ref <branch>
// --script path-film --args "--ground map --size 3840x2160 --quality ultra".
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { installProbe } from './lib/path-film/probe.mjs';
import { filmPath } from './lib/path-film/tatooine-path.mjs';
import { cameraTrack, cameraTurn, clipSwitches, continuity, covered, filmTimes, floatSink, judge, plants, pops, reactions, response, stride, turning } from './lib/path-film/rules.mjs';

const METRE = 0.027; // src/data/hulls.js's MAP_METRE: map units in a metre
const STEPS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10'];

export function filmPlan(argv) {
  const a = parseArgs(argv);
  const ground = a.ground ?? 'map';
  if (!['map', 'galaxy', 'tatooine'].includes(ground)) throw new Error(`--ground ${ground}: map, galaxy or tatooine`);
  const [w, h] = String(a.size ?? '1280x720').split('x').map(Number);
  if (!(w > 0 && h > 0)) throw new Error('--size WxH');
  const quality = a.quality ?? 'low';
  if (!['low', 'mid', 'high', 'ultra'].includes(quality)) throw new Error('--quality low|mid|high|ultra');
  const ship = a.ship ?? 'falcon';
  const steps = a.steps ? String(a.steps).split(',') : STEPS;
  for (const s of steps) if (!STEPS.includes(s)) throw new Error(`unknown step ${s}`);
  return { ground, world: a.world ?? 'yavin', planet: a.planet ?? 'rickmorty', ship, quality, width: w, height: h, out: a.out ?? 'lab/path-film', steps, fps: Number(a.fps ?? 15), path: Boolean(a.path) && ground === 'tatooine', only: a.only ? String(a.only).split(',') : null };
}

const freePort = () =>
  new Promise((ok) => {
    const s = createServer();
    s.listen(0, () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

async function devServer() {
  if (process.env.BASE) return { base: process.env.BASE, stop: () => {} };
  const port = await freePort();
  const p = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('the dev server never came up')), 120000);
    p.stdout.on('data', (b) => String(b).includes('Local:') && (clearTimeout(t), ok()));
  });
  return { base: `http://localhost:${port}`, stop: () => p.kill() };
}

// The film: a page on a paused clock, moved on a frame at a time.
function filmer(page, plan, tag) {
  const rows = [];
  let now = 0; // ms of game time since the film began
  const strips = [];
  const step = async (ms) => {
    if (ms <= 0) return;
    await page.clock.runFor(ms);
    now += ms;
  };
  const sample = () => page.evaluate(() => window.__pathProbe.sample());
  // a strip: `span` ms at `fps`, with `acts` ({ at, run }) done as their time comes
  const strip = async (id, title, { span, fps = plan.fps, acts = [], hand = 'keys', how = 'hands' }) => {
    await page.evaluate(() => window.__pathProbe.frame());
    const times = filmTimes(span, fps);
    const frames = [];
    const shots = [];
    const start = now;
    const todo = [...acts].sort((x, y) => x.at - y.at);
    const presses = [];
    let prev = 0;
    for (const t of times) {
      while (todo.length && todo[0].at <= t) {
        const a = todo.shift();
        await step(a.at - prev);
        prev = a.at;
        if (a.press) presses.push({ at: a.at, key: a.press });
        await a.run();
      }
      await step(t - prev);
      prev = t;
      const s = await sample();
      s.ft = t;
      frames.push(s);
      shots.push(await page.screenshot({ type: 'jpeg', quality: 72, timeout: 600000 }));
    }
    while (todo.length) {
      const a = todo.shift();
      await a.run();
    }
    const nth = strips.filter((x) => x.id === id).length;
    const out = { id, file: nth ? `${id}-${nth + 1}` : id, title, hand, how, start, span, fps, frames, presses, clips: await page.evaluate((t) => window.__pathProbe.clips(t), frames[0]?.t ?? 0) };
    strips.push(out);
    await sheet(page, plan, tag, out, shots);
    console.log(`filmed ${id} · ${title} · ${frames.length} frames · phases ${[...new Set(frames.map((f) => f.phase))].join(",")} · body in ${frames.filter((f) => f.body).length}`);
    return out;
  };
  return { strip, step, sample, strips, rows, now: () => now };
}

// One sheet a strip: its frames in reading order, the game time, ground, step, hand and level under each.
async function sheet(page, plan, tag, s, shots) {
  const ctx = page.context();
  const p = await ctx.newPage();
  const cols = Math.min(6, shots.length);
  const tw = 320;
  const th = Math.round((tw * plan.height) / plan.width);
  const cells = shots
    .map((b, i) => {
      const f = s.frames[i];
      return `<figure><img src="data:image/jpeg;base64,${b.toString('base64')}"><figcaption>${(f.ft / 1000).toFixed(3)} s · ${plan.ground} · ${s.id} · ${s.hand} · ${plan.quality}${f.phase ? ` · ${f.phase}` : ''}</figcaption></figure>`;
    })
    .join('');
  await p.setViewportSize({ width: cols * (tw + 4) + 8, height: 200 });
  await p.setContent(`<style>body{margin:4px;background:#111;color:#ddd;font:11px system-ui}h1{font-size:13px;margin:2px 0 4px}main{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:4px}figure{margin:0}img{width:${tw}px;height:${th}px;display:block}figcaption{padding:1px 2px}</style><h1>${plan.ground === 'map' ? 'development only: a visitor never sees this · ' : ''}${s.id} · ${s.title} · ${tag} · ${s.how}</h1><main>${cells}</main>`);
  await p.screenshot({ path: join(plan.out, `${tag}-${s.file}.jpg`), fullPage: true, type: 'jpeg', quality: 80 });
  await p.close();
  s.sheet = `${tag}-${s.file}.jpg`;
  // the worst frame at full size: the one the camera jumped at, else the last
  const c = s.frames.length > 1 ? cameraTrack(s.frames.filter((f) => f.cam)) : null;
  const at = c?.jump?.at != null ? s.frames.findIndex((f) => f.t === c.jump.at) : s.frames.length - 1;
  writeFileSync(join(plan.out, `${tag}-${s.file}-worst.jpg`), shots[Math.max(0, at)]);
  s.worst = { file: `${tag}-${s.file}-worst.jpg`, at: s.frames[Math.max(0, at)]?.ft ?? null };
}

// What a strip's numbers say (rules.mjs), and the bar's word for it.
export function measure(s) {
  const fr = s.frames;
  const out = { id: s.id, how: s.how };
  const withBody = fr.filter((f) => f.body);
  const feet = ['L', 'R'].map((k) => fr.filter((f) => f.feet?.[k] && Number.isFinite(f.feet[k].ground)).map((f) => ({ t: f.ft, p: f.feet[k].p, ground: f.feet[k].ground })));
  const pl = feet.flatMap((x) => plants(x));
  out.slideCm = pl.length ? Math.max(...pl.map((p) => p.cm)) : null;
  out.plants = pl.length;
  const fs = feet.map((x) => floatSink(x)).filter(Boolean);
  out.soleCm = fs.length ? { least: Math.min(...fs.map((x) => x.least)), most: Math.max(...fs.map((x) => x.most)) } : null;
  if (withBody.length > 1) {
    const a = withBody[0];
    const b = withBody.at(-1);
    const secs = (b.ft - a.ft) / 1000;
    const speed = Math.hypot(b.body[0] - a.body[0], b.body[2] - a.body[2]) / secs;
    // the speed the steps themselves carry: plant to plant of alternate feet over the same time
    const centres = pl.map((p) => ({ t: p.from, p: feet.flat().find((x) => x.t === p.from)?.p })).filter((x) => x.p).sort((x, y) => x.t - y.t);
    let stepped = 0;
    for (let i = 1; i < centres.length; i++) stepped += Math.hypot(centres[i].p[0] - centres[i - 1].p[0], centres[i].p[2] - centres[i - 1].p[2]);
    const stepSpeed = centres.length > 1 ? stepped / ((centres.at(-1).t - centres[0].t) / 1000) : 0;
    out.speed = Math.round(speed * 100) / 100;
    out.stride = speed > 0.3 ? stride({ speed, clipSpeed: stepSpeed }) : null;
    const p = pops(withBody.map((f) => ({ t: f.ft, joints: f.joints })));
    out.pop = { deg: Math.round(p.deg), joint: p.joint, at: p.at };
    const yaws = withBody.map((f, i) => ({ t: f.ft, yaw: f.yaw, feetMoved: i > 0 && ['L', 'R'].some((k) => f.feet?.[k] && withBody[i - 1].feet?.[k] && Math.hypot(f.feet[k].p[0] - withBody[i - 1].feet[k].p[0], f.feet[k].p[2] - withBody[i - 1].feet[k].p[2]) > 0.05) }));
    out.turning = turning(yaws);
  }
  const cam = cameraTrack(fr.map((f) => ({ t: f.ft, cam: f.cam, look: f.look, body: f.body, ground: f.camGround ?? -Infinity })));
  out.camera = { dist: cam.dist, height: cam.height, under: cam.under.length, jump: { m: Math.round(cam.jump.m * 100) / 100, deg: Math.round(cam.jump.deg), at: cam.jump.at } };
  const cuts = continuity(fr.map((f) => ({ t: f.ft, cam: f.cam, look: f.look, veil: f.veil })), { ...undefined, cutM: 3, cutDeg: 60, veil: 0.5 });
  out.cuts = cuts;
  out.response = s.presses.map((p) => ({ key: p.key, ms: response(p.at, withBody.map((f) => ({ t: f.ft, body: f.body }))) }));
  const sw = clipSwitches(s.clips.map((c) => ({ t: c.t, clip: c.clip, fade: c.fade })));
  out.clipSnaps = sw.filter((x) => x.snap).length;
  const turn = cameraTurn(fr.filter((f) => f.look).map((f) => ({ t: f.ft, look: f.look })));
  out.cameraTurn = { most: Math.round(turn.most), mean: Math.round(turn.mean) };
  const cover = fr.map((f) => covered(f.box ?? null, f.panels ?? [])).filter((x) => x !== null);
  out.walkerCovered = cover.length ? { mean: Math.round((cover.reduce((a, b) => a + b, 0) / cover.length) * 100) / 100, most: Math.max(...cover), panels: Math.max(...fr.map((f) => (f.panels ?? []).length)) } : null;
  // bystanders: what each did between the first shot and two seconds after it
  const shot = s.presses.find((p) => p.key === 'f');
  if (shot) {
    const at0 = fr.find((f) => f.ft >= shot.at && f.folk);
    const at1 = fr.find((f) => f.ft >= shot.at + 2000 && f.folk);
    if (at0 && at1) out.bystanders = reactions(at0.folk, at1.folk).map((r, i) => ({ ...r, kind: at0.folk[i].kind }));
  }
  out.prompts = [...new Set(fr.flatMap((f) => f.prompt ?? []))];
  out.phases = [...new Set(fr.map((f) => f.phase))];
  out.verdict = judge({ slideCm: out.slideCm ?? 0, popDeg: out.pop?.deg ?? 0, under: out.camera.under, cuts: cuts.filter((c) => c.kind === 'cut').length, snaps: out.clipSnaps, stride: out.stride ?? null });
  return out;
}

const keyAct = (page, at, key, how = 'press') => ({ at, press: key, run: () => page.keyboard[how](key) });

async function playMap(page, plan, film, log) {
  const tag = `map-${plan.planet}-${plan.ship}-${plan.quality}`;
  const want = (s) => plan.steps.includes(s);
  const note = (step, how, words) => log.push({ step, how, words });
  // A start set by a hook: the ship put off the planet, as the portal check does.
  const placed = await page.evaluate((id) => {
    const d = window.__universeDebug;
    const p = d.planets.find((x) => x.id === id);
    if (!p) return false;
    const c = p.group.position;
    const r = p.radius ?? 18;
    d.state.ship = { ...d.state.ship, x: c.x + r * 1.25, y: c.y + r * 0.3, z: c.z + r * 0.25, speed: 0, vy: 0 };
    return true;
  }, plan.planet);
  if (!placed) throw new Error(`no planet ${plan.planet}`);
  await film.step(3000);
  // P1 by hands: E at the planet, the way a visitor lands on the map
  if (want('P1')) {
    const s = await film.strip('P1', 'approach and touchdown, by E', { span: 12000, fps: 4, acts: [keyAct(page, 300, 'e')] });
    const where = s.frames.at(-1);
    note('P1', 'hands', `E at ${plan.planet}: phase ${where.phase ?? 'none'}, the page at ${where.hash}; prompts ${JSON.stringify([...new Set(s.frames.flatMap((f) => f.prompt))])}`);
    // back to the map and off the planet for the rest, which the hands cannot reach
    if (!/#\/universe/.test(where.hash) || where.phase == null) {
      // (back to the map on the wall's clock: a paused clock loads nothing), and the probe put in again
      await page.clock.resume();
      await page.goto(page.url().replace(/#.*$/, '#/universe'));
      await page.waitForFunction(() => window.__universe?.().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
      await page.clock.pauseAt(Date.now() + 500);
      await page.evaluate(() => {
        window.__pathProbe = null;
      });
      await page.evaluate(installProbe, METRE);
    }
  }
  // the ground beside the ship: only the dev hook's startFoot lands there
  const began = await page.evaluate(async (id) => {
    const d = window.__universeDebug;
    const p = d.planets.find((x) => x.id === id);
    const c = p.group.position;
    const r = p.radius ?? 18;
    d.state.ship = { ...d.state.ship, x: c.x + r * 1.25, y: c.y + r * 0.3, z: c.z + r * 0.25, speed: 0, vy: 0 };
    return d.startFoot({ id });
  }, plan.planet);
  if (!began) throw new Error('startFoot refused');
  await page.evaluate(() => window.__pathProbe.frame());
  if (want('P1')) await film.strip('P1', 'touchdown beside the ship (the hook’s startFoot)', { span: 3600, fps: 15, how: 'hook' });
  if (want('P2')) await film.strip('P2', want('P1') ? 'the way out' : 'touchdown and the way out', { span: want('P1') ? 2400 : 5200, fps: 15, how: 'hook start, then nothing pressed' });
  else await film.step(6000);
  // wait, filmed or not, for the walk
  for (let i = 0; i < 60 && (await page.evaluate(() => window.__universeDebug.foot.phase)) !== 'walk'; i++) await film.step(500);
  if (want('P3')) await film.strip('P3', 'the first steps: W from standing', { span: 2000, fps: 15, acts: [keyAct(page, 200, 'w', 'down'), keyAct(page, 1800, 'w', 'up')] });
  if (want('P4')) {
    await film.strip('P4', 'walk, then run (Shift), stop', { span: 5000, fps: 8, acts: [keyAct(page, 100, 'w', 'down'), keyAct(page, 1800, 'Shift', 'down'), keyAct(page, 3800, 'Shift', 'up'), keyAct(page, 3800, 'w', 'up')] });
    await film.strip('P4', 'turning on the spot (D held), then walking a curve', { span: 3000, fps: 15, acts: [keyAct(page, 100, 'd', 'down'), keyAct(page, 1500, 'w', 'down'), keyAct(page, 2600, 'd', 'up'), keyAct(page, 2900, 'w', 'up')] });
  }
  if (want('P5')) {
    await film.strip('P5', 'looking: the mouse round, P to first person and back', {
      span: 3000,
      fps: 15,
      acts: [
        { at: 100, run: () => page.mouse.move(plan.width / 2, plan.height / 2) },
        { at: 200, press: 'mouse', run: () => page.mouse.move(plan.width / 2 + 300, plan.height / 2 - 60, { steps: 6 }) },
        keyAct(page, 1200, 'p'),
        keyAct(page, 2200, 'p'),
      ],
    });
  }
  if (want('P6')) {
    // to the nearest who speaks: walked there by a hook (the film cannot steer by eye), then spoken to by hands
    const spot = await page.evaluate(() => {
      const f = window.__universeDebug.foot;
      const S = f.debug;
      const spots = (f.spots ?? []).filter((s) => s.resident || s.say);
      if (!spots.length) return null;
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const best = spots.sort((a, b) => dot(b.n, S.me.n) - dot(a.n, S.me.n))[0];
      const n = best.n;
      const to = n.map((x, i) => x - S.me.n[i]);
      const back = S.me.n.map((x, i) => n[i] - (to[i] / (Math.hypot(...to) || 1)) * 2.2 * 0.027 / S.R);
      const l = Math.hypot(...back);
      S.me = { ...S.me, n: back.map((x) => x / l) };
      const fl = n.map((x, i) => x - S.me.n[i]);
      const k = dot(fl, S.me.n);
      const f0 = fl.map((x, i) => x - S.me.n[i] * k);
      const m = Math.hypot(...f0);
      S.me.f = f0.map((x) => x / m);
      return { name: best.resident?.name ?? best.say?.name ?? best.label ?? '?', says: Boolean(best.say) };
    });
    note('P6', 'hook', spot ? `put 2.2 m from ${spot.name}, facing them` : 'nobody to meet on this ground');
    if (spot) {
      await film.strip('P6', `meeting: walk up, hold Alt, 1 talk, 2 greet`, {
        span: 6000,
        fps: 8,
        acts: [keyAct(page, 100, 'w', 'down'), keyAct(page, 700, 'w', 'up'), keyAct(page, 1000, 'Alt', 'down'), keyAct(page, 1600, '1'), keyAct(page, 3600, '2'), keyAct(page, 5200, 'Alt', 'up')],
      });
    }
  }
  if (want('P7')) {
    // the squads come of themselves (12 to 20 s of game time); wait for one, then T to lock and F held
    for (let i = 0; i < 80 && !(await page.evaluate(() => window.__universeDebug.foot.info()?.troops.length)); i++) await film.step(500);
    await film.strip('P7', 'fighting: T to lock, F held', { span: 8000, fps: 8, acts: [keyAct(page, 200, 't'), keyAct(page, 400, 'f', 'down'), keyAct(page, 7600, 'f', 'up')] });
    await film.strip('P7', 'the fight going on: F held, moving (A, D)', { span: 8000, fps: 8, acts: [keyAct(page, 100, 'f', 'down'), keyAct(page, 200, 'a', 'down'), keyAct(page, 2200, 'a', 'up'), keyAct(page, 2300, 'd', 'down'), keyAct(page, 4300, 'd', 'up'), keyAct(page, 7800, 'f', 'up')] });
  }
  if (want('P8')) note('P8', 'absent', 'no way into a saber duel from the map’s ground was found by the keys');
  if (want('P9')) {
    // back to the ship: turned toward it by a hook, then walked and boarded by hands (G)
    await page.evaluate(() => {
      const S = window.__universeDebug.foot.debug;
      const n = S.spot.n;
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const to = n.map((x, i) => x - S.me.n[i]);
      const k = dot(to, S.me.n);
      const f0 = to.map((x, i) => x - S.me.n[i] * k);
      const m = Math.hypot(...f0);
      if (m > 1e-9) S.me.f = f0.map((x) => x / m);
    });
    // the long walk is not filmed: W held until the ship is 8 m off (or a minute of game time)
    await page.keyboard.down('w');
    for (let i = 0; i < 120 && ((await page.evaluate(() => window.__universeDebug.foot.info()?.ship.dist)) ?? 0) > 8; i++) await film.step(500);
    note('P9', 'hands', `walked to the ship with W held: ${await page.evaluate(() => Math.round(window.__universeDebug.foot.info()?.ship.dist ?? -1))} m off after the unfilmed walk`);
    await film.strip('P9', 'back aboard: the last metres, its prompt, G', { span: 6000, fps: 8, acts: [keyAct(page, 2500, 'w', 'up'), keyAct(page, 2800, 'g')] });
  }
  if (want('P10')) await film.strip('P10', 'lift-off', { span: 5000, fps: 15, how: 'nothing pressed' });
  return tag;
}

// A galaxy world that keeps its own surface (#/galaxy/<world>, then its /surface): the flight's E
// beside the planet lands, a visitor's own way down. Its keys are the surface's (scene.js's KEYS).
async function playGalaxy(page, plan, film, log) {
  const tag = `galaxy-${plan.world}-${plan.ship}-${plan.quality}`;
  const want = (s) => plan.steps.includes(s);
  const note = (step, how, words) => log.push({ step, how, words });
  const sf = () => page.evaluate(() => window.__surface?.() ?? null);
  // the start, by a hook: stopped just off the planet, inside E's reach (as galaxy-land-check.mjs does)
  const beside = await page.evaluate(() => {
    const st = window.__galaxyDebug?.state;
    const p = st?.space?.solids?.find((o) => o.planet);
    if (!p || !st.ship) return false;
    st.auto = null;
    Object.assign(st.ship, { x: p.at[0], y: p.at[1], z: p.at[2] + p.r + 2, heading: Math.PI, pitch: 0, bank: 0, speed: 0, vy: 0, lift: 0, touch: null });
    return true;
  });
  if (!beside) throw new Error(`no planet to stop beside at ${plan.world}`);
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__galaxy?.().at)) !== 'planet'; i++) await film.step(250);
  // P1, by hands: E; the page goes to the surface, which comes up on the wall's clock
  await film.strip('P1', 'E beside the planet: the way down', { span: 3000, fps: 8, acts: [keyAct(page, 200, 'e')] });
  await page.clock.resume();
  await page.waitForFunction(() => window.__surface?.()?.phase, null, { timeout: 900000, polling: 1000 });
  await page.clock.pauseAt(Date.now() + 500);
  await page.evaluate(() => {
    window.__pathProbe = null;
  });
  await page.evaluate(installProbe, 1);
  note('P1', 'hands', `E at ${plan.world}: the page went to ${await page.evaluate(() => window.location.hash)}; the surface came up on the wall's clock (its loading is not filmed)`);
  if (want('P1')) await film.strip('P1', 'the ship coming down onto the surface', { span: 6000, fps: 8, how: 'nothing pressed (a key here skips the landing)' });
  if (want('P2')) await film.strip('P2', 'the way out', { span: 3000, fps: 15, how: 'nothing pressed' });
  for (let i = 0; i < 60 && (await sf())?.phase !== 'walk'; i++) await film.step(500);
  if (want('P3')) await film.strip('P3', 'the first steps: W from standing', { span: 2000, fps: 15, acts: [keyAct(page, 200, 'w', 'down'), keyAct(page, 1800, 'w', 'up')] });
  if (want('P4')) {
    await film.strip('P4', 'walk, then run (Shift), stop', { span: 5000, fps: 8, acts: [keyAct(page, 100, 'w', 'down'), keyAct(page, 1800, 'Shift', 'down'), keyAct(page, 3800, 'Shift', 'up'), keyAct(page, 3800, 'w', 'up')] });
    await film.strip('P4', 'turning (D held), then a curve', { span: 3000, fps: 15, acts: [keyAct(page, 100, 'd', 'down'), keyAct(page, 1500, 'w', 'down'), keyAct(page, 2600, 'd', 'up'), keyAct(page, 2900, 'w', 'up')] });
  }
  if (want('P5')) await film.strip('P5', 'looking: the mouse round, P to the other view and back', { span: 3000, fps: 15, acts: [{ at: 100, run: () => page.mouse.move(plan.width / 2, plan.height / 2) }, { at: 200, press: 'mouse', run: () => page.mouse.move(plan.width / 2 + 300, plan.height / 2 - 60, { steps: 6 }) }, keyAct(page, 1200, 'p'), keyAct(page, 2200, 'p')] });
  if (want('P6')) {
    const met = await page.evaluate(() => {
      const s = window.__surface();
      const me = s.you;
      const folk = (s.people ?? []).filter((a) => a.at).sort((a, b) => Math.hypot(a.at[0] - me.x, a.at[1] - me.z) - Math.hypot(b.at[0] - me.x, b.at[1] - me.z));
      const a = folk[0];
      if (!a) return null;
      const ang = Math.atan2(me.x - a.at[0], me.z - a.at[1]);
      window.__surfaceScene.put(a.at[0] + Math.sin(ang) * 2.5, a.at[1] + Math.cos(ang) * 2.5);
      return { kind: a.kind, id: a.id, far: Math.round(Math.hypot(a.at[0] - me.x, a.at[1] - me.z)) };
    });
    note('P6', 'hook', met ? `set down 2.5 m from the nearest person (${met.kind}, ${met.far} m off), then by hands` : 'nobody on this ground');
    if (met) await film.strip('P6', 'meeting: N to speak, then E', { span: 6000, fps: 8, acts: [keyAct(page, 300, 'n'), keyAct(page, 2500, 'n'), keyAct(page, 4200, 'e')] });
  }
  if (want('P7')) {
    // a hostile: whoever the ground has; else one put ahead by the cast's hook
    let foe = await page.evaluate(() => Boolean(window.__surface().fight?.hostiles?.length));
    if (!foe) {
      foe = await page.evaluate(() => Boolean(window.__surfaceScene?.cast?.spawn?.('stormtrooper', { ahead: 12 })));
      note('P7', 'hook', foe ? 'no hostile came of itself: one put 12 m ahead by the cast’s hook' : 'no hostile, and the hook gave none');
    }
    await film.strip('P7', 'fighting: F held at what is ahead', { span: 8000, fps: 8, acts: [keyAct(page, 200, 'f', 'down'), keyAct(page, 7600, 'f', 'up')] });
    await film.strip('P7', 'the fight going on: F held, moving (A, D)', { span: 6000, fps: 8, acts: [keyAct(page, 100, 'f', 'down'), keyAct(page, 200, 'a', 'down'), keyAct(page, 2200, 'a', 'up'), keyAct(page, 2300, 'd', 'down'), keyAct(page, 4300, 'd', 'up'), keyAct(page, 5800, 'f', 'up')] });
  }
  if (want('P8')) note('P8', 'absent', 'no duel offered on this ground by the keys alone (a quest may give one: not followed here)');
  if (want('P9')) {
    const back = await page.evaluate(() => {
      const s = window.__surface();
      const [x, , z] = s.ship.at;
      const yaw = Math.atan2(x - s.you.x, z - s.you.z);
      window.__surfaceScene.put(x - Math.sin(yaw) * 9, z - Math.cos(yaw) * 9);
      return true;
    });
    note('P9', 'hook', back ? 'set down 9 m from the ship; then the walk and E by hands' : 'no ship');
    await film.strip('P9', 'back aboard: W toward the ship, E', { span: 6000, fps: 8, acts: [keyAct(page, 100, 'w', 'down'), keyAct(page, 3000, 'w', 'up'), keyAct(page, 3200, 'e')] });
  }
  if (want('P10')) await film.strip('P10', 'lift-off', { span: 6000, fps: 8, how: 'nothing pressed' });
  return tag;
}

// Tatooine, the example world (#/tatooine?walk=1): its walk is the eye at 1.7 m with
// no body, so a strip there measures the camera alone (src/tatooine/world/view.js).
async function playTatooine(page, plan, film, log) {
  const tag = `tatooine-${plan.quality}`;
  const note = (step, how, words) => log.push({ step, how, words });
  for (const s of ['P1', 'P2']) note(s, 'absent', 'Tatooine has no ship and no landing: the page opens on the ground');
  await film.strip('P3', 'the first steps: W from standing', { span: 2000, fps: 15, acts: [keyAct(page, 200, 'KeyW', 'down'), keyAct(page, 1800, 'KeyW', 'up')] });
  await film.strip('P4', 'walk, run (Shift), stop', { span: 6000, fps: 8, acts: [keyAct(page, 100, 'KeyW', 'down'), keyAct(page, 2100, 'ShiftLeft', 'down'), keyAct(page, 4100, 'ShiftLeft', 'up'), keyAct(page, 4100, 'KeyW', 'up')] });
  await film.strip('P4', 'turning (A held) while walking', { span: 3000, fps: 15, acts: [keyAct(page, 100, 'KeyW', 'down'), keyAct(page, 100, 'KeyA', 'down'), keyAct(page, 2600, 'KeyA', 'up'), keyAct(page, 2900, 'KeyW', 'up')] });
  await film.strip('P5', 'looking: a drag round', {
    span: 2000,
    fps: 15,
    acts: [{ at: 100, run: () => page.mouse.move(plan.width / 2, plan.height / 2) }, { at: 150, run: () => page.mouse.down() }, { at: 200, press: 'drag', run: () => page.mouse.move(plan.width / 2 + 400, plan.height / 2 + 60, { steps: 8 }) }, { at: 1500, run: () => page.mouse.up() }],
  });
  for (const s of ['P6', 'P7', 'P8', 'P9', 'P10']) note(s, 'absent', 'nothing on Tatooine’s walk does this: no people to meet, no fight, no ship');
  return tag;
}

async function main() {
  const plan = filmPlan(process.argv.slice(2));
  mkdirSync(plan.out, { recursive: true });
  const server = await devServer();
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', args: launchArgs({ angle: angleFor() }) });
  const log = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: plan.width, height: plan.height }, deviceScaleFactor: 1 });
    await ctx.addInitScript((kind) => {
      const store = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': JSON.stringify(kind), 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-3d': 'on', 'tp-universe-panel': '"tucked"' };
      for (const [k, v] of Object.entries(store)) window.localStorage.setItem(k, v);
    }, plan.ship);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.clock.install();
    await page.clock.resume();
    const map = plan.ground === 'map';
    const url = { map: `/?quality=${plan.quality}&fps=30#/universe`, galaxy: `/?quality=${plan.quality}&fps=30#/galaxy/${plan.world}`, tatooine: plan.path ? `/#/tatooine?path&q=${plan.quality}&proof` : `/#/tatooine?walk=1&q=${plan.quality}` }[plan.ground];
    await page.goto(`${server.base}${url}`, { waitUntil: 'domcontentloaded', timeout: 600000 });
    const up = { map: () => window.__universe?.().ship && window.__universeDebug?.state?.model, galaxy: () => window.__galaxyDebug?.state?.ship && window.__galaxy?.(), tatooine: () => window.__tatooine__?.ready }[plan.ground];
    await page.waitForFunction(up, null, { timeout: 600000, polling: 500 });
    if (plan.path) {
      // the character's film (--path): its own strips, read from the path's hook, not the probe
      await page.waitForFunction(() => window.__tatooine__?.path?.read().ready, null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(2000);
      await page.clock.pauseAt(Date.now() + 1000);
      await page.mouse.click(plan.width / 2, plan.height / 2);
      const { rows } = await filmPath(page, plan, log);
      if (errors.length) console.log(`page errors: ${[...new Set(errors)].slice(0, 5).join(' | ')}`);
      if (rows.some((r) => r.breaks.length)) process.exitCode = 1;
      return;
    }
    console.log('the map is up');
    await page.waitForTimeout(2000);
    await page.clock.pauseAt(Date.now() + 1000);
    if (!(await page.evaluate(installProbe, map ? METRE : 1))) throw new Error('the probe could not go in');
    void map;
    await page.mouse.click(plan.width / 2, plan.height / 2);
    const film = filmer(page, plan, { map: `map-${plan.planet}-${plan.ship}-${plan.quality}`, galaxy: `galaxy-${plan.world}-${plan.ship}-${plan.quality}`, tatooine: `tatooine-${plan.quality}` }[plan.ground]);
    const tag = await { map: playMap, galaxy: playGalaxy, tatooine: playTatooine }[plan.ground](page, plan, film, log);
    for (const s of film.strips) s.tag = tag;
    const results = film.strips.map((s) => ({ ...measure(s), title: s.title, sheet: s.sheet, worst: s.worst }));
    writeFileSync(join(plan.out, `${tag}.json`), JSON.stringify({ plan, log, results, errors: [...new Set(errors)].slice(0, 40), raw: film.strips.map(({ id, title, frames, clips, presses }) => ({ id, title, presses, clips, frames: frames.map((f) => ({ ...f, joints: undefined })) })) }, null, 1));
    for (const r of results) console.log(`${r.id.padEnd(4)} ${(r.verdict ?? 'ok').padEnd(6)} ${r.title} :: ${JSON.stringify({ slide: r.slideCm, sole: r.soleCm, stride: r.stride, pop: r.pop, cam: r.camera, turn: r.cameraTurn, covered: r.walkerCovered, bystanders: r.bystanders, cuts: r.cuts.length, resp: r.response, prompts: r.prompts, phases: r.phases })}`);
    for (const l of log) console.log(`note ${l.step} [${l.how}] ${l.words}`);
  } finally {
    await browser.close();
    server.stop();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
