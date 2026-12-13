/* global window, document */
// Rendered surface NPC check. Owns a Vite server and an isolated Edge profile;
// never reads the owner's browser profile. --capture-only records the current
// Tatooine route without running scenarios; it is not a pre-change baseline. Artifacts stay in
// lab/npc-living. Controlled scenarios use the scene's existing DEV life hook.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { browserPath } from './anim-check.mjs';
import { freePort } from './lib/noise.mjs';

const captureOnly = process.argv.includes('--capture-only');
const software = process.argv.includes('--software');
const webgl = process.argv.includes('--webgl');
// --cast: the living cast's ground check (lane E) alone: someone met, left, the page reloaded, and the same person met again
// (on Nevarro: Tatooine's ground is the Battlefront engine's now, gameLevels.js's surfaceTo)
const castOnly = process.argv.includes('--cast');
// --flight: the planet flight's half (lane E): someone met low over a planet, the page reloaded, the same one met again; then in a pocket universe (?seed=)
const flightOnly = process.argv.includes('--flight');
const planet = process.argv.find((a) => a.startsWith('--planet='))?.slice(9) ?? 'hoth';
// --foot: the lock-on on a supported touch tablet (744 × 1133): on by itself near a hostile, it turns the camera only for a hand that's aiming
const footOnly = process.argv.includes('--foot');
const route = process.argv.find((a) => a.startsWith('--world='))?.slice(8) ?? (castOnly || footOnly ? 'nevarro' : 'tatooine');
const fixtureOnly = process.argv.includes('--fixture-only');
const out = resolve('lab/npc-living');
await mkdir(out, { recursive: true });
process.env.VITE_ASSET_BASE ??= 'https://assets.tilakpatell.com';
const result = { captureOnly, software, webgl, fixtureOnly, route, assets: process.env.VITE_ASSET_BASE, started: new Date().toISOString(), errors: [], failedRequests: [], failedResponses: [], checks: [] };
result.sources = Object.fromEntries(await Promise.all(['src/components/galaxy/surface/actors.js', 'src/components/galaxy/surface/actorRoutine.js', 'src/components/galaxy/surface/needs.js', 'src/lib/ai/disposition.js', 'src/lib/ai/dispositionStore.js'].map(async (file) => [file, createHash('sha256').update(await readFile(file)).digest('hex')])));
const server = await createServer({
  cacheDir: resolve(out, 'vite-cache'),
  server: { host: '127.0.0.1', port: await freePort(), strictPort: true }, logLevel: 'error',
  plugins: [{ name: 'npc-check-fixture', configureServer(server) {
    server.middlewares.use('/__npc_living_check__', (_req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>NPC living check fixture</title></head><body style="margin:0;background:#171e24;color:white;font:14px system-ui"><div style="position:absolute;left:18px;top:12px;z-index:1">Controlled createActors fixture · product model loader and behaviour · fixed simulation steps</div></body></html>');
    });
  } }],
});

function record(name, pass, evidence) {
  result.checks.push({ name, pass: Boolean(pass), evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
}

function attachDiagnostics(page, phase) {
  page.on('pageerror', (e) => result.errors.push({ phase, type: 'pageerror', text: e.message }));
  page.on('console', (m) => { if (m.type() === 'error') result.errors.push({ phase, type: 'console', text: m.text().slice(0, 500) }); });
  // (the cast's and the flight's halves reload on purpose: a request cut short by that is no failure)
  page.on('requestfailed', (r) => !((castOnly || flightOnly || footOnly) && r.failure()?.errorText === 'net::ERR_ABORTED') && result.failedRequests.push({ phase, url: r.url(), error: r.failure()?.errorText }));
  page.on('response', (r) => { if (r.status() >= 400) result.failedResponses.push({ phase, status: r.status(), url: r.url() }); });
}

async function waitSimulation(page, seconds, timeout = 90000) {
  const start = await page.evaluate(() => window.__surface?.()?.t ?? 0);
  await page.waitForFunction(({ start, seconds }) => (window.__surface?.()?.t ?? 0) - start >= seconds, { start, seconds }, { timeout });
}

async function routeReady(page, timeout = 180000) {
  const start = Date.now();
  let logged = 0;
  let state;
  while (Date.now() - start < timeout) {
    for (const label of ['Skip the basics', 'Go in anyway']) {
      const skip = page.getByRole('button', { name: label });
      if (await skip.count()) await skip.first().click({ timeout: 1000 }).catch(() => {});
    }
    if ((await page.locator('body').innerText()).includes('ANY KEY TO SKIP')) await page.keyboard.press('Space');
    state = await page.evaluate(() => ({ text: document.body.innerText.slice(-2200), ready: Boolean(window.__surfaceScene?.life) && (window.__surface?.()?.t ?? 0) > 1, count: window.__surfaceScene?.life?.actors?.length ?? 0, sim: window.__surface?.()?.t, frames: window.__surface?.()?.frames }));
    if (Date.now() - logged > 30000) {
      console.log(`route: ${Math.round((Date.now() - start) / 1000)}s elapsed; ${state.count} actors, simulation ${state.sim ?? 'not started'}`);
      logged = Date.now();
    }
    if (state.ready && state.count) return state;
    await page.waitForTimeout(1000);
  }
  return state;
}

// In the real route this is observation only: every figure call is forwarded
// unchanged. The trace records the exact motion supplied to the product body.
function installObservation() {
  const s = window.__surfaceScene;
  const wrapped = new WeakSet();
  const sample = (a) => {
    if (a.fig && !wrapped.has(a.fig)) {
      wrapped.add(a.fig);
      const update = a.fig.update;
      a.fig.update = function (dt, move, motion) {
        a.__qaMotion = { dt, move, ...motion };
        return update.call(this, dt, move, motion);
      };
    }
    return { id: a.spec.id ?? `actor-${a.n}`, key: a.key, kind: a.spec.kind, at: a.holder.position.toArray(), brain: [a.b.x, a.b.z], use: a.b.use?.want.id ?? null, want: a.b.want?.id ?? null, flee: Boolean(a.b.flee), hold: a.b.hold, resume: Boolean(a.b.interrupted), motion: a.__qaMotion ?? null, disposition: a.disposition?.view() ?? null };
  };
  window.__npcCapture = (id) => {
    const actor = s.life.actors.find((a) => a.spec.id === id || `actor-${a.n}` === id);
    return actor ? sample(actor) : null;
  };
  s.life.actors.forEach(sample);
}

async function realActors(page) {
  await page.evaluate(installObservation);
  const target = await page.evaluate(() => {
    const s = window.__surfaceScene;
    const a = s.life.find('owen') ?? s.life.actors.find((a) => a.fig && !a.spec.still && a.spec.says && !a.spec.zone);
    if (!a) return null;
    s.put(a.b.x + 12, a.b.z + 10);
    s.view([a.b.x + 9, 6, a.b.z + 10], [a.b.x, 1, a.b.z]);
    return a.spec.id ?? `actor-${a.n}`;
  });
  if (!target) throw new Error('No real route actor is available');
  await waitSimulation(page, 3);
  if (target === 'owen') {
    const working = await page.waitForFunction(() => Boolean(window.__surfaceScene.life.find('owen')?.b.use), null, { timeout: 60000 }).then(() => true).catch(() => false);
    record('real route Owen reaches ordinary vaporator work', working, await page.evaluate((id) => window.__npcCapture(id), target));
  }
  const calm = await page.evaluate((id) => window.__npcCapture(id), target);
  await page.screenshot({ path: resolve(out, 'desktop-calm.png') });
  const stimulus = await page.evaluate((id) => {
    const s = window.__surfaceScene;
    const a = s.life.actors.find((a) => a.spec.id === id || `actor-${a.n}` === id);
    const p = { x: a.b.x + Math.sin(a.b.yaw) * 1.4, y: a.holder.position.y, z: a.b.z + Math.cos(a.b.yaw) * 1.4 };
    s.put(p.x, p.z);
    s.life.hear({ at: p, by: 'player', kind: 'shot', zone: a.spec.zone ?? null });
    return { source: p, actorBefore: window.__npcCapture(id), sim: window.__surface().t };
  }, target);
  const samples = [];
  for (let i = 0; i < 8; i++) {
    await waitSimulation(page, 0.5);
    samples.push(await page.evaluate((id) => window.__npcCapture(id), target));
  }
  await page.screenshot({ path: resolve(out, 'desktop-threat.png') });
  const moved = Math.max(...samples.map((s) => Math.hypot(s.at[0] - stimulus.actorBefore.at[0], s.at[2] - stimulus.actorBefore.at[2])));
  record('real route nearby talker physically escapes', moved > 0.4 && samples.some((s) => Math.hypot(s.motion?.speed ?? 0, s.motion?.side ?? 0) > 0.2), { target, moved, motion: samples.map((s) => s.motion) });
  record('real route visible player source is remembered', samples.some((s) => s.disposition?.grievance > 0), { target, dispositions: samples.map((s) => s.disposition) });
  await page.evaluate((id) => {
    const s = window.__surfaceScene;
    const a = s.life.actors.find((a) => a.spec.id === id || `actor-${a.n}` === id);
    s.put(a.b.x + 15, a.b.z + 10);
  }, target);
  const returned = target === 'owen' ? await page.waitForFunction(() => Boolean(window.__surfaceScene.life.find('owen')?.b.use), null, { timeout: 90000 }).then(() => true).catch(() => false) : null;
  if (target === 'owen') record('real route Owen returns to his activity', returned, await page.evaluate((id) => window.__npcCapture(id), target));
  await page.screenshot({ path: resolve(out, 'desktop-returned.png') });
  return { calm, stimulus, samples, returned, render: await page.evaluate(() => JSON.parse(JSON.stringify(window.__surfaceScene.renderer.info))) };
}

async function fixture(page, base) {
  console.log('fixture: loading product modules');
  await page.goto(`${base}__npc_living_check__`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const [THREE, { createActors }, { createSolids }] = await Promise.all([import('/node_modules/three/build/three.module.js'), import('/src/components/galaxy/surface/actors.js'), import('/src/components/galaxy/surface/walker.js')]);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.append(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#91b6c8');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x64513b, 2.8));
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(6, 16, 5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 150);
    camera.position.set(12, 8, 15);
    camera.lookAt(2, 0.8, 1);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 100), new THREE.MeshStandardMaterial({ color: '#c5aa7a' }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3, 7), new THREE.MeshStandardMaterial({ color: '#655a4f' }));
    wall.position.set(4, 1.5, 2);
    scene.add(wall);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.6), new THREE.MeshStandardMaterial({ color: '#54859a' }));
    bench.position.set(0, 0.6, 3.5);
    scene.add(bench);
    const solids = createSolids();
    solids.box(4, 2, 0.3, 3.5, 0, { top: 3 });
    const world = { heightAt: () => 0, normalAt: () => [0, 1, 0], solids, reach: 120 };
    const specs = [
      { kind: 'jawa', id: 'worker', at: [0, 0], roam: 4, speed: 1.1, needs: ['work'], says: ['Busy at the station.'] },
      { kind: 'jawa', id: 'listener', at: [8, 2], still: true, face: -Math.PI / 2, says: ['Behind the wall.'] },
      { kind: 'jawa', id: 'fixed', at: [-3, 2], still: true, face: Math.PI / 2, says: ['I stay here.'] },
      { kind: 'jawa', id: 'far', at: [60, 0], still: true },
    ];
    const wants = [{ id: 'work', kind: 'work', at: [0, 2], slots: 1, clip: 'kneel.fix', pause: 12 }];
    let life;
    let t = 0;
    let you = { x: -12, y: 0, z: 8, yaw: 0, speed: 0 };
    const make = () => createActors({ parent: scene, world, life: specs, wants, seed: 65, place: 'npc-living-check-fixture' });
    life = make();
    const motions = new Map();
    const wrapped = new WeakSet();
    const observe = () => {
      for (const a of life.actors) if (a.fig && !wrapped.has(a.fig)) {
        wrapped.add(a.fig);
        const update = a.fig.update;
        a.fig.update = function (dt, move, motion) {
          motions.set(a.spec.id, { dt, move, ...motion });
          return update.call(this, dt, move, motion);
        };
      }
    };
    const snapshot = () => ({ t, render: { ...renderer.info.render }, people: life.actors.map((a) => ({ id: a.spec.id, key: a.key, at: a.holder.position.toArray(), use: a.b.use?.want.id ?? null, want: a.b.want?.id ?? null, wait: a.b.wait, flee: Boolean(a.b.flee), resume: Boolean(a.b.interrupted), motion: motions.get(a.spec.id) ?? null, disposition: a.disposition?.view() ?? null, rigged: Boolean(a.fig?.anim), visible: a.holder.visible })) });
    window.__npcFixture = {
      ready: () => life.actors.every((a) => Boolean(a.fig)),
      snapshot,
      source(visible) {
        const a = life.find('worker');
        you = { x: a.b.x + Math.sin(a.b.yaw) * 1.4, y: 0, z: a.b.z + Math.cos(a.b.yaw) * 1.4, yaw: a.b.yaw + Math.PI, speed: 0 };
        life.hear({ at: you, by: visible ? 'player' : null, kind: 'shot', zone: null });
        return { ...you };
      },
      leave() { you = { x: -12, y: 0, z: 8, yaw: 0, speed: 0 }; },
      say() { return life.say(life.find('worker')); },
      async advance(seconds) {
        const samples = [];
        for (let i = 0; i < Math.ceil(seconds * 30); i++) {
          await new Promise((r) => window.requestAnimationFrame(r));
          observe();
          life.update(1 / 30, you, { x: 1, y: 0, z: 1 });
          t += 1 / 30;
          renderer.render(scene, camera);
          if (i % 3 === 0) samples.push(snapshot());
        }
        return samples;
      },
      recreate() { life.dispose(); life = make(); return window.localStorage.getItem('tp-npc-memory-v1'); },
    };
  });
  console.log('fixture: waiting for model loader');
  await page.waitForFunction(() => window.__npcFixture?.ready(), null, { timeout: 90000 });
  console.log('fixture: figures ready');
  const person = (s, id = 'worker') => s.people.find((p) => p.id === id);
  const run = (seconds) => page.evaluate((seconds) => window.__npcFixture.advance(seconds), seconds);
  let work = [];
  for (let i = 0; i < 8 && !work.some((s) => person(s).use === 'work'); i++) work.push(...await run(1));
  record('fixture ordinary worker reaches and uses its activity', work.some((s) => person(s).use === 'work'), { first: work[0], last: work.at(-1) });
  await page.screenshot({ path: resolve(out, 'fixture-working.png') });
  await page.evaluate(() => window.__npcFixture.source(false));
  const heard = await run(2.5);
  record('fixture unattributed sound causes stress without accusation', person(heard[0]).disposition?.stress > 0 && heard.every((s) => person(s).disposition?.grievance === 0), person(heard.at(-1)));
  await page.evaluate(() => window.__npcFixture.leave());
  const recovering = [];
  for (let i = 0; i < 38 && !recovering.some((s) => person(s).use === 'work'); i++) recovering.push(...await run(1));
  record('fixture interrupted activity is reacquired after danger', recovering.some((s) => person(s).use === 'work') && recovering.some((s) => person(s).motion?.move > 0.1), { first: recovering[0], last: recovering.at(-1) });
  await page.screenshot({ path: resolve(out, 'fixture-resumed.png') });
  // A fresh episode, observed in front of the worker. The wall separates
  // the listener from the source; both still receive the same acoustic event.
  const before = await page.evaluate(() => window.__npcFixture.snapshot());
  const source = await page.evaluate(() => window.__npcFixture.source(true));
  const threat = await run(4);
  const first = person(before);
  const moved = Math.max(...threat.map((s) => Math.hypot(person(s).at[0] - first.at[0], person(s).at[2] - first.at[2])));
  record('fixture nearby dialogue does not freeze flight or body motion', moved > 0.5 && threat.some((s) => person(s).motion?.move > 0.1), { moved, source, first: threat[0], last: threat.at(-1) });
  record('fixture witness remembers player while wall listener does not', threat.some((s) => person(s).disposition?.grievance > 0) && threat.every((s) => person(s, 'listener').disposition?.grievance === 0) && person(threat[0], 'listener').disposition?.stress > 0, threat[0]);
  record('fixture fixed actor stays placed and far actor stays calm', threat.every((s) => Math.hypot(person(s, 'fixed').at[0] + 3, person(s, 'fixed').at[2] - 2) < 0.01 && person(s, 'far').disposition?.stress === 0), threat.at(-1));
  await page.screenshot({ path: resolve(out, 'fixture-threat.png') });
  const persisted = await page.evaluate(() => window.__npcFixture.recreate());
  await page.waitForFunction(() => window.__npcFixture.ready(), null, { timeout: 90000 });
  const reloaded = await run(0.1);
  record('fixture memory survives actor recreation through localStorage', Boolean(persisted) && person(reloaded[0]).disposition?.grievance > 0 && person(reloaded[0]).disposition?.memories.some((m) => m.by === 'player' && m.kind === 'shot') && person(reloaded[0]).disposition?.stress === 0, { before: person(threat.at(-1)), after: person(reloaded[0]), bytes: persisted?.length ?? 0 });
  return { work, heard, recovering, threat, reloaded, persisted: persisted ? JSON.parse(persisted) : null };
}

// The living cast on the ground: a hostile from a fixed quest slot is hurt
// badly and left alive; the page reloads (the ledger is written as the page
// goes) and the same slot gives the same person back, remembered, scarred,
// named over its head, with a line about last time. Then one downs you, and
// after another reload it says so.
async function castCheck(page) {
  const view = () => page.evaluate(() => window.__surfaceScene.cast.view());
  const spawn = async (kind) => {
    await page.evaluate((k) => window.__surfaceScene.cast.spawn(k), kind);
    await page.waitForFunction(() => window.__surfaceScene.cast.view().length > 0, null, { timeout: 30000 });
    await waitSimulation(page, 1);
  };
  const reload = async () => {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    const loaded = await routeReady(page);
    if (!loaded.ready) throw new Error('the route did not come back after the reload');
  };
  const meet = async () => {
    // (it sees you: a line from one that remembers you, its plate up close)
    await page.waitForFunction(() => window.__surfaceScene.cast.view()[0]?.line, null, { timeout: 30000 }).catch(() => {});
    return (await view())[0];
  };
  await page.evaluate(() => window.localStorage.removeItem('tp-cast-v1'));
  await spawn('stormtrooper');
  const first = (await view())[0];
  record('cast: a hostile on the ground is somebody, met for the first time', first && !first.remembered && /^TK-\d{4}$/.test(first.label), first);
  await page.evaluate(() => { window.__surfaceScene.cast.hit(1); window.__surfaceScene.cast.hit(2); });
  const hurt = (await view())[0];
  await page.screenshot({ path: resolve(out, 'cast-first-meeting.png') });
  await reload();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tp-cast-v1') ?? 'null'));
  await spawn('stormtrooper');
  const again = await meet();
  record('cast: after a reload the same slot gives the same person back, remembered', again && again.id === first.id && again.remembered && again.met >= 1, { first, hurt, again, saved: Boolean(saved) });
  record('cast: it bears the mark of last time and its name over its head', again?.marks.includes('scar') && again.scarred && / the [A-Z]/.test(again.label), again);
  record('cast: its line refers to last time (maimed)', Boolean(again?.line) && /feel the last one|healed|Damage on record|again/i.test(again.line[1]), again?.line);
  await page.screenshot({ path: resolve(out, 'cast-met-again.png') });
  await page.evaluate(() => window.__surfaceScene.cast.down());
  const downer = (await view())[0];
  record('cast: one who downs you says so', Boolean(downer?.line), downer?.line);
  await reload();
  await spawn('stormtrooper');
  const third = await meet();
  // (its line opens on the most salient thing between you, story.js's salient: maimed outranks downing you)
  record('cast: the third meeting remembers both meetings, and opens on the worst of them', third?.id === first.id && third.met >= 2 && third.tally?.downedYou >= 1 && /feel the last one|healed|One of us/i.test(third?.line?.[1] ?? ''), third);
  await page.screenshot({ path: resolve(out, 'cast-third-meeting.png') });
  return { first, hurt, again, downer, third };
}

// The ground war's leaders: a squad's leader near you is somebody; hurt
// badly, left, the page reloaded, the same leader at the same post remembers
// you, scarred, named, carrying its counter, with its line once it looks for you.
async function warCheck(page) {
  const war = () => page.evaluate(() => window.__surfaceScene.cast.war());
  const reload = async () => {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    const loaded = await routeReady(page);
    if (!loaded.ready) throw new Error('the route did not come back after the reload');
  };
  const leader = async () => {
    const ok = await page.waitForFunction(() => window.__surfaceScene.cast.war().length > 0, null, { timeout: 90000 }).then(() => true).catch(() => false);
    return ok ? (await war())[0] : null;
  };
  await page.evaluate(() => window.localStorage.removeItem('tp-cast-v1'));
  const first = await leader();
  const soldiers = await page.evaluate(() => window.__surfaceScene.groundWar?.debug?.().length ?? 0);
  record('war: a squad’s leader is somebody, a caller met for the first time', first && !first.remembered, { first, soldiers });
  if (!first) return { first, soldiers };
  // (hit from 16 m: picked off from range, story.js's `range`, so it comes back armoured)
  await page.evaluate(() => window.__surfaceScene.cast.warNear(16));
  await waitSimulation(page, 0.5);
  await page.evaluate(() => window.__surfaceScene.cast.warHit(2));
  const hurt = (await war()).find((v) => v.id === first.id);
  await page.screenshot({ path: resolve(out, 'war-first-meeting.png') });
  await reload();
  const back = await leader();
  const again = (await war()).find((v) => v.id === first.id) ?? back;
  await page.evaluate(() => window.__surfaceScene.cast.warNear(10));
  await page.evaluate(() => window.__surfaceScene.cast.warProvoke());
  await page.waitForFunction((id) => window.__surfaceScene.cast.war().find((v) => v.id === id)?.line, first.id, { timeout: 45000 }).catch(() => {});
  await waitSimulation(page, 0.5);
  const met = (await war()).find((v) => v.id === first.id);
  record('war: after a reload the same leader holds the same post, remembered', met?.remembered && met.met >= 1, { first, hurt, again, met });
  record('war: it bears its mark and its name, and brings its counter', met?.marks.includes('scar') && met.scarred && met.plate && / the [A-Z]/.test(met.label) && met.counter?.hpMax > first.hp, met);
  record('war: its line refers to last time', Boolean(met?.line), met?.line);
  await page.screenshot({ path: resolve(out, 'war-met-again.png') });
  return { first, hurt, again, met };
}

// planet flight: begin
// The planet flight: a predator, a patrol or a hostile streamed in round the
// ship is somebody; the ship hovers low beside it (a close pass, a meeting),
// the page reloads, and the same one, remembered, says or is told of its line
// with its name over it. Then the same planet from a pocket universe: its
// own people and its own ledger.
async function flightCheck(page, base) {
  const ready = async (word = 'tilakverse') => {
    const ok = await page.waitForFunction((w) => window.__FLIGHT_LIFE__?.cast?.universe === w && (window.__FLIGHT_LIFE__.cast.view() ?? []).some((v) => v.role !== 'hostile'), word, { timeout: 180000 }).then(() => true).catch(() => false);
    if (!ok) return null;
    return page.evaluate(() => window.__FLIGHT_LIFE__.cast.view());
  };
  const hover = (actor) => page.evaluate((id) => {
    const a = window.__FLIGHT_LIFE__.actors.get(id);
    if (!a) return false;
    window.__FLIGHT__.ship = { x: a.b.x + 25, z: a.b.z, y: a.b.y + 20, yaw: 0, pitch: 0, roll: 0, speed: 0 };
    return true;
  }, actor);
  const one = async (actor) => (await page.evaluate(() => window.__FLIGHT_LIFE__.cast.view())).find((v) => v.actor === actor);
  // (a hash alone doesn't make the flight again: a reload does)
  const visit = async (hash, word) => {
    await page.goto(`${base}?quality=low#${hash}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    return ready(word);
  };
  await page.goto(`${base}?quality=low#/fly/${planet}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.evaluate(() => window.localStorage.removeItem('tp-cast-v1'));
  const list = await visit(`/fly/${planet}`);
  record('flight: a planet’s predators, patrols and hostiles are somebody', Boolean(list?.length), { list: list?.slice(0, 6) });
  if (!list?.length) return { list };
  const target = list.find((v) => v.role !== 'hostile');
  await hover(target.actor);
  await page.waitForFunction((id) => window.__FLIGHT_LIFE__.cast.view().find((v) => v.actor === id)?.tally?.met >= 1, target.actor, { timeout: 60000 }).catch(() => {});
  const first = await one(target.actor);
  record('flight: a close pass is a meeting, written to the ledger', first?.tally?.met >= 1 && !first.remembered, first);
  await page.screenshot({ path: resolve(out, 'flight-first-meeting.png') });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready();
  await hover(target.actor);
  await page.waitForFunction((id) => window.__FLIGHT_LIFE__.cast.view().find((v) => v.actor === id)?.line, target.actor, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const again = await one(target.actor);
  record('flight: after a reload the same one is back, remembered, with its line and its name over it', again?.id === first?.id && again.remembered && Boolean(again.line) && again.plate, again);
  await page.screenshot({ path: resolve(out, 'flight-met-again.png') });
  // a pocket universe: the same planet and the same roster, its own people and ledger
  const pocketList = await visit(`/fly/${planet}?seed=bright%20sea`, 'bright sea');
  const inPocket = pocketList?.find((v) => v.actor === target.actor) ?? null;
  record('flight: in a pocket universe the same actor is someone else, met for the first time', inPocket && inPocket.id !== first.id && !inPocket.remembered, inPocket);
  if (inPocket) {
    await hover(target.actor);
    await page.waitForFunction((id) => window.__FLIGHT_LIFE__.cast.view().find((v) => v.actor === id)?.tally?.met >= 1, target.actor, { timeout: 60000 }).catch(() => {});
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    await ready('bright sea');
    await hover(target.actor);
    await page.waitForFunction((id) => window.__FLIGHT_LIFE__.cast.view().find((v) => v.actor === id)?.line, target.actor, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
  const pocketAgain = inPocket ? await one(target.actor) : null;
  const save = await page.evaluate(() => JSON.parse(window.localStorage.getItem('tp-cast-v1') ?? 'null'));
  const words = Object.keys(save?.universes ?? {});
  record('flight: the pocket remembers its own, in its own ledger, and the home one is untouched', pocketAgain?.remembered && Boolean(pocketAgain.line) && words.includes('bright sea') && words.includes('tilakverse'), { pocketAgain, words });
  await page.screenshot({ path: resolve(out, 'flight-pocket-again.png') });
  return { first, again, inPocket, pocketAgain, words };
}
// planet flight: end

async function footCheck(browser, url) {
  const context = await browser.newContext({ viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: true });
  await seedContext(context);
  const page = await context.newPage();
  attachDiagnostics(page, 'tablet');
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const loaded = await routeReady(page);
    record('744 × 1133 touch tablet enters the real surface', loaded.ready, loaded);
    if (!loaded.ready) return { loaded };
    const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
    await page.evaluate(() => window.__surfaceScene.cast.spawn('stormtrooper', { ahead: 8, hp: 99 }));
    await waitSimulation(page, 1);
    const cam = () => page.evaluate(() => window.__surfaceScene.cast.cam());
    // (the camera turned off the trooper by 0.5 rad, inside the lock's cone, and no hand on the screen)
    await page.evaluate(() => window.__surfaceScene.cast.turn(0.5));
    const before = await cam();
    await waitSimulation(page, 2);
    const idle = await cam();
    const turnedIdle = Math.abs(idle.yaw - before.yaw);
    record('tablet: the lock-on comes on by itself near a hostile, and does not turn the camera for an idle hand', coarse && idle.lockOn && Boolean(idle.lock) && turnedIdle < 0.02, { coarse, before, idle, turnedIdle });
    await page.screenshot({ path: resolve(out, 'foot-tablet-idle.png') });
    // (a hand that's aiming: fired just now, again and again)
    for (let i = 0; i < 8; i++) {
      await page.evaluate(() => window.__surfaceScene.cast.aim());
      await waitSimulation(page, 0.25);
    }
    const aimed = await cam();
    const turnedAimed = Math.abs(aimed.yaw - idle.yaw);
    record('tablet: it turns the camera onto the lock for a hand that is aiming', turnedAimed > 0.3, { aimed, turnedAimed });
    await page.screenshot({ path: resolve(out, 'foot-tablet-aiming.png') });
    return { coarse, before, idle, aimed, turnedIdle, turnedAimed };
  } finally {
    await context.close();
  }
}

async function seedContext(context) {
  await context.addInitScript(() => {
    for (const [key, value] of Object.entries({ 'tp-intro': '1', 'tp-start': '"home"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-tour': '"skipped"', 'tp-galaxy-panel': '"tucked"' })) window.localStorage.setItem(key, value);
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
  });
}

function sceneSnapshot() {
  const s = window.__surfaceScene;
  const gl = s.renderer.getContext?.();
  const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
  return { renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : { backend: s.renderer.backend?.constructor.name, adapter: s.renderer.backend?.device?.adapterInfo?.description }, info: JSON.parse(JSON.stringify(s.renderer.info)), you: s.you(), actors: s.life.debug(), actual: s.life.actors.map((a) => ({ kind: a.spec.kind, id: a.spec.id, still: a.spec.still, at: [a.b.x, a.b.z], needs: a.spec.needs, talks: Boolean(a.spec.says), fig: Boolean(a.fig), visible: a.holder.visible })) };
}

async function tabletCheck(browser, url) {
  const context = await browser.newContext({ viewport: { width: 744, height: 1133 }, hasTouch: true });
  await seedContext(context);
  const page = await context.newPage();
  attachDiagnostics(page, 'tablet');
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const loaded = await routeReady(page);
    record('744 × 1133 touch tablet enters the real surface', loaded.ready, loaded);
    await page.screenshot({ path: resolve(out, 'tablet-route.png') });
    if (!loaded.ready) return { loaded };
    const stick = page.locator('.surface-stick');
    const box = await stick.boundingBox();
    record('tablet has a usable movement stick', box && box.width >= 44 && box.height >= 44, box);
    if (!box) return { loaded };
    // Real touch input through Chrome DevTools Protocol, not a call to the
    // game's input method. put() only selects an open, reproducible test spot.
    await page.evaluate(() => window.__surfaceScene.put(-24, 20));
    await waitSimulation(page, 0.5);
    const before = await page.evaluate(() => window.__surface().you);
    const cdp = await context.newCDPSession(page);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - box.height * 0.38 }] });
    await waitSimulation(page, 1.5);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const after = await page.evaluate(() => window.__surface().you);
    const moved = Math.hypot(after.x - before.x, after.z - before.z);
    record('tablet touch drag physically moves the player', moved > 0.2, { before, after, moved });
    await page.screenshot({ path: resolve(out, 'tablet-after-touch.png') });
    return { loaded, before, after, moved, scene: await page.evaluate(sceneSnapshot) };
  } finally {
    await context.close();
  }
}

let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  console.log(`NPC check: ${base} (${software ? 'SwiftShader' : 'ANGLE D3D11'})`);
  browser = await chromium.launch({ executablePath: browserPath('edge', process.env) ?? browserPath(null, process.env) ?? undefined, headless: true, args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await seedContext(context);
  const page = await context.newPage();
  attachDiagnostics(page, 'desktop');
  const url = `${base}?quality=low${webgl ? '&gpu=webgl' : ''}#/galaxy/${route}/surface`;
  // planet flight: begin
  // (the flight's half: /fly/<planet>, read through window.__FLIGHT_LIFE__)
  if (flightOnly) {
    try {
      result.flight = await flightCheck(page, base);
    } catch (e) {
      result.routeFailure = String(e.stack);
      record('flight scenario completed', false, e.message);
    }
  }
  // planet flight: end
  if (flightOnly) {
    // (the flight's half ran above)
  } else if (footOnly) {
    try {
      result.foot = await footCheck(browser, url);
    } catch (e) {
      result.routeFailure = String(e.stack);
      record('foot scenario completed', false, e.message);
    }
  } else if (castOnly) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      result.loaded = await routeReady(page);
      record('real route advances its simulation clock', result.loaded.ready, result.loaded);
      if (result.loaded.ready) result.cast = await castCheck(page);
      if (result.loaded.ready && !process.argv.includes('--no-war')) result.war = await warCheck(page);
    } catch (e) {
      result.routeFailure = String(e.stack);
      record('cast scenario completed', false, e.message);
    }
  } else if (!fixtureOnly) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      result.loaded = await routeReady(page);
      console.log('route loaded:', JSON.stringify(result.loaded));
      await page.screenshot({ path: resolve(out, captureOnly ? 'capture-only-route.png' : 'desktop-route.png') });
      record('real route advances its simulation clock', result.loaded.ready, result.loaded);
      if (result.loaded.ready) {
        result.scene = await page.evaluate(sceneSnapshot);
        console.log('actors:', result.scene.actual.length, 'renderer:', JSON.stringify(result.scene.renderer));
        if (!captureOnly) result.realActors = await realActors(page);
      }
    } catch (e) {
      result.routeFailure = String(e.stack);
      record('real route scenario completed', false, e.message);
    }
  }
  if (!captureOnly && !castOnly && !flightOnly && !footOnly) {
    await page.close();
    const fixturePage = await context.newPage();
    attachDiagnostics(fixturePage, 'fixture');
    result.fixture = await fixture(fixturePage, base);
    await context.close();
    if (!fixtureOnly) result.tablet = await tabletCheck(browser, url);
  }
  record('no unexpected browser, HTTP or request errors', result.errors.length === 0 && result.failedResponses.length === 0 && result.failedRequests.length === 0, { errors: result.errors, failedResponses: result.failedResponses, failedRequests: result.failedRequests });
  process.exitCode = result.checks.some((c) => !c.pass) ? 1 : 0;
} catch (e) {
  result.fatal = e.stack;
  process.exitCode = 1;
  console.error(e.message);
} finally {
  result.completed = new Date().toISOString();
  await writeFile(resolve(out, captureOnly ? 'capture-only.json' : footOnly ? 'foot-report.json' : flightOnly ? 'flight-report.json' : castOnly ? 'cast-report.json' : fixtureOnly ? 'fixture-report.json' : 'report.json'), JSON.stringify(result, null, 2));
  const summary = {
    started: result.started, completed: result.completed, route, assets: result.assets, software, webgl, fixtureOnly, sources: result.sources,
    checks: result.checks.map(({ name, pass, evidence }) => ({ name, pass, ...(typeof evidence?.moved === 'number' ? { metres: evidence.moved } : {}) })),
    renderer: result.scene?.renderer, calm: result.scene?.info?.render, afterThreat: result.realActors?.render?.render,
    fixtureCalm: result.fixture?.work?.at(-1)?.render, fixtureThreat: result.fixture?.threat?.at(-1)?.render,
    fixtureRigged: result.fixture?.work?.at(-1)?.people?.map(({ id, rigged }) => ({ id, rigged })),
    errors: result.errors, failedResponses: result.failedResponses, failedRequests: result.failedRequests, fatal: result.fatal, routeFailure: result.routeFailure,
    screenshots: (await readdir(out)).filter((name) => name.endsWith('.png')),
  };
  await writeFile(resolve(out, footOnly ? 'foot-summary.json' : flightOnly ? 'flight-summary.json' : castOnly ? 'cast-summary.json' : fixtureOnly ? 'fixture-summary.json' : 'summary.json'), JSON.stringify(summary, null, 2));
  await browser?.close();
  await server.close();
}
