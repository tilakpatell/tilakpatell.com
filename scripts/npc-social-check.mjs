/* global window, document */
// Social gameplay on real surface actors and real loaded rigs. Run:
//   node scripts/npc-social-check.mjs [--fixture-only] [--software]
// Artifacts are in lab/npc-social. The script owns an isolated browser profile
// and a Vite server. Simulated Gamepad API input checks the site's adapter;
// it does not establish physical controller or Bluetooth compatibility.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { browserPath } from './anim-check.mjs';
import { freePort } from './lib/noise.mjs';

const fixtureOnly = process.argv.includes('--fixture-only');
const routeOnly = process.argv.includes('--route-only');
const modes = process.argv.find((a) => a.startsWith('--mode='))?.slice(7).split(',') ?? ['keyboard', 'touch', 'pad'];
if (fixtureOnly && routeOnly) throw new Error('Choose fixture-only or route-only');
if (modes.some((mode) => !['keyboard', 'touch', 'pad'].includes(mode))) throw new Error('Unknown input mode');
const software = process.argv.includes('--software');
const out = resolve('lab/npc-social');
await mkdir(out, { recursive: true });
process.env.VITE_ASSET_BASE ??= 'https://assets.tilakpatell.com';
const report = { started: new Date().toISOString(), fixtureOnly, routeOnly, modes, software, checks: [], errors: [], requests: [], responses: [], shots: [], sources: {} };
async function sourceHash(path) {
  try { return createHash('sha256').update(await readFile(path)).digest('hex'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
for (const path of [
  'scripts/npc-social-check.mjs',
  'src/components/galaxy/surface/actors.js', 'src/components/galaxy/surface/actorSocial.js', 'src/components/galaxy/surface/actorRoutine.js',
  'src/components/galaxy/surface/scene.js', 'src/components/galaxy/surface/SurfaceView.jsx', 'src/pages/GalaxySurface.jsx',
  'src/components/galaxy/surface/sites/desert.js',
  'src/components/galaxy/surface/SocialChoices.jsx', 'src/components/galaxy/surface/socialChoices.css', 'src/components/galaxy/surface/socialInput.js', 'src/components/galaxy/surface/socialSession.js',
  'src/components/galaxy/surface/surfacePad.js', 'src/components/games/pad.js', 'src/components/games/PadNavigation.jsx',
  'src/lib/ai/disposition.js', 'src/lib/ai/dispositionStore.js',
]) {
  report.sources[path] = await sourceHash(path);
}
const server = await createServer({
  cacheDir: resolve(out, 'vite-cache'), logLevel: 'error',
  server: { host: '127.0.0.1', port: await freePort(), strictPort: true, watch: null },
  plugins: [{ name: 'social-check-fixture', configureServer(server) {
    server.middlewares.use('/__npc_social_check__', (_req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>NPC social gameplay check</title></head><body style="margin:0;background:#1d2430;color:white;font:14px system-ui"><div style="position:absolute;left:16px;top:10px">Controlled social fixture · product actors and rig loader · fixed simulation steps</div></body></html>');
    });
  } }],
});

function check(name, pass, evidence) {
  report.checks.push({ name, pass: Boolean(pass), evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
}

function diagnostics(page, phase) {
  const pending = new Set();
  const listeners = {
    pageerror: (e) => report.errors.push({ phase, type: 'page', text: e.message }),
    console: (e) => { if (e.type() === 'error') report.errors.push({ phase, type: 'console', text: e.text().slice(0, 500) }); },
    request: (r) => pending.add(r),
    requestfinished: (r) => pending.delete(r),
    requestfailed: (r) => { pending.delete(r); report.requests.push({ phase, url: r.url(), error: r.failure()?.errorText }); },
    response: (r) => { if (r.status() >= 400) report.responses.push({ phase, status: r.status(), url: r.url() }); },
  };
  for (const [event, listener] of Object.entries(listeners)) page.on(event, listener);
  return () => {
    // Deliberate profile shutdown may cancel unrelated streaming work. Keep
    // those pending URLs separately; all failures during the check remain.
    report.teardown ??= [];
    report.teardown.push({ phase, pending: [...pending].map((r) => r.url()) });
    for (const [event, listener] of Object.entries(listeners)) page.off(event, listener);
  };
}

async function shot(page, name) {
  await page.screenshot({ path: resolve(out, name) });
  report.shots.push(name);
}

async function seedRoute(context, pad = false) {
  await context.addInitScript(({ pad }) => {
    for (const [key, value] of Object.entries({ 'tp-intro': '1', 'tp-start': '"home"', 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-tour': '"skipped"', 'tp-galaxy-panel': '"tucked"' })) window.localStorage.setItem(key, value);
    window.sessionStorage.setItem('tp-galaxy-intro', '1');
    if (!pad) return;
    // This is a browser Gamepad API adapter check, not physical hardware.
    const controller = { id: 'DualSense Wireless Controller (simulated adapter check)', index: 0, connected: true, mapping: 'standard', timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })) };
    let connected = false;
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => connected ? [controller] : [] });
    window.__socialPad = {
      connect() { connected = true; window.dispatchEvent(new Event('gamepadconnected')); },
      set(index, pressed) { Object.assign(controller.buttons[index], { pressed, touched: pressed, value: Number(pressed) }); controller.timestamp++; },
      neutral() { controller.axes.fill(0); for (const b of controller.buttons) Object.assign(b, { pressed: false, touched: false, value: 0 }); controller.timestamp++; },
    };
  }, { pad });
}

async function waitSimulation(page, seconds, timeout = 90000) {
  const start = await page.evaluate(() => window.__surface?.()?.t ?? 0);
  await page.waitForFunction(({ start, seconds }) => (window.__surface?.()?.t ?? 0) - start >= seconds, { start, seconds }, { timeout });
}

async function routeReady(page) {
  const start = Date.now();
  let logged = 0;
  while (Date.now() - start < 180000) {
    for (const name of ['Skip the basics', 'Go in anyway']) {
      const button = page.getByRole('button', { name });
      if (await button.count()) await button.first().click({ timeout: 1000 }).catch(() => {});
    }
    if ((await page.locator('body').innerText()).includes('ANY KEY TO SKIP')) await page.keyboard.press('Space');
    const status = await page.evaluate(() => ({ ready: Boolean(window.__surfaceScene?.life) && (window.__surface?.()?.t ?? 0) > 1, actors: window.__surfaceScene?.life?.actors?.length ?? 0, phase: window.__surface?.()?.phase }));
    if (status.ready && status.actors) return status;
    if (Date.now() - logged > 30000) { console.log(`route: ${Math.round((Date.now() - start) / 1000)}s; ${status.actors} actors`); logged = Date.now(); }
    await page.waitForTimeout(1000);
  }
  throw new Error('The real Tatooine route did not become ready');
}

function observeRoute() {
  const life = window.__surfaceScene.life;
  const trace = [];
  for (const method of ['social', 'greet', 'engage', 'say']) {
    const original = life[method];
    if (typeof original !== 'function') continue;
    life[method] = function (...args) {
      const actor = args[0];
      const before = actor?.disposition?.view();
      const result = original.apply(this, args);
      trace.push({ method, actor: actor?.spec?.id, key: actor?.key, intent: method === 'social' ? args[1] : method, at: window.__surface().t, before, after: actor?.disposition?.view(), result });
      return result;
    };
  }
  const helped = life.helped;
  life.helped = function (actorId, questId) {
    const actor = life.find(actorId);
    const before = actor?.disposition?.save();
    const result = helped.call(this, actorId, questId);
    trace.push({ method: 'helped', actor: actorId, key: actor?.key, questId, at: window.__surface().t, before, after: actor?.disposition?.save(), result });
    return result;
  };
  window.__socialRoute = {
    trace: () => [...trace],
    ledgers: () => life.actors.map((a) => ({ key: a.key, id: a.spec.id, at: a.holder.position.toArray(), visible: a.holder.visible, saved: a.disposition.save() })),
    state(id = 'owen') {
      const a = life.find(id);
      const d = window.__surface();
      return { sim: d.t, quest: d.quest, you: d.you, who: d.who, weapon: d.weapon, heat: d.heat, bombs: d.bombs, force: d.force, prompt: d.prompt,
        actor: a ? { id: a.spec.id, key: a.key, name: a.spec.name, at: a.holder.position.toArray(), use: a.b.use?.want?.id ?? null, attention: { ...a.attention }, disposition: a.disposition.view(), loaded: Boolean(a.fig), visible: a.holder.visible } : null };
    },
  };
}

async function nearRouteActor(page, id = 'owen') {
  // Teleport is the existing DEV positioning seam; conversations still enter
  // through real rendered buttons, keyboard events, or the pad adapter below.
  await page.evaluate((id) => {
    const a = window.__surfaceScene.life.find(id);
    if (!a) throw new Error(`Missing actual route actor ${id}`);
    window.__surfaceScene.put(a.b.x + 2, a.b.z);
  }, id);
  await page.waitForFunction((id) => Boolean(window.__surfaceScene.life.find(id)?.fig), id, { timeout: 90000 });
  for (const angle of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
    await page.evaluate(({ id, angle }) => {
      const a = window.__surfaceScene.life.find(id);
      window.__surfaceDo('teleport', a.b.x + Math.sin(angle) * 1.8, a.b.z + Math.cos(angle) * 1.8, angle + Math.PI, a.holder.position.y, 0.2);
    }, { id, angle });
    await waitSimulation(page, 0.25);
    const eligible = await page.evaluate((id) => {
      const d = window.__surface();
      return window.__surfaceScene.life.socialOptions(window.__surfaceScene.life.find(id), { you: d.you, zone: d.zone ?? null }).length > 0;
    }, id);
    if (eligible) return page.evaluate((id) => window.__socialRoute.state(id), id);
  }
  throw new Error(`No unobstructed valid approach to actual ${id}`);
}

const dialogSelector = '[role="dialog"][data-pad-menu="npc-social"]';

async function openSocial(page, mode) {
  const button = page.locator('[data-npc-social-open]').getByRole('button');
  await button.waitFor({ state: 'visible', timeout: 15000 });
  if (mode === 'touch') await button.tap();
  else if (mode === 'pad') {
    await padPress(page, 3); // Y/Triangle: adopted contextual social gesture.
  } else await page.keyboard.press('n');
  await page.locator(dialogSelector).waitFor({ state: 'visible' });
}

async function padPress(page, index, held = 180) {
  await page.evaluate((index) => window.__socialPad.set(index, true), index);
  await page.waitForTimeout(held);
  await page.evaluate((index) => window.__socialPad.set(index, false), index);
  await page.waitForTimeout(220);
}

async function authoredQuest(page) {
  console.log('route: keyboard authored power-converter quest');
  await waitSimulation(page, 1.6);
  const before = await nearRouteActor(page);
  const ledgersBefore = await page.evaluate(() => window.__socialRoute.ledgers());
  const owenBefore = ledgersBefore.find((a) => a.id === 'owen');
  const otherBefore = ledgersBefore.filter((a) => a.key !== owenBefore.key && a.visible).sort((a, b) =>
    Math.hypot(a.at[0] - owenBefore.at[0], a.at[2] - owenBefore.at[2]) - Math.hypot(b.at[0] - owenBefore.at[0], b.at[2] - owenBefore.at[2]))[0];
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.__surface().quest?.id === 'converters', null, { timeout: 10000 });
  const started = await page.evaluate(() => window.__socialRoute.state());
  check('keyboard: the primary E action starts Owen’s authored quest', before.quest === null && started.quest?.id === 'converters' && started.quest.step === 0, { before: before.quest, started: started.quest });

  const collected = [];
  for (const [index, at] of [[-30, 322], [-8, 342], [-12, 318]].entries()) {
    // Positioning is the only DEV seam in this quest path. Normal scene ticks
    // collect the physical items and advance the authored quest state.
    await page.evaluate(([x, z]) => window.__surfaceDo('teleport', x, z), at);
    await page.waitForFunction((count) => {
      const q = window.__surface().quest;
      return q?.id === 'converters' && (q.step === 1 || q.count >= count);
    }, index + 1, { timeout: 15000 });
    collected.push({ at, state: await page.evaluate(() => window.__socialRoute.state()) });
  }
  check('keyboard: ordinary pickup ticks collect all three power converters', collected[0].state.quest?.count === 1 && collected[1].state.quest?.count === 2 && collected[2].state.quest?.step === 1, collected);

  await page.evaluate(() => window.__surfaceDo('teleport', -154, 144));
  await page.waitForFunction(() => /Fit the power converters/.test(window.__surface().prompt ?? ''), null, { timeout: 10000 });
  const fitting = await page.evaluate(() => window.__socialRoute.state());
  await shot(page, 'keyboard-quest-fit.png');
  await page.keyboard.press('e');
  await page.waitForFunction(() => !window.__surface().quest && window.__surfaceScene.life.find('owen').disposition.save().helped.includes('converters'), null, { timeout: 10000 });
  const completed = await page.evaluate(() => ({ state: window.__socialRoute.state(), ledgers: window.__socialRoute.ledgers(), trace: window.__socialRoute.trace() }));
  const owenAfter = completed.ledgers.find((a) => a.id === 'owen');
  const otherAfter = completed.ledgers.find((a) => a.key === otherBefore?.key);
  const credited = completed.trace.filter((t) => t.method === 'helped' && t.questId === 'converters' && t.result);
  check('keyboard: fitting the converters credits the actual giver through quest completion', !owenBefore.saved.helped.includes('converters') && completed.state.quest === null && credited.length === 1 && credited[0].actor === 'owen' && owenAfter.saved.helped.filter((id) => id === 'converters').length === 1 && owenAfter.saved.familiarity > owenBefore.saved.familiarity, { fitting, credited, before: owenBefore, after: owenAfter });
  const otherLedgersUntouched = completed.ledgers.filter((a) => a.key !== owenBefore.key).every((a) => JSON.stringify(a.saved.helped) === JSON.stringify(ledgersBefore.find((b) => b.key === a.key)?.saved.helped));
  check('keyboard: completed help does not credit a nearby or unrelated NPC', otherLedgersUntouched && Boolean(otherBefore && otherAfter) && JSON.stringify(otherBefore.saved.helped) === JSON.stringify(otherAfter.saved.helped), { before: otherBefore, after: otherAfter, checkedOtherActors: completed.ledgers.length - 1 });
  // Repeating the physical action at the completed objective cannot spend
  // the same quest again or generate another help event.
  await page.keyboard.press('e');
  await page.keyboard.press('e');
  await waitSimulation(page, 0.4);
  const repeated = await page.evaluate(() => ({ state: window.__socialRoute.state(), ledgers: window.__socialRoute.ledgers(), trace: window.__socialRoute.trace() }));
  const owenRepeated = repeated.ledgers.find((a) => a.id === 'owen');
  check('keyboard: repeating the completed objective cannot earn help twice', repeated.trace.filter((t) => t.method === 'helped' && t.questId === 'converters').length === 1 && JSON.stringify(owenRepeated.saved.helped) === JSON.stringify(owenAfter.saved.helped), { after: owenAfter, repeated: owenRepeated });
  await shot(page, 'keyboard-quest-complete.png');
  return { before, started, collected, fitting, completed, repeated };
}

async function realRoute(browser, base, mode) {
  console.log(`route: ${mode} social input`);
  const touch = mode === 'touch';
  const context = await browser.newContext({ viewport: touch ? { width: 744, height: 1133 } : { width: 1280, height: 800 }, hasTouch: touch });
  await seedRoute(context, mode === 'pad');
  const page = await context.newPage();
  const stopDiagnostics = diagnostics(page, mode);
  try {
    await page.goto(`${base}?quality=low&gpu=webgl#/galaxy/tatooine/surface`, { waitUntil: 'domcontentloaded' });
    const ready = await routeReady(page);
    console.log(`route: ${mode} loaded, ${ready.actors} actors`);
    await page.evaluate(observeRoute);
    if (mode === 'pad') {
      await page.evaluate(() => window.__socialPad.connect());
      await page.waitForTimeout(700);
    }
    const before = await nearRouteActor(page);
    console.log(`route: ${mode} beside ${before.actor.name ?? before.actor.id}`);
    await openSocial(page, mode);
    const menu = page.locator(dialogSelector);
    const menuText = await menu.innerText();
    await shot(page, `${mode}-choices.png`);
    if (mode === 'pad') {
      await padPress(page, 13); // D-pad down to the real work button.
      const down = await page.evaluate(() => document.activeElement?.textContent);
      await padPress(page, 12);
      const up = await page.evaluate(() => document.activeElement?.textContent);
      check('simulated pad: D-pad reaches work and returns to greet', /Ask about/.test(down ?? '') && /Greet/.test(up ?? ''), { down, up });
      await padPress(page, 0, 800);
    }
    else if (touch) await menu.getByRole('button', { name: 'Greet', exact: true }).tap();
    else await page.keyboard.press('Enter');
    await menu.waitFor({ state: 'hidden' });
    await waitSimulation(page, 0.25);
    const after = await page.evaluate(() => window.__socialRoute.state());
    const trace = await page.evaluate(() => window.__socialRoute.trace());
    const greetings = trace.filter((t) => ['social', 'greet'].includes(t.method) && t.intent === 'greet' && t.result?.text);
    check(`${mode}: deliberate greeting reaches the captured real NPC once`, greetings.length === 1 && greetings[0].key === before.actor.key, { before, after, menuText, trace });
    check(`${mode}: greeting leaves the primary quest unchanged`, JSON.stringify(before.quest) === JSON.stringify(after.quest), { before: before.quest, after: after.quest });
    if (mode === 'pad') check('simulated pad: held confirm does not become a world jump or character swap', Math.abs(before.you.y - after.you.y) < 0.25 && before.who === after.who, { before: { y: before.you.y, who: before.who }, after: { y: after.you.y, who: after.who } });
    await waitSimulation(page, 1.6);
    await nearRouteActor(page);
    await openSocial(page, mode);
    const workButton = menu.getByRole('button', { name: /^Ask about/ });
    if (mode === 'pad') {
      // Greet is on persisted cooldown; work is the first actual option.
      const focused = await page.evaluate(() => document.activeElement?.textContent);
      check('simulated pad: menu autofocus reaches the available work choice', /Ask about/.test(focused ?? ''), { focused });
      await padPress(page, 0);
    } else if (touch) await workButton.tap();
    else { await workButton.focus(); await page.keyboard.press('Enter'); }
    await menu.waitFor({ state: 'hidden' });
    const workTrace = await page.evaluate(() => window.__socialRoute.trace());
    check(`${mode}: asking about their day uses the real social intent`, workTrace.some((t) => t.intent === 'work' && t.actor === 'owen' && t.result?.text), { trace: workTrace });
    await shot(page, `${mode}-response.png`);
    await waitSimulation(page, 1.6);
    await nearRouteActor(page);
    await openSocial(page, mode);
    const beforeStale = await page.evaluate(() => window.__socialRoute.trace().length);
    await page.evaluate(() => {
      const d = window.__surface();
      window.__surfaceDo('teleport', d.you.x + 12, d.you.z + 12, d.you.yaw);
    });
    await menu.waitFor({ state: 'hidden', timeout: 5000 });
    const stale = await page.evaluate((count) => ({ state: window.__socialRoute.state(), calls: window.__socialRoute.trace().slice(count) }), beforeStale);
    check(`${mode}: leaving the captured person closes stale choices without speaking`, !stale.calls.some((c) => ['social', 'greet', 'say'].includes(c.method) && c.result?.text), stale);

    if (mode === 'keyboard') {
      await nearRouteActor(page);
      await page.keyboard.down('w');
      await openSocial(page, mode);
      const heldBefore = await page.evaluate(() => window.__socialRoute.state());
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      await page.keyboard.down('w'); // Repeat while still held must stay latched.
      await waitSimulation(page, 0.5);
      const heldAfter = await page.evaluate(() => window.__socialRoute.state());
      await page.keyboard.up('w');
      check('keyboard: a held movement key cannot leak through a conversation', Math.hypot(heldBefore.you.x - heldAfter.you.x, heldBefore.you.z - heldAfter.you.z) < 0.25, { before: heldBefore.you, after: heldAfter.you });
    }
    if (mode === 'pad') {
      await nearRouteActor(page);
      await openSocial(page, mode);
      const heldBefore = await page.evaluate(() => window.__socialRoute.state());
      await page.evaluate(() => window.__socialPad.set(7, true)); // RT held in modal.
      await page.waitForTimeout(180);
      await padPress(page, 1); // B closes; RT must remain latched afterward.
      await menu.waitFor({ state: 'hidden' });
      await waitSimulation(page, 0.6);
      const heldAfter = await page.evaluate(() => window.__socialRoute.state());
      await page.evaluate(() => window.__socialPad.neutral());
      check('simulated pad: a trigger held in the menu cannot fire on return', heldAfter.heat <= heldBefore.heat && heldAfter.bombs === heldBefore.bombs && heldAfter.actor.disposition.grievance === heldBefore.actor.disposition.grievance, { before: heldBefore, after: heldAfter });
    }

    // Controlled real-scene stimulus prepares an earned apology. Only its
    // final choice is driven by the user's input path; no state is patched.
    const stimulus = await page.evaluate(() => {
      const a = window.__surfaceScene.life.find('owen');
      const at = { x: a.b.x + Math.sin(a.b.yaw) * 1.4, y: a.holder.position.y + 1.4, z: a.b.z + Math.cos(a.b.yaw) * 1.4 };
      window.__surfaceScene.life.hear({ at, by: 'player', kind: 'blast', loudness: 2, zone: a.spec.zone ?? null });
      return { at, before: window.__socialRoute.state() };
    });
    await waitSimulation(page, 0.2);
    const alarmed = await page.evaluate(() => window.__socialRoute.state());
    check(`${mode}: the apology fixture starts with a witnessed real-scene grievance`, alarmed.actor.disposition.grievance > stimulus.before.actor.disposition.grievance, { stimulus, alarmed });
    await page.evaluate(() => {
      const a = window.__surfaceScene.life.find('owen');
      window.__surfaceDo('teleport', a.b.x + 20, a.b.z + 20);
      window.__surfaceDo('advance', 45);
    });
    await waitSimulation(page, 0.3);
    const beforeApology = await nearRouteActor(page);
    await openSocial(page, mode);
    const apologise = menu.getByRole('button', { name: 'Apologise', exact: true });
    await apologise.waitFor({ state: 'visible' });
    await shot(page, `${mode}-apology.png`);
    if (mode === 'pad') {
      for (let i = 0; i < 3 && !await apologise.evaluate((el) => el === document.activeElement); i++) await padPress(page, 13);
      check('simulated pad: D-pad reaches the earned apology', await apologise.evaluate((el) => el === document.activeElement));
      await padPress(page, 0);
    } else if (touch) await apologise.tap();
    else { await apologise.focus(); await page.keyboard.press('Enter'); }
    await menu.waitFor({ state: 'hidden' });
    const afterApology = await page.evaluate(() => window.__socialRoute.state());
    const finalTrace = await page.evaluate(() => window.__socialRoute.trace());
    check(`${mode}: earned apology through the menu repairs only part of the grievance`, finalTrace.some((t) => t.intent === 'apologise' && t.key === beforeApology.actor.key && t.result?.text) && afterApology.actor.disposition.grievance > 0 && afterApology.actor.disposition.grievance < beforeApology.actor.disposition.grievance, { before: beforeApology, after: afterApology });
    const quest = mode === 'keyboard' ? await authoredQuest(page) : null;
    return { before, after, trace: finalTrace, stimulus, alarmed, beforeApology, afterApology, quest };
  } catch (error) {
    report.routeFailure = { mode, text: await page.locator('body').innerText().catch(() => ''), state: await page.evaluate(() => window.__socialRoute?.state() ?? window.__surface?.()).catch(() => null) };
    await shot(page, `${mode}-failure.png`).catch(() => {});
    throw error;
  } finally { stopDiagnostics(); await context.close(); }
}

async function fixture(page, base) {
  console.log('fixture: loading product modules and rigs');
  await page.goto(`${base}__npc_social_check__`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const [THREE, { createActors }, { createSolids }] = await Promise.all([
      import('/node_modules/three/build/three.module.js'),
      import('/src/components/galaxy/surface/actors.js'),
      import('/src/components/galaxy/surface/walker.js'),
    ]);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#91b6c8');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x64513b, 2.8));
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(6, 16, 5);
    scene.add(sun);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.append(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 150);
    camera.position.set(14, 11, 18);
    camera.lookAt(0, 0.8, 2);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshStandardMaterial({ color: '#c5aa7a' }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3, 7), new THREE.MeshStandardMaterial({ color: '#655a4f' }));
    wall.position.set(4, 1.5, 2);
    scene.add(wall);
    const station = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.6), new THREE.MeshStandardMaterial({ color: '#54859a' }));
    station.position.set(0, 0.6, 3.5);
    scene.add(station);
    const solids = createSolids();
    solids.box(4, 2, 0.3, 3.5, 0, { top: 3 });
    const world = { heightAt: () => 0, normalAt: () => [0, 1, 0], solids, reach: 80 };
    const specs = [
      { kind: 'jawa', id: 'walker', at: [-4, 0], path: [[-4, 0], [-4, 7]], speed: 1, pause: 0.4, says: ['I am on my way.'] },
      { kind: 'jawa', id: 'worker', at: [0, 0], needs: ['work'], speed: 1.1, says: ['The station needs attention.'] },
      { kind: 'jawa', id: 'listener', at: [5, 2], still: true, says: ['Behind the wall.'] },
      { kind: 'jawa', id: 'giver', at: [-2, -3], still: true, quest: 'fixture-work', says: ['Thank you for coming back.'] },
    ];
    const wants = [{ id: 'workbench', kind: 'work', at: [0, 2], slots: 1, clip: 'kneel.fix', pause: 120 }];
    let life;
    let time = 0;
    let you = { x: -3, y: 0, z: 1, yaw: -Math.PI / 2, speed: 0, zone: null };
    const make = () => createActors({ parent: scene, world, life: specs, wants, place: 'npc-social-check-fixture', seed: 178 });
    life = make();
    const trace = [];
    const observed = new WeakSet();
    const observe = () => {
      for (const a of life.actors) if (a.fig && !observed.has(a.fig)) {
        observed.add(a.fig);
        for (const method of ['react', 'look', 'play']) if (typeof a.fig[method] === 'function') {
          const original = a.fig[method];
          a.fig[method] = function (...args) {
            if (trace.length < 500) trace.push({ id: a.spec.id, method, value: typeof args[0] === 'object' ? Boolean(args[0]) : args[0], at: time });
            return original.apply(this, args);
          };
        }
      }
    };
    const snapshot = () => ({ time, render: { ...renderer.info.render }, you: { ...you }, people: life.actors.map((a) => ({
      id: a.spec.id, at: [a.b.x, a.holder.position.y, a.b.z], use: a.b.use?.want?.id ?? null,
      to: a.b.to ? [...a.b.to] : null, wait: a.b.wait, flee: Boolean(a.b.flee),
      disposition: a.disposition.view(), saved: a.disposition.save(), rigged: Boolean(a.fig?.anim), visible: a.holder.visible,
    })) });
    const context = () => ({ you: { ...you }, zone: you.zone });
    window.__socialFixture = {
      ready: () => life.actors.every((a) => Boolean(a.fig)), snapshot, trace: () => [...trace],
      near(id, offset = 1.4) {
        const a = life.find(id);
        you = { x: a.b.x + offset, y: a.holder.position.y, z: a.b.z, yaw: -Math.PI / 2, speed: 0, zone: a.spec.zone ?? null };
        return { ...you };
      },
      away() { you = { x: -20, y: 0, z: 12, yaw: 0, speed: 0, zone: null }; },
      options(id) { return life.socialOptions(life.find(id), context()); },
      social(id, intent) { return life.social(life.find(id), intent, context()); },
      engage(id) { return life.engage(life.find(id), context()); },
      helped(id, quest) { return life.helped(id, quest); },
      threat(id, known = true) {
        const a = life.find(id);
        const at = { x: a.b.x + Math.sin(a.b.yaw) * 1.4, y: a.holder.position.y + 1.4, z: a.b.z + Math.cos(a.b.yaw) * 1.4 };
        life.hear({ at, kind: 'blast', loudness: 2, by: known ? 'player' : null, zone: a.spec.zone ?? null });
      },
      occluded() {
        you = { x: 3, y: 0, z: 2, yaw: Math.PI / 2, speed: 0, zone: null };
        return { options: life.socialOptions(life.find('listener'), context()), line: life.social(life.find('listener'), 'greet', context()) };
      },
      async advance(seconds) {
        const samples = [];
        const steps = Math.ceil(seconds * 30);
        for (let i = 0; i < steps; i += 4) {
          await new Promise((r) => window.requestAnimationFrame(r));
          observe();
          for (let n = 0; n < Math.min(4, steps - i); n++) { life.update(1 / 30, you, { x: 0, y: 0, z: 2 }); time += 1 / 30; }
          renderer.render(scene, camera);
          samples.push(snapshot());
        }
        return samples;
      },
      recreate() { life.dispose(); life = make(); return window.localStorage.getItem('tp-npc-memory-v1'); },
    };
  });
  await page.waitForFunction(() => window.__socialFixture?.ready(), null, { timeout: 90000 });
  console.log('fixture: product figures ready');
  const run = (seconds) => page.evaluate((seconds) => window.__socialFixture.advance(seconds), seconds);
  const person = (s, id) => s.people.find((p) => p.id === id);
  // Let the seeded initial idle finish through normal simulation. Starting
  // from a walking phase makes the passive-proximity assertion meaningful.
  await page.evaluate(() => window.__socialFixture.away());
  await run(4.5);
  await page.evaluate(() => window.__socialFixture.near('walker'));
  const first = await page.evaluate(() => window.__socialFixture.snapshot());
  const passing = await run(1.25);
  const distance = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
  check('passive proximity leaves the real walker moving', Boolean(person(first, 'walker').to) && distance(person(first, 'walker'), person(passing.at(-1), 'walker')) > 0.5, { before: person(first, 'walker'), after: person(passing.at(-1), 'walker') });
  const engaged = await page.evaluate(() => { window.__socialFixture.near('walker'); return window.__socialFixture.engage('walker'); });
  const attention = await run(1);
  check('deliberate interaction briefly holds walking attention', engaged && distance(person(attention[0], 'walker'), person(attention.at(-1), 'walker')) < 0.2, { engaged, first: person(attention[0], 'walker'), last: person(attention.at(-1), 'walker') });
  const returned = await run(12);
  check('bounded attention lets the ordinary route continue', returned.some((s) => distance(person(attention.at(-1), 'walker'), person(s, 'walker')) > 0.5), { last: person(returned.at(-1), 'walker') });
  await shot(page, 'fixture-ordinary.png');
  await page.evaluate(() => window.__socialFixture.near('worker'));
  const workBefore = await page.evaluate(() => window.__socialFixture.snapshot());
  const workReply = await page.evaluate(() => window.__socialFixture.social('worker', 'work'));
  const workAfter = (await run(0.3)).at(-1);
  check('asking about current work preserves the actual activity', person(workBefore, 'worker').use === 'workbench' && person(workAfter, 'worker').use === 'workbench' && Boolean(workReply?.text), { reply: workReply, before: person(workBefore, 'worker'), after: person(workAfter, 'worker') });
  const hidden = await page.evaluate(() => window.__socialFixture.occluded());
  check('a person behind the wall offers no social action', hidden.options.length === 0 && hidden.line === null, hidden);
  await page.evaluate(() => window.__socialFixture.near('giver'));
  const beforeHelp = await page.evaluate(() => window.__socialFixture.snapshot());
  const help = await page.evaluate(() => window.__socialFixture.helped('giver', 'fixture-work'));
  const helped = await page.evaluate(() => window.__socialFixture.snapshot());
  const again = await page.evaluate(() => window.__socialFixture.helped('giver', 'fixture-work'));
  const duplicate = await page.evaluate(() => window.__socialFixture.snapshot());
  check('actual named help earns one persistent credit', person(helped, 'giver').disposition.familiarity > person(beforeHelp, 'giver').disposition.familiarity && JSON.stringify(person(helped, 'giver').saved) === JSON.stringify(person(duplicate, 'giver').saved), { help, again, before: person(beforeHelp, 'giver'), after: person(helped, 'giver') });
  await page.evaluate(() => window.__socialFixture.threat('giver'));
  await run(0.1);
  const danger = await page.evaluate(() => ({ options: window.__socialFixture.options('giver'), state: window.__socialFixture.snapshot() }));
  check('immediate danger does not offer an apology', !danger.options.some((o) => o.intent === 'apologise') && person(danger.state, 'giver').disposition.grievance > 0, danger);
  await page.evaluate(() => window.__socialFixture.away());
  await run(45);
  await page.evaluate(() => window.__socialFixture.near('giver'));
  const beforeApology = await page.evaluate(() => ({ options: window.__socialFixture.options('giver'), state: window.__socialFixture.snapshot() }));
  const apology = await page.evaluate(() => window.__socialFixture.social('giver', 'apologise'));
  const afterApology = await page.evaluate(() => window.__socialFixture.snapshot());
  const oldGrudge = person(beforeApology.state, 'giver').disposition.grievance;
  const repairedGrudge = person(afterApology, 'giver').disposition.grievance;
  check('an eligible apology repairs only part of a witnessed incident', beforeApology.options.some((o) => o.intent === 'apologise') && Boolean(apology?.text) && repairedGrudge > 0 && repairedGrudge < oldGrudge, { apology, before: oldGrudge, after: repairedGrudge });
  const saved = await page.evaluate(() => window.__socialFixture.recreate());
  await page.waitForFunction(() => window.__socialFixture.ready(), null, { timeout: 90000 });
  await run(0.1);
  await page.evaluate(() => window.__socialFixture.near('giver'));
  const reload = await page.evaluate(() => ({ options: window.__socialFixture.options('giver'), state: window.__socialFixture.snapshot() }));
  check('recreation preserves apology use and useful help', Boolean(saved) && !reload.options.some((o) => o.intent === 'apologise') && person(reload.state, 'giver').disposition.familiarity > 0, { options: reload.options, giver: person(reload.state, 'giver') });
  await shot(page, 'fixture-repaired.png');
  const trace = await page.evaluate(() => window.__socialFixture.trace());
  return { first, passing: passing.at(-1), attention: attention.at(-1), returned: returned.at(-1), workReply, hidden, beforeHelp, helped, danger, beforeApology, afterApology, reload, trace };
}

let browser;
try {
  await server.listen();
  console.log(`NPC social check: ${server.resolvedUrls.local[0]}`);
  browser = await chromium.launch({ executablePath: browserPath('edge', process.env), headless: true,
    args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const stopFixtureDiagnostics = diagnostics(page, 'fixture');
  if (!routeOnly) report.fixture = await fixture(page, server.resolvedUrls.local[0]);
  stopFixtureDiagnostics();
  await context.close();
  if (!fixtureOnly) {
    for (const mode of modes) report[mode] = await realRoute(browser, server.resolvedUrls.local[0], mode);
  }
  const changed = [];
  for (const [path, hash] of Object.entries(report.sources)) {
    if (await sourceHash(path) !== hash) changed.push(path);
  }
  check('product sources stayed unchanged during the run', changed.length === 0, { changed });
  check('no browser, request or HTTP errors', !report.errors.length && !report.requests.length && !report.responses.length, { errors: report.errors, requests: report.requests, responses: report.responses });
  process.exitCode = report.checks.every((c) => c.pass) ? 0 : 1;
} catch (error) {
  report.fatal = String(error.stack);
  process.exitCode = 1;
  console.error(error.message);
} finally {
  report.completed = new Date().toISOString();
  await writeFile(resolve(out, fixtureOnly ? 'fixture-report.json' : routeOnly ? `${modes.join('-')}-report.json` : 'report.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  await server.close();
}
