/* global window, document */
// What Dickansh's world costs, place by place and tier by tier: the draws,
// triangles, points, textures, geometries and shader programs the chip holds
// (renderer.info, read through the scene's dev hook, `window.__dickansh.cost`),
// the JS heap where the browser says, and the bytes downloaded getting there
// (every network response, split into the world's assets, the page's own code
// and other sites'), with each place's draws split by the scene's top-level
// parts, so the heaviest is named.
//
//   node scripts/dickansh-cost.mjs [--tiers low,mid,high,ultra] [--tablet] [--shots <dir>] [--out <dir>] [--places a,b]
//
// It seals a made-up museum of thirteen exhibits (one of each prop) under a
// made-up password, so the exhibits can be opened without the owner's, and
// puts the real src/components/dickansh/sealed.json back when it is done,
// however it ends. With BASE unset it starts its own Vite (on 5199) and stops
// it after. Software GL (SwiftShader): frame times here say little, so it
// keeps to counts and bytes.
//
// A place is counted once its scene holds still and the frame guard
// (lib/three/frameGuard.js) has readied every shader it was holding back, so
// a draw waiting on its shader is counted, not missed.
//
// The scene's watchdog (`lowerQuality`, shadows and glow off when frames run
// long) is held off: software GL would trip it part way, at a different
// place each run, and the counts would wander with it.
//
// --places tiffin-front,tiffin-hall,tiffin-station measures the Tiffin House: from across the court, on foot in its
// hall, and at the tawa's close-up on a day as the Owner; --stations tawa,stove,… at each of those
// close-ups in turn (tiffin-station is the tawa's, tiffin-<kind> the others').
// --tablet measures a tablet instead: 744×1133, touch and
// 3D turned on (lib/gpu's 'tp-3d'), at the low tier unless --tiers says.
// --out (default docs/superpowers/evidence/dickansh) gets cost[-tablet].json and
// cost[-tablet].md, the table.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tablet = args.includes('--tablet');
const tiers = opt('tiers', tablet ? 'low' : 'low,mid,high,ultra').split(',');
const shots = opt('shots', null);
const out = opt('out', 'docs/superpowers/evidence/dickansh');
const only = opt('places', null)?.split(',');
const stations = opt('stations', 'tawa').split(',');
const PORT = 5199;
let base = process.env.BASE;

// ── the test museum, sealed in place of the owner's ──
const SEALED = 'src/components/dickansh/sealed.json';
const PROPS = 'glasses snacks reel speech cereal laptop shoe clapper briefcase bag heart tv question'.split(' ');
const PASS = 'test pass';
const museum = () => {
  const wings = ['Early days', 'The films', 'The friends'];
  const exhibits = PROPS.map((prop, i) => ({ id: `ex${i}`, wing: wings[i % 3], title: `Exhibit ${i + 1}, the ${prop}`, blurb: `A made-up plaque for the ${prop}, a sentence or two long so it wraps as a real one does.`, items: ['The first thing', 'The second thing', 'The third thing'], prop }));
  return { museum: 'The Measuring Museum', motto: 'Counted, not guessed', exhibits, doc: { title: 'The list', lines: exhibits.map((e, i) => ({ t: `${i + 1}. ${e.title}`, x: i })) }, tribute: { title: 'For a friend', lines: ['A line', 'And another'], from: 'The measure' } };
};
const original = readFileSync(SEALED);
const restore = () => writeFileSync(SEALED, original);
process.on('exit', restore);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130));
const plain = join(tmpdir(), `dickansh-cost-${process.pid}.json`);
writeFileSync(plain, JSON.stringify(museum()));
const sealed = spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', plain, PASS], { stdio: 'inherit' });
if (sealed.status !== 0) throw new Error('the test museum would not seal');

// ── the server ──
let vite = null;
if (!base) {
  base = `http://localhost:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ── in the page ──
// a few frames' readings of renderer.info (the draws vary a little: the
// shadow map is drawn again only now and then), and the draws split by the
// scene's top-level parts, counted as each mesh is drawn
const SAMPLE = async (frames) => {
  const d = window.__dickansh;
  const next = (f) => new Promise((ok) => {
    const t0 = performance.now();
    const poll = () => (d.frames > f || performance.now() - t0 > 20000 ? ok() : setTimeout(poll, 15));
    poll();
  });
  const scene = d.scene;
  const parts = new Map();
  const label = (o, i) => {
    if (o.name) return o.name;
    let named = null;
    o.traverse((c) => (named ??= c.name || null));
    if (named) return `${i}:${named}`;
    let meshes = 0;
    o.traverse((c) => (meshes += c.isMesh || c.isPoints || c.isLine || c.isSprite ? 1 : 0));
    return `${i}:${o.isLight ? o.type : o.isMesh ? `${o.isInstancedMesh ? 'Instanced' : 'Mesh'}(${o.geometry.type})` : o.isPoints ? 'Points' : `${o.type}[${meshes}]`}`;
  };
  // each draw the graphics chip is sent, put down to the part whose mesh was
  // being drawn (an object can be handed to the renderer and send nothing)
  const gl = document.querySelector('canvas.scene-canvas')?.getContext('webgl2');
  let drawing = null;
  const hooked = [];
  scene.children.forEach((top, i) => {
    const key = label(top, i);
    top.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
      const was = o.onBeforeRender;
      hooked.push([o, was]);
      o.onBeforeRender = function (...a) {
        drawing = { key, mesh: o.isMesh };
        return was.apply(this, a);
      };
    });
  });
  const wrapped = [];
  const tally = (count, instances = 1) => {
    if (!drawing) return; // (the shadow map's, the bloom's and the output's: the rest of renderer.info's count)
    const p = parts.get(drawing.key) ?? { calls: 0, triangles: 0 };
    p.calls += 1;
    p.triangles += drawing.mesh ? Math.round((count / 3) * instances) : 0;
    parts.set(drawing.key, p);
  };
  if (gl)
    for (const [f, ci, ii] of [['drawElements', 1, -1], ['drawArrays', 2, -1], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) {
      const was = gl[f];
      wrapped.push([f, was]);
      gl[f] = function (...a) {
        tally(a[ci], ii >= 0 ? a[ii] : 1);
        return was.apply(this, a);
      };
    }
  const prevBefore = scene.onBeforeRender;
  const prevAfter = scene.onAfterRender;
  let last = [];
  scene.onBeforeRender = function (...a) {
    drawing = null;
    parts.clear();
    return prevBefore.apply(this, a);
  };
  scene.onAfterRender = function (...a) {
    drawing = null;
    last = [...parts].map(([k, v]) => ({ part: k, ...v }));
    return prevAfter.apply(this, a);
  };
  const readings = [];
  for (let k = 0; k < frames; k++) {
    await next(d.frames);
    readings.push({ ...d.cost, parts: last });
  }
  for (const [o, was] of hooked) o.onBeforeRender = was;
  for (const [f, was] of wrapped) gl[f] = was;
  scene.onBeforeRender = prevBefore;
  scene.onAfterRender = prevAfter;
  // the lights every lit pixel adds up (and how many cast a shadow)
  const lights = { point: 0, spot: 0, directional: 0, other: 0, shadows: 0 };
  scene.traverseVisible((o) => {
    if (!o.isLight || o.isAmbientLight || o.isHemisphereLight) return;
    lights[o.isPointLight ? 'point' : o.isSpotLight ? 'spot' : o.isDirectionalLight ? 'directional' : 'other'] += 1;
    if (o.castShadow) lights.shadows += 1;
  });
  const heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  return { readings, heap, lights, mode: d.mode, focused: d.focused, walking: d.walkingAt };
};

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function measureTier(browser, tier) {
  const ctx = await browser.newContext(
    tablet
      ? { viewport: { width: 744, height: 1133 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { viewport: { width: 1280, height: 800 } },
  );
  await ctx.addInitScript(([pass, onTablet]) => {
    sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
    if (onTablet) localStorage.setItem('tp-3d', 'on');
    // (software GL is slow enough that the scene's watchdog would take its
    // shadows and glow away part way, at a different place each run: held
    // off, so what's counted is what a device that keeps up draws)
    let view = null;
    Object.defineProperty(window, '__dickansh', {
      configurable: true,
      get: () => view,
      set(v) {
        if (v) v.lowerQuality = () => {};
        view = v;
      },
    });
  }, [PASS, tablet]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));

  // every response's bytes, as they finish
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  const reqs = new Map();
  const bytes = { asset: 0, code: 0, other: 0 };
  const files = new Map(); // asset url → bytes
  let lastByte = Date.now();
  cdp.on('Network.responseReceived', ({ requestId, response }) => reqs.set(requestId, response.url));
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const url = reqs.get(requestId);
    if (!url || url.startsWith('data:')) return;
    lastByte = Date.now();
    const u = new URL(url);
    const kind = !url.startsWith(base) ? 'other' : /^\/(src|node_modules|@vite|@fs|@id|@react-refresh)\b/.test(u.pathname) || /\.(jsx?|css|mjs)$/.test(u.pathname) || u.pathname === '/' ? 'code' : 'asset';
    bytes[kind] += encodedDataLength;
    if (kind === 'asset') files.set(u.pathname, (files.get(u.pathname) ?? 0) + encodedDataLength);
  });
  const quiet = async (ms = 1500, cap = 30000) => {
    const t0 = Date.now();
    while (Date.now() - lastByte < ms && Date.now() - t0 < cap) await page.waitForTimeout(250);
  };

  const d = (fn, arg) => page.evaluate(fn, arg);
  const waitMode = (mode, timeout = 120000) => page.waitForFunction((m) => window.__dickansh?.mode === m, mode, { timeout });
  const frames = (n) => d(async (k) => {
    const v = window.__dickansh;
    const f = v.frames + k;
    const t0 = performance.now();
    while (v.frames < f && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 30));
  }, n);

  const want = (id) => !only || only.includes(id) || (only.includes('tiffin-station') && stations.includes(id.slice(7)) && id.startsWith('tiffin-'));
  const places = [];
  let seen = { ...bytes };
  let had = new Set();
  const record = async (id, what) => {
    if (!want(id)) return;
    await quiet();
    // (and what's built after its files arrive, the props, the signs and the walkers: until the scene holds still)
    await d(async () => {
      const v = window.__dickansh;
      const count = () => {
        let n = 0;
        v.scene.traverse(() => (n += 1));
        return n;
      };
      let was = -1;
      let since = performance.now();
      const t0 = performance.now();
      while (performance.now() - since < 2500 && performance.now() - t0 < 60000) {
        const n = count();
        if (n !== was) [was, since] = [n, performance.now()];
        await new Promise((r) => setTimeout(r, 250));
      }
    });
    // (and until the frame guard has readied every shader it's holding back: a
    // draw it hasn't readied yet isn't drawn, and would go uncounted)
    await d(async () => {
      const t0 = performance.now();
      while ((window.__tpGuardPending?.() ?? 0) > 0 && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 250));
    });
    await frames(6);
    const s = await d(SAMPLE, 5);
    const r = s.readings;
    const calls = r.map((x) => x.calls);
    const last = r[r.length - 1];
    // the parts of the frame with the most draws
    const worst = r.reduce((a, b) => (b.calls > a.calls ? b : a));
    const row = {
      id,
      what,
      calls: median(calls),
      callsMax: Math.max(...calls),
      triangles: median(r.map((x) => x.triangles)),
      points: last.points,
      textures: last.textures,
      geometries: last.geometries,
      programs: last.programs,
      heapMB: s.heap,
      lights: s.lights,
      eye: last.eye,
      newKB: Math.round((bytes.asset - seen.asset) / 1024),
      assetKB: Math.round(bytes.asset / 1024),
      codeKB: Math.round(bytes.code / 1024),
      otherKB: Math.round(bytes.other / 1024),
      mode: s.mode,
      // (and what's left of the frame's draws: the shadow map, the bloom, the output)
      parts: [...worst.parts.sort((a, b) => b.calls - a.calls || b.triangles - a.triangles), { part: 'passes', calls: worst.calls - worst.parts.reduce((n, p) => n + p.calls, 0), triangles: worst.triangles - worst.parts.reduce((n, p) => n + p.triangles, 0) }],
    };
    // (the biggest of the files this place fetched)
    row.fetched = [...files].filter(([f]) => !had.has(f)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([f, n]) => `${f} ${Math.round(n / 1024)} KB`);
    had = new Set(files.keys());
    seen = { ...bytes };
    places.push(row);
    if (shots) await page.screenshot({ path: join(shots, `${tablet ? 'tablet-' : ''}${tier}-${id}.png`), timeout: 90000 }).catch((e) => console.log(`  (no picture of ${id}: ${e.message.split('\n')[0]})`));
    console.log(`  ${tier} ${id.padEnd(14)} ${String(row.calls).padStart(4)} draws ${String(Math.round(row.triangles / 1000)).padStart(5)}k tris ${String(row.textures).padStart(4)} tex ${String(row.geometries).padStart(4)} geo  +${row.newKB} KB`);
  };

  await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 }); // (a dev server's first load can take a while)
  await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 240000 });
  await record('gate', 'the temple gate, as the world opens');

  // through the portal, and round the island and its stops by the tour's own calls
  await d(() => window.__dickansh.enter());
  await waitMode('universe');
  await frames(4);
  await d(() => window.__dickansh.snap());
  await record('island', 'the island from its circle');
  const tour = async (id, what, call, arg) => {
    if (!want(id)) return;
    await d(call, arg);
    await frames(2);
    await d(() => window.__dickansh.snap());
    await record(id, what);
  };
  await tour('exhibit', 'the first exhibit, close', () => window.__dickansh.focus(0));
  await tour('list', 'the list, open in Word', () => window.__dickansh.readList());
  await tour('friends', 'the friendship wall', () => window.__dickansh.friends());
  for (const st of ['towels', 'talkies', 'net']) await tour(st, `the ${st} station from the tour`, (s) => window.__dickansh.stop(s), st);
  // on a tablet, the computer too, by its button (for the eye: --shots)
  if (tablet && shots && want('net')) {
    await page.getByRole('button', { name: /use.*computer/i }).first().tap({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(shots, `tablet-${tier}-computer.png`), timeout: 90000 }).catch(() => {});
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  }
  const afoot = async (id, what, where) => {
    if (!want(id)) return;
    await d((w) => {
      const v = window.__dickansh;
      v.walk(false);
      v.focus(w === 'island' ? -1 : w);
      v.walk(w);
    }, where);
    await frames(3);
    await record(id, what);
  };
  await afoot('island-foot', 'on foot among the exhibits', 'island');
  for (const st of ['towels', 'talkies', 'net']) await afoot(`${st}-foot`, `on foot in the ${st} station`, st);
  await d(() => window.__dickansh.walk(false));

  if (only && !['hero', 'party', 'party-foot', 'tiffin-front', 'tiffin-hall', 'tiffin-station', 'island-after'].some(want)) {
    await ctx.close();
    return { tier, places, errors, files: Object.fromEntries([...files].sort((a, b) => b[1] - a[1])) };
  }
  // back to the gate, and the hero's entry from it (H), then the party (Esc skips the entry)
  await d(() => window.__dickansh.leave());
  await waitMode('gate');
  await frames(3);
  await d(() => (window.__dkGate = window.__dickansh.scene));
  if (want('hero')) {
    await page.keyboard.press('h');
    await waitMode('hero', 30000).catch(() => {});
    await page.waitForTimeout(4000);
    await record('hero', 'the hero’s entry, counting down');
    await page.keyboard.press('Escape');
  } else await d(() => window.__dickansh.hero(true));
  await waitMode('party');
  // (the party is the frame's only once it's built and its shaders compiled, behind its loading
  // overlay: until then 'party' is said but the gate is still what's drawn, and was what was counted)
  await page.waitForFunction(() => window.__dickansh.scene !== window.__dkGate && window.__dickansh.scene?.children.length > 20 && !document.querySelector('.dkl-party'), null, { timeout: 240000 }).catch(() => {});
  await frames(6);
  await record('party', 'the party at Granby Ct, overview');
  if (want('party-foot')) {
    await d(() => window.__dickansh.party.walk(true));
    await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
    await frames(4);
    await record('party-foot', 'on foot on the lawn, at the gate');
    await d(() => window.__dickansh.party.walk(false));
    await frames(3);
  }
  // the Tiffin House: on foot in its hall, its life fetched as you come near (./tiffin/run.js), then
  // a day as the Owner and the tawa's close-up, the station a cook's first job is at
  // (and first from across the court, as a visitor meets it: its front, the forecourt, its glass)
  if (want('tiffin-front')) {
    await d(() => window.__dickansh.party.walk(true, { x: 10, z: 77, yaw: -Math.PI / 2 }));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'walk', null, { timeout: 180000 }).catch(() => {});
    await page.waitForTimeout(4000);
    await frames(6);
    await record('tiffin-front', 'the Tiffin House from across the court');
  }
  if (want('tiffin-hall') || want('tiffin-station')) {
    await d(() => window.__dickansh.party.walk(true, { x: 28.5, z: 76.5, yaw: -Math.PI / 2 }));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'walk', null, { timeout: 180000 }).catch(() => {});
    await frames(6);
    await record('tiffin-hall', 'the Tiffin House, on foot in its hall');
    if (want('tiffin-station')) {
      await d(() => window.__dickansh.party.tiffin.act('owner'));
      for (const kind of stations) {
        await d((k) => window.__dickansh.party.tiffin.act(`station:${k}`), kind);
        await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'station', null, { timeout: 60000 }).catch(() => {});
        await page.waitForTimeout(2500); // (the camera's ease over the worktop)
        if ((await d(() => window.__dickansh.party.tiffin.peek()?.mode)) !== 'station') console.log(`  (not at the ${kind}: its close-up is not counted)`);
        await frames(6);
        await record(kind === 'tawa' ? 'tiffin-station' : `tiffin-${kind}`, `at the ${kind}, a day as the Owner`);
        await d(() => window.__dickansh.party.tiffin.back());
        await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode !== 'station', null, { timeout: 30000 }).catch(() => {});
      }
      await d(() => window.__dickansh.party.tiffin.act('quit'));
    }
    await d(() => window.__dickansh.party.walk(false));
    await frames(3);
  }
  // and over to the island by the gazebo: the party's drawn no longer
  await d(() => window.__dickansh.party.through());
  await waitMode('universe', 60000).catch(() => {});
  await frames(4);
  await d(() => window.__dickansh.snap());
  await record('island-after', 'the island again, come from the party');

  await ctx.close();
  return { tier, places, errors, files: Object.fromEntries([...files].sort((a, b) => b[1] - a[1])) };
}

// ── the report, written again after each tier ──
function report() {
  mkdirSync(out, { recursive: true });
  const name = tablet ? 'cost-tablet' : 'cost';
  const when = new Date().toISOString().slice(0, 10);
  writeFileSync(join(out, `${name}.json`), `${JSON.stringify({ when, tablet, view: tablet ? '744x1133 touch' : '1280x800', runs }, null, 1)}\n`);
  const lines = [`# Dickansh’s world: what it costs${tablet ? ' on a tablet' : ''}`, '', `Measured ${when} by \`node scripts/dickansh-cost.mjs${tablet ? ' --tablet' : ''}\`, in software GL at ${tablet ? '744×1133, touch, 3D turned on' : '1280×800'}. Draws are the median of five frames (with the most in brackets), across the frame’s passes (the shadow map and the bloom too). KB new is the world’s assets downloaded since the place before; the code is the page’s own modules, served unbundled by Vite here.`, ''];
  for (const run of runs) {
    lines.push(`## ${run.tier}`, '', '| place | draws | triangles | points | textures | geometries | programs | lights (shadows) | heap MB | KB new |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const p of run.places) lines.push(`| ${p.id} | ${p.calls} (${p.callsMax}) | ${p.triangles.toLocaleString('en-GB')} | ${p.points} | ${p.textures} | ${p.geometries} | ${p.programs} | ${p.lights.point + p.lights.spot + p.lights.directional + p.lights.other} (${p.lights.shadows}) | ${p.heapMB ?? '–'} | ${p.newKB} |`);
    const last = run.places[run.places.length - 1];
    lines.push('', `Assets downloaded in all: ${(last.assetKB / 1024).toFixed(1)} MB (other sites ${(last.otherKB / 1024).toFixed(1)} MB).${run.errors.length ? ` Errors: ${run.errors.length}, the first “${run.errors[0]}”.` : ''}`, '');
  }
  writeFileSync(join(out, `${name}.md`), `${lines.join('\n')}\n`);
}

const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ uncapped: true }) });
if (shots) mkdirSync(shots, { recursive: true });
const runs = [];
try {
  for (const tier of tiers) {
    console.log(`${tablet ? 'tablet' : 'desktop'} at ${tier}`);
    runs.push(await measureTier(browser, tier));
    report();
  }
} finally {
  await browser.close();
  restore();
}

console.log(`wrote ${join(out, tablet ? 'cost-tablet' : 'cost')}.json and .md`);
process.exit(0);
