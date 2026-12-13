/* global window, document, requestAnimationFrame */
// How smoothly Dickansh's world runs and moves, measured where software GL
// can say something true: not a graphics chip's frame time, but the script's
// share of a frame, the garbage it makes, the stalls as a place opens, and
// whether motion keeps to the clock whatever the frame rate.
//
//   node scripts/dickansh-smooth.mjs [--tiers low,mid] [--parts steady,stalls,paths,jitter] [--places a,b] [--out <dir>] [--shots <dir>]
//
// --places measures only these (a steady place, a move, a path or `jitter`, by the ids in its
// report: gate, island, island-foot, party, party-foot, tiffin-hall, tiffin-station; open,
// gate-island, island-terrace, gate-party, lawn-walk, tiffin-near, tiffin-in, mela; crossing,
// orbit, island-walk, party-orbit, party-walk), still going the whole way to each, and stops
// after the island when nothing past it is asked for.
//
// steady: at each place (the gate, the island, on foot on it, the party's
//   overview, on foot at the party, the Tiffin House's hall, at its tawa), the
//   JS time of the scene's step with the draw left out, a frame at a time on
//   the scene's own clock by hand (`window.__dickansh.manual`, `step`), and the
//   heap it allocates a step (Chrome's sampling heap profiler, every
//   allocation counted, the collected ones too), with where the most of it is
//   made; and a few frames drawn, the step's and the draw's JS time each
//   (`timing`).
// stalls: the longest run of work and the longest frame as each place opens
//   and as you go between them (the world opening at the gate, the gate to
//   the island, the island to a terrace, the gate to the party, the lawn into
//   the Tiffin House, opening a station, the flight to the mela, a walk on the
//   lawn), from a CPU profile, with what ran in it: the functions that took
//   the time themselves, and ours they ran under.
// paths: the same input stepped at 60 frames a second, and at 15, 30 and 144,
//   and at 60 with a 250 ms frame dropped in; how far the camera and the
//   walker stray from the 60's path (the island's orbit to an exhibit, the
//   island's walk, the party's walk, the party's orbit turned, the crossing).
// jitter: a walk and a turn on the lawn at an uneven 45 to 80 frames a second,
//   the walker's head projected on the screen each frame, and how far it
//   strays from the line between its neighbours in time (a camera that reads
//   the walker before it has moved shows as a wobble a frame long); with
//   --shots, a strip of its frames drawn on the held clock.
//
// It seals a made-up museum under a made-up password as scripts/dickansh-cost.mjs
// does, and puts src/components/dickansh/sealed.json back however it ends. With
// BASE unset it starts its own Vite (on 5198) and stops it after. Software GL
// (SwiftShader): its draws are slow and say nothing of a chip's, so the stalls'
// longest frames are the emulator's as much as the scene's; the profile's work
// is what to read. --out (default docs/superpowers/evidence/dickansh) gets
// smooth.json and smooth.md.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';
import { bursts, busiest, stray, summary, under, within, wobble } from './lib/smooth.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiers = opt('tiers', 'low,mid').split(',');
const parts = new Set(opt('parts', 'steady,stalls,paths,jitter').split(','));
const out = opt('out', 'docs/superpowers/evidence/dickansh');
const only = opt('places', null)?.split(',');
const wanted = (id) => !only || only.includes(id);
const shots = opt('shots', null);
const PORT = 5198;
let base = process.env.BASE;

// ── the test museum, sealed in place of the owner's (scripts/dickansh-cost.mjs's) ──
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
const plain = join(tmpdir(), `dickansh-smooth-${process.pid}.json`);
writeFileSync(plain, JSON.stringify(museum()));
if (spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', plain, PASS], { stdio: 'inherit' }).status !== 0) throw new Error('the test museum would not seal');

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

const round = (x, k = 10) => Math.round(x * k) / k;

async function measureTier(browser, tier) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((pass) => {
    sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
    // (the watchdog held off, as the cost script does: software GL would trip it part way)
    let view = null;
    Object.defineProperty(window, '__dickansh', {
      configurable: true,
      get: () => view,
      set(v) {
        if (v) v.lowerQuality = () => {};
        view = v;
      },
    });
    // every frame's gap and every long task, from the page's first moment
    const rec = { gaps: [], tasks: [] };
    window.__smooth = rec;
    let last = 0;
    const tick = (t) => {
      if (last) rec.gaps.push([t, t - last]);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    try {
      new PerformanceObserver((l) => l.getEntries().forEach((e) => rec.tasks.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true });
    } catch {
      /* (no long tasks to read) */
    }
  }, PASS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('HeapProfiler.enable');

  const d = (fn, arg) => page.evaluate(fn, arg);
  const waitMode = (mode, timeout = 120000) => page.waitForFunction((m) => window.__dickansh?.mode === m, mode, { timeout });
  const frames = (n) => d(async (k) => {
    const v = window.__dickansh;
    const f = v.frames + k;
    const t0 = performance.now();
    while (v.frames < f && performance.now() - t0 < 90000) await new Promise((r) => setTimeout(r, 30));
  }, n);
  const result = { tier, steady: [], stalls: [], paths: [], jitter: [], errors };

  // ── stalls: a CPU profile round a move, its longest run of work and what ran in it ──
  // the stall's row: the longest long task (the browser's own task boundaries) and what ran in it,
  // the profile's samples inside its window (the page's clock put on the profile's by when the
  // profile started: `at`, the page's ms then), and the longest frame
  const WATCH = ['createTiffin', 'buildVenue', 'createGranbyWalk'];
  const stallRow = (id, what, profile, at, rec) => {
    const [start, ms] = rec.tasks.reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0]);
    const runs = bursts(profile, { gap: 4 });
    return {
      id,
      what,
      longestTask: Math.round(ms),
      longestFrame: Math.round(Math.max(0, ...rec.gaps.map(([, g]) => g))),
      frames: rec.gaps.length,
      longTasks: rec.tasks.length,
      longTaskMs: Math.round(rec.tasks.reduce((a, [, b]) => a + b, 0)),
      busyMs: Math.round(runs.reduce((a, r) => a + r.ms, 0)),
      // (and the builds that are sliced, or should be: the longest task each ran in, and their time in all)
      builds: Object.fromEntries(WATCH.map((name) => [name, under(profile, rec.tasks.map(([t0, len]) => [t0 - at, len]), name)]).filter(([, u]) => u.ms > 0).map(([name, u]) => [name, { longest: Math.round(u.longest), ms: Math.round(u.ms), run: Math.round(u.run) }])),
      ...(ms ? busiest(profile, within(profile, start - at, ms)) : { self: [], ours: [] }),
    };
  };
  const say = (row) => console.log(`  ${tier} stall ${row.id.padEnd(16)} longest task ${String(row.longestTask).padStart(5)} ms, frame ${String(row.longestFrame).padStart(5)} ms, ${row.longTasks} long tasks; ${row.ours[0]?.[0] ?? row.self[0]?.[0] ?? ''}${Object.entries(row.builds).map(([n, b]) => `; ${n} ${b.ms} ms, its longest run ${b.run} ms (in a task of ${b.longest})`).join('')}`);
  const profiled = async (id, what, act) => {
    const from = await d(() => performance.now());
    await cdp.send('Profiler.start');
    await act();
    const { profile } = await cdp.send('Profiler.stop');
    const to = await d(() => performance.now());
    const rec = await d(([a, b]) => ({ gaps: window.__smooth.gaps.filter(([t]) => t >= a && t <= b), tasks: window.__smooth.tasks.filter(([t]) => t >= a && t <= b) }), [from, to]);
    const row = stallRow(id, what, profile, from, rec);
    result.stalls.push(row);
    say(row);
  };

  // ── steady: the step's JS time and garbage, the draw left out ──
  const steady = async (id, what) => {
    if (!parts.has('steady') || !wanted(id)) return;
    await frames(4);
    const STEPS = 120;
    // (the clock's grain is a tenth of a millisecond: steps timed in tens, and the slowest ten)
    const times = await d((n) => {
      const v = window.__dickansh;
      v.manual(true);
      let now = performance.now();
      const ms = [];
      for (let i = 0; i < n; i += 10) {
        const t0 = performance.now();
        for (let k = 0; k < 10; k++) v.step(1000 / 60, (now += 1000 / 60), { draw: false });
        ms.push((performance.now() - t0) / 10);
      }
      return ms;
    }, STEPS);
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await d((n) => {
      const v = window.__dickansh;
      let now = performance.now();
      for (let i = 0; i < n; i++) v.step(1000 / 60, (now += 1000 / 60), { draw: false });
    }, STEPS);
    const { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
    const sites = new Map();
    let total = 0;
    // (each site named with the nearest of the site's own callers, `<` it, for a library's)
    const name = (f) => `${f.functionName || '(anonymous)'} ${f.url ? `${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}` : ''}`.trim();
    const OURS = /\/src\/(components|lib)\//;
    const walk = (n, caller) => {
      const size = n.selfSize ?? 0;
      total += size;
      const f = n.callFrame;
      if (size) {
        const k = OURS.test(f.url) || !caller ? name(f) : `${name(f)} < ${caller}`;
        sites.set(k, (sites.get(k) ?? 0) + size);
      }
      const next = OURS.test(f.url) ? name(f) : caller;
      (n.children ?? []).forEach((c) => walk(c, next));
    };
    walk(heap.head, null);
    // a few frames drawn, each the step's and the draw's JS time
    const drawn = await d(() => {
      const v = window.__dickansh;
      let now = performance.now();
      for (let i = 0; i < 6; i++) v.step(1000 / 60, (now += 1000 / 60));
      const { step, draw } = v.timing;
      v.manual(false);
      return { step: step.slice(-6), draw: draw.slice(-6) };
    });
    const s = summary(times.slice(1));
    const row = {
      id,
      what,
      stepMs: { median: round(s.median, 1000), p95: round(s.p95, 1000), max: round(s.max, 1000) },
      kbPerStep: round(total / 1024 / STEPS),
      sites: [...sites].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, b]) => [k, round(b / 1024 / STEPS)]),
      drawnStepMs: round(summary(drawn.step).median, 100),
      drawnDrawMs: round(summary(drawn.draw).median, 100),
    };
    result.steady.push(row);
    console.log(`  ${tier} steady ${id.padEnd(15)} step ${String(row.stepMs.median).padStart(6)} ms (slowest ${row.stepMs.max}), ${String(row.kbPerStep).padStart(6)} KB a step; drawn: step ${row.drawnStepMs} ms, draw ${row.drawnDrawMs} ms`);
  };

  // ── paths: the same input at other frame rates, against 60's ──
  const RATES = [['60', 60, 0], ['15', 15, 0], ['30', 30, 0], ['144', 144, 0], ['60, a 250 ms frame', 60, 250]];
  const MARKS = [1, 2, 3]; // (whole frames at every rate: 15 a second's too)
  const pathOf = (scenario) => d(async ([sc, rates, marks]) => {
    const v = window.__dickansh;
    const cam = () => v.camera.position.toArray();
    const setups = {
      // the island's circle eased to the first exhibit's case (a tour's stop is the same ease)
      orbit: () => {
        v.walk(false);
        v.focus(-1);
        v.aim(0.6);
        v.snap();
        v.focus(0);
        return () => [cam()];
      },
      // on foot on the island, forward and turning
      'island-walk': () => {
        if (!window.__smoothFrom) {
          v.walk('island');
          const w = v.walker();
          window.__smoothFrom = { x: w.x, z: w.z, y: w.y ?? 0, yaw: 0 };
        }
        v.put({ ...window.__smoothFrom, speed: 0, side: 0 });
        window.__smoothGo = () => v.stick(0.35, 1);
        return () => {
          const w = v.walker();
          return [cam(), [w.x, w.y ?? 0, w.z]];
        };
      },
      // on foot at the party, forward and turning
      'party-walk': async () => {
        const w0 = { x: 0, z: 30, yaw: Math.PI };
        await v.party.walk(true, w0); // (it starts once its walker is in: awaited, or the run begins before it)
        window.__smoothGo = () => v.party.stick(0.35, 1);
        return () => {
          const w = v.party.where();
          return [cam(), [w.x, w.y ?? 0, w.z]];
        };
      },
      // the party's overview, turned by a drag
      'party-orbit': () => {
        v.party.walk(false);
        v.aim(0.3);
        v.party.look(-200, 0);
        return () => [cam()];
      },
      // through the portal: the crossing's own clock
      crossing: () => {
        v.leave();
        v.snap();
        v.step(1000 / 60, performance.now());
        v.enter();
        return () => [cam()];
      },
    };
    v.manual(true);
    const paths = {};
    for (const [name, fps, drop] of rates) {
      window.__smoothGo = null;
      const read = await setups[sc]();
      let now = performance.now() + 1000;
      // (a first frame, the clock's start, with nothing held: it comes a second or more after the
      // loop's last, which a walk that reads a pause as a long frame would walk)
      v.step(1000 / 60, now, { draw: false });
      window.__smoothGo?.();
      let t = 0;
      let dropped = !drop;
      const at = [];
      let m = 0;
      while (m < marks.length) {
        let ms = 1000 / fps;
        if (!dropped && t >= 0.75) {
          ms = drop;
          dropped = true;
        }
        now += ms;
        t += ms / 1000;
        v.step(ms, now, { draw: false });
        while (m < marks.length && t >= marks[m] - 1e-6) {
          at.push(read());
          m += 1;
        }
      }
      paths[name] = at;
      if (sc === 'island-walk') v.stick(0, 0);
      if (sc === 'party-walk') v.party.stick(0, 0);
    }
    v.manual(false);
    return paths;
  }, [scenario, RATES, MARKS]);
  const paths = async (scenario, what) => {
    if (!parts.has('paths') || !wanted(scenario)) return;
    const p = await pathOf(scenario);
    const ref = p['60'];
    const row = { id: scenario, what, stray: {} };
    for (const [name] of RATES.slice(1)) {
      row.stray[name] = ref[0].map((_, k) => round(stray(ref.map((r) => r[k]), p[name].map((r) => r[k])), 1000));
    }
    result.paths.push(row);
    console.log(`  ${tier} path ${scenario.padEnd(12)} ${Object.entries(row.stray).map(([n, s]) => `${n}: ${s.join(' / ')} m`).join('; ')}`);
  };

  // ── jitter: the walker's head on the screen, at uneven frames ──
  const jitter = async () => {
    if (!parts.has('jitter') || !wanted('jitter')) return;
    const track = await d(async () => {
      const v = window.__dickansh;
      v.manual(true);
      await v.party.walk(true, { x: 0, z: 30, yaw: Math.PI });
      let now = performance.now() + 1000;
      v.step(1000 / 60, now, { draw: false }); // (nothing held over the pause before it: see the paths)
      v.party.stick(0.5, 1);
      const head = v.camera.position.clone();
      const out = [];
      let t = 0;
      // (45 to 80 frames a second, in a pattern that doesn't repeat soon)
      const gaps = [12.5, 22, 16.7, 13, 21, 18, 12.5, 15, 22];
      for (let i = 0; i < 150; i++) {
        const ms = gaps[i % gaps.length];
        now += ms;
        t += ms / 1000;
        v.step(ms, now, { draw: false });
        const w = v.party.where();
        head.set(w.x, (w.y ?? 0) + 1.6, w.z);
        const reach = head.distanceTo(v.camera.position);
        head.project(v.camera);
        const c = v.camera.position;
        if (t > 0.8) out.push({ t, x: ((head.x + 1) / 2) * 1280, y: ((1 - head.y) / 2) * 800, reach, at: [w.x, w.z, c.x, c.y, c.z].map((n) => Math.round(n * 1000) / 1000) });
      }
      v.party.stick(0, 0);
      v.manual(false);
      return out;
    });
    const w = wobble(track);
    // (and how far the camera stood from the head: a camera pulled in front of something changes it
    // in a jump, a wobble of its own that no clock makes)
    const reaches = track.map((p) => p.reach);
    const row = { id: 'party-walk', what: 'a walk and a turn on the lawn at 45 to 80 frames a second', maxPx: round(w.max, 100), rmsPx: round(w.rms, 100), reach: [round(Math.min(...reaches), 1000), round(Math.max(...reaches), 1000)], track: track.map((p) => [round(p.t, 1000), round(p.x, 100), round(p.y, 100), round(p.reach, 1000), ...p.at]) };
    result.jitter.push(row);
    console.log(`  ${tier} jitter ${row.id}: ${row.maxPx} px at most, ${row.rmsPx} px rms; the camera ${row.reach.join(' to ')} m from the head`);
    if (shots) {
      // a strip of its frames, drawn on the held clock
      await d(async () => {
        const v = window.__dickansh;
        v.manual(true);
        await v.party.walk(true, { x: 0, z: 30, yaw: Math.PI });
        v.party.stick(0.5, 1);
        let now = performance.now() + 1000;
        for (let i = 0; i < 50; i++) v.step(1000 / 60, (now += 1000 / 60), { draw: false });
        window.__smoothNow = now;
      });
      for (let i = 0; i < 6; i++) {
        await d(() => {
          const v = window.__dickansh;
          v.step(1000 / 60, (window.__smoothNow += 1000 / 60));
        });
        await page.screenshot({ path: join(shots, `${tier}-strip-${i}.png`), timeout: 90000 }).catch(() => {});
      }
      await d(() => {
        window.__dickansh.party.stick(0, 0);
        window.__dickansh.manual(false);
      });
    }
  };

  const want = (p) => parts.has(p);
  // the world opening, from the page's first moment to the gate drawn (the page's clock starts
  // at its navigation: the profile's start put on it by the wall clock)
  const began = Date.now();
  await cdp.send('Profiler.start');
  await page.goto(`${base}/?quality=${tier}#/dickansh`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 300000 });
  {
    const { profile } = await cdp.send('Profiler.stop');
    const rec = await d(() => ({ gaps: window.__smooth.gaps, tasks: window.__smooth.tasks, origin: performance.timeOrigin }));
    if (want('stalls') && wanted('open')) {
      const row = stallRow('open', 'the world opening, to the gate drawn', profile, began - rec.origin, rec);
      result.stalls.push(row);
      say(row);
    }
  }
  await frames(4);
  await steady('gate', 'the temple gate');
  if (want('paths')) {
    await paths('crossing', 'through the portal, the crossing');
    await d(() => window.__dickansh.leave());
    await waitMode('gate');
    await frames(3);
  }

  const stall = (id, what, act) => (want('stalls') && wanted(id) ? profiled(id, what, act) : act());
  await stall('gate-island', 'the gate to the island, through the portal', async () => {
    await d(() => window.__dickansh.enter());
    await waitMode('universe');
    await page.waitForTimeout(3500); // (the arrival's veil)
    await frames(3);
  });
  await steady('island', 'the island from its circle');
  await paths('orbit', 'the island’s circle to the first exhibit');
  await stall('island-terrace', 'the island to a terrace, on foot', async () => {
    await d(() => window.__dickansh.walk('towels'));
    await frames(8);
  });
  await d(() => window.__dickansh.walk(false));
  await d(() => window.__dickansh.walk('island'));
  await frames(4);
  await steady('island-foot', 'on foot among the exhibits');
  await paths('island-walk', 'on foot on the island, forward and turning');
  await d(() => window.__dickansh.walk(false));
  await d(() => window.__dickansh.leave());
  await waitMode('gate');
  await frames(3);

  if (only && !['gate-party', 'party', 'party-orbit', 'party-foot', 'party-walk', 'jitter', 'lawn-walk', 'tiffin-near', 'tiffin-in', 'tiffin-hall', 'tiffin-station', 'mela'].some(wanted)) {
    await ctx.close();
    return result;
  }
  await d(() => (window.__dkGate = window.__dickansh.scene));
  await stall('gate-party', 'the gate to the party, built and compiled', async () => {
    await d(() => window.__dickansh.hero(true));
    await waitMode('party');
    await page.waitForFunction(() => window.__dickansh.scene !== window.__dkGate && window.__dickansh.scene?.children.length > 20 && !document.querySelector('.dkl-party'), null, { timeout: 300000 }).catch(() => {});
    await frames(4);
  });
  await steady('party', 'the party’s overview');
  await paths('party-orbit', 'the party’s overview, turned by a drag');
  await d(() => window.__dickansh.party.walk(true));
  await page.waitForFunction(() => window.__dickansh.party.where(), null, { timeout: 120000 }).catch(() => {});
  await frames(4);
  await steady('party-foot', 'on foot on the lawn');
  await paths('party-walk', 'on foot at the party, forward and turning');
  await jitter();
  await stall('lawn-walk', 'a walk on the lawn, four seconds', async () => {
    await d(() => window.__dickansh.party.walk(true, { x: 0, z: 30, yaw: Math.PI }));
    await d(() => window.__dickansh.party.stick(0.3, 1));
    await page.waitForTimeout(4000);
    await d(() => window.__dickansh.party.stick(0, 0));
  });
  // (up to the Tiffin House first, as a visitor comes: its life is fetched and built within 45 m,
  // and what it brings compiled while they walk the rest of the way)
  await stall('tiffin-near', 'coming near the Tiffin House, its life built', async () => {
    await d(() => window.__dickansh.party.walk(true, { x: 10, z: 60, yaw: -Math.PI / 2 }));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek(), null, { timeout: 240000 }).catch(() => {});
    await frames(4);
  });
  await page.waitForTimeout(8000);
  await stall('tiffin-in', 'the lawn into the Tiffin House', async () => {
    await d(() => window.__dickansh.party.walk(true, { x: 28.5, z: 76.5, yaw: -Math.PI / 2 }));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'walk', null, { timeout: 240000 }).catch(() => {});
    await frames(6);
  });
  await steady('tiffin-hall', 'the Tiffin House, on foot in its hall');
  await stall('tiffin-station', 'opening the tawa, a day as the Owner', async () => {
    await d(() => window.__dickansh.party.tiffin.act('owner'));
    await d(() => window.__dickansh.party.tiffin.act('station:tawa'));
    await page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'station', null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await frames(4);
  });
  await steady('tiffin-station', 'at the tawa');
  await d(() => window.__dickansh.party.tiffin.back());
  await d(() => window.__dickansh.party.tiffin.act('quit'));
  await d(() => window.__dickansh.party.walk(false));
  await frames(3);
  await stall('mela', 'the flight to the mela', async () => {
    await d(() => window.__dickansh.party.go('mela'));
    await page.waitForTimeout(6000);
    await frames(4);
  });
  await ctx.close();
  return result;
}

function report(runs) {
  mkdirSync(out, { recursive: true });
  const when = new Date().toISOString().slice(0, 10);
  writeFileSync(join(out, 'smooth.json'), `${JSON.stringify({ when, view: '1280x800', runs }, null, 1)}\n`);
  const L = [`# Dickansh’s world: how smoothly it runs`, '', `Measured ${when} by \`node scripts/dickansh-smooth.mjs\`, in software GL at 1280×800. A step is the scene’s frame with its draw left out, on its own clock by hand, timed ten at a time (the median ten, and in brackets the slowest); KB a step is what it allocates (collected or not); a stall is the longest task the browser saw round the move (the emulator’s GL inside it too), with the functions of ours it ran under and those that took the time themselves, from a CPU profile.`, ''];
  for (const r of runs) {
    L.push(`## ${r.tier}`, '');
    if (r.steady.length) {
      L.push('| place | step ms (slowest) | KB a step | most allocated by | drawn: step, draw ms |', '| --- | ---: | ---: | --- | ---: |');
      for (const s of r.steady) L.push(`| ${s.id} | ${s.stepMs.median} (${s.stepMs.max}) | ${s.kbPerStep} | ${s.sites.slice(0, 2).map(([k, b]) => `${k} ${b}`).join('; ')} | ${s.drawnStepMs}, ${s.drawnDrawMs} |`);
      L.push('');
    }
    if (r.stalls.length) {
      L.push('| move | longest task ms | longest frame ms | long tasks (ms) | under | took it |', '| --- | ---: | ---: | ---: | --- | --- |');
      for (const s of r.stalls) L.push(`| ${s.id} | ${s.longestTask} | ${s.longestFrame} | ${s.longTasks} (${s.longTaskMs}) | ${s.ours.slice(0, 2).map(([k, ms]) => `${k} ${ms}`).join('; ')} | ${s.self.slice(0, 2).map(([k, ms]) => `${k} ${ms}`).join('; ')} |`);
      L.push('');
    }
    if (r.paths.length) {
      L.push('| path | ' + Object.keys(r.paths[0].stray).join(' | ') + ' |', '| --- |' + Object.keys(r.paths[0].stray).map(() => ' ---: |').join(''));
      for (const p of r.paths) L.push(`| ${p.id} | ${Object.values(p.stray).map((s) => s.join(' / ')).join(' | ')} |`);
      L.push('', 'Metres from the 60’s path, the most at 1, 2 and 3 s: the camera’s, then the walker’s.', '');
    }
    for (const j of r.jitter) L.push(`Jitter, ${j.what}: ${j.maxPx} px at most, ${j.rmsPx} px rms.`, '');
    if (r.errors.length) L.push(`Errors: ${r.errors.length}, the first “${r.errors[0]}”.`, '');
  }
  writeFileSync(join(out, 'smooth.md'), `${L.join('\n')}\n`);
}

const browser = await chromium.launch({ executablePath: findChromium(), args: [...launchArgs({ uncapped: true }), '--enable-precise-memory-info'] });
if (shots) mkdirSync(shots, { recursive: true });
const runs = [];
try {
  for (const tier of tiers) {
    console.log(`at ${tier}`);
    runs.push(await measureTier(browser, tier));
    report(runs);
  }
} finally {
  await browser.close();
  restore();
}
console.log(`wrote ${join(out, 'smooth')}.json and .md`);
process.exit(0);
