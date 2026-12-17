/* global window, document */
// What the fight's HUD costs a frame, measured in a browser with the HUD as it is and then put away three ways, so
// the share of each part is known: `none` (every HUD element display: none and the scene's sight layer off),
// `marks` (only the overlay's marks), `sight` (only the scene's sight layer). The variants take turns in blocks of
// frames (`--block`), so a fight that changes as it goes is shared fairly between them. For each scene and variant:
// React commits (a devtools hook put in before the app loads, naming the components that rendered), DOM writes a
// frame by element and how many change nothing (a MutationObserver), style recalculations and layouts a frame and
// their time (CDP's Performance.getMetrics), the renderer's steps from a devtools.timeline trace with the forced
// layouts and where they were asked for, the compositor's layers the HUD makes and their memory, the scene's draw
// calls and triangles, the radar's 2D time, and the frame. The arithmetic is scripts/lib/hud-cost.mjs (tested);
// the hands in the page are scripts/lib/hud-cost-page.mjs; the static scan of the sheets is
// scripts/lib/hud-cost-scan.mjs (tested), printed with `--scan`.
//
//   node scripts/combat-ui-cost.mjs [--scenes dogfight-4,rest] [--quality low] [--size 1920x1080] [--frames 300]
//     [--block 30] [--trace 60] [--out lab/combat-ui-cost] [--port 5311] [--check] [--scan] [--commits-only]
//     [--roots '<selectors>'] [--scenes-from <module>]
//
// Scenes: rest (the map at rest, the quiet HUD), dogfight-4 and dogfight-8 (hunters on you, guns firing),
// shields-low, missile (a missile boat's missile on you). The script serves the site itself (vite, as
// capital-check.mjs does), or reads BASE for a site already served. OUT (or --out) is where it writes
// hud-cost.json and a picture of each scene. `--check` exits 1 when a scene is over the budget in
// combat-ui-cost.budget.json: counts only here, milliseconds only with `--timing` (a real GPU).
//
// In software GL (this container) the 3D takes about a second a frame, so only the main thread's numbers mean
// anything: the counts, and the HUD's style, layout and script time. The frame's time and the HUD's share of a
// 16.7 ms and an 8.3 ms frame come from the owner's desktop (scripts/desktop/README.md):
//   node scripts/desktop/proof.mjs script --ref claude/combat-ui-cost --script combat-ui-cost --args "--quality ultra --size 3840x2160 --timing"
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { adapterFor, angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { FILES, scan } from './lib/hud-cost-scan.mjs';
import { HUD as FIGHT_HUD, MARKS } from './lib/hud-cost-page.mjs';
import { SCENES, scenes as openers } from './lib/hud-cost-scenes.mjs';
import { commitsBy, forcedOf, frameShare, layersOf, metricsDelta, overBudget, perFrame, recalcElements, shareOf, sourceLine, writeSpread, hudCommits, gapTo, spread, traceTotals, writesByTarget } from './lib/hud-cost.mjs';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];

// ── the static scan: no browser ──
if (args.scan) {
  const files = await Promise.all(
    FILES.map(async (f) => ({
      path: f.path,
      text: await readFile(join(HERE, f.path), 'utf8').catch(() => ''),
    })),
  );
  const r = scan(files);
  console.log('kind                count');
  for (const [k, n] of Object.entries(r.byKind).sort((a, b) => b[1] - a[1])) console.log(`${k.padEnd(20)}${n}`);
  console.log('');
  for (const f of r.findings) console.log(`${f.file}:${f.line}  ${f.kind}  ${f.detail ?? ''}  ${f.selector ? `{ ${f.selector.slice(0, 70)} }` : ''}`);
  if (args.out) await writeFile(resolve(HERE, String(args.out)), JSON.stringify(r, null, 2));
  process.exit(0);
}

// a caller's own roots (a CSS selector list: what counts as the HUD) in place of the fight's, and a caller's own
// scenes: a module whose `scenes({ browser, screen, quality, base, context })` gives openers as hud-cost-scenes.mjs's
// do (`context(store)` is the bench's own page, its hands already in), so another screen is measured by this bench
const HUD = args.roots ? String(args.roots) : FIGHT_HUD;
const extra = args['scenes-from'] ? await import(pathToFileURL(resolve(HERE, String(args['scenes-from']))).href) : null;
const ALL = extra?.SCENES ?? SCENES;
const scenes = String(args.scenes ?? ALL.join(','))
  .split(',')
  .filter(Boolean);
const quality = String(args.quality ?? 'low');
const [sw, sh] = String(args.size ?? '1920x1080')
  .split('x')
  .map(Number);
const screen = { width: sw || 1920, height: sh || 1080 };
const FRAMES = Number(args.frames ?? 300);
const BLOCK = Math.min(FRAMES, Number(args.block ?? 30));
const TRACE = Number(args.trace ?? 60);
const timing = Boolean(args.timing);
const out = resolve(HERE, String(process.env.OUT ?? args.out ?? 'lab/combat-ui-cost'));
const port = Number(args.port ?? 5311);
const VARIANTS = ['hud', 'none', 'marks', 'sight'];
const METRICS = ['RecalcStyleCount', 'RecalcStyleDuration', 'LayoutCount', 'LayoutDuration', 'ScriptDuration', 'TaskDuration'];
await mkdir(out, { recursive: true });

// ── the site, served ──
let server = null;
let base = process.env.BASE;
if (!base) {
  const { createServer } = await import(pathToFileURL(join(HERE, 'node_modules/vite/dist/node/index.js')).href);
  process.chdir(HERE);
  server = await createServer({
    root: HERE,
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
      hmr: false,
      watch: null,
    },
    logLevel: 'error',
  });
  await server.listen();
  base = `http://127.0.0.1:${port}`;
}
const browser = await chromium.launch({
  executablePath: findChromium(),
  args: launchArgs({
    angle: angleFor(),
    webgpu: false,
    adapter: adapterFor(),
    uncapped: timing,
  }),
});

// ── the scenes: scripts/lib/hud-cost-scenes.mjs ──
const SETUP = { ...openers({ browser, screen, quality, base }), ...(extra ? extra.scenes({ browser, screen, quality, base, context: openers({ browser, screen, quality, base }).context }) : {}) };

// ── the measure ──
const readTrace = async (cdp) => {
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end');
  const { stream } = await done;
  let text = '';
  for (;;) {
    const { data, eof, base64Encoded } = await cdp.send('IO.read', {
      handle: stream,
      size: 1 << 22,
    });
    text += base64Encoded ? Buffer.from(data, 'base64').toString() : data;
    if (eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
};
// the page's main thread: the renderer's CrRendererMain with the most events
const mainThread = (events) => {
  const mains = events.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => ({ pid: e.pid, tid: e.tid }));
  const n = (t) => events.filter((e) => e.pid === t.pid && e.tid === t.tid).length;
  return mains.sort((a, b) => n(b) - n(a))[0] ?? { pid: 0, tid: 0 };
};
// split a trace by the markers the page stamps at each block's start (console.timeStamp → TimeStamp)
const byVariant = (events) => {
  const marks = events.filter((e) => e.name === 'TimeStamp' && /^hudcost:/.test(e.args?.data?.message ?? '')).sort((a, b) => a.ts - b.ts);
  const out = Object.fromEntries(VARIANTS.map((v) => [v, []]));
  for (const e of events) {
    if (e.ph !== 'X') continue;
    let m = null;
    for (const k of marks) if (k.ts <= e.ts) m = k;
    const v = m?.args.data.message.split(':')[1];
    if (v && v !== 'end' && out[v]) out[v].push(e);
  }
  return out;
};

const served = new Map();
const toSource = async (at) => {
  const m = at.match(/^(src\/[^:]+):(\d+) (.*)$/);
  if (!m) return at;
  try {
    if (!served.has(m[1])) served.set(m[1], [await (await fetch(`${base}/${m[1]}`)).text(), await readFile(join(HERE, m[1]), 'utf8')]);
    const [s, src] = served.get(m[1]);
    return `${m[1]}:${sourceLine(s, src, Number(m[2]))} ${m[3]}`;
  } catch {
    return at;
  }
};

const layers = async (cdp, page) => {
  await cdp.send('DOM.getDocument', { depth: -1 });
  const got = new Promise((r) => {
    const f = (e) => e.layers && (cdp.off('LayerTree.layerTreeDidChange', f), r(e.layers));
    cdp.on('LayerTree.layerTreeDidChange', f);
  });
  await cdp.send('LayerTree.enable');
  const list = await Promise.race([got, page.waitForTimeout(8000).then(() => [])]);
  const rows = [];
  for (const l of list) {
    let hud = false;
    let label = null;
    if (l.backendNodeId) {
      try {
        const { object } = await cdp.send('DOM.resolveNode', {
          backendNodeId: l.backendNodeId,
        });
        const r = await cdp.send('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: `function () { const e = this.nodeType === 1 ? this : this.parentElement; const c = e && typeof e.className === 'string' ? e.className.split(/\\s+/).filter(Boolean)[0] : ''; return { hud: Boolean(e && e.closest && e.closest(${JSON.stringify(HUD)})), label: e ? e.tagName.toLowerCase() + (c ? '.' + c : '') : null }; }`,
          returnByValue: true,
        });
        ({ hud, label } = r.result.value);
      } catch {
        hud = false;
      }
    }
    let reasons = [];
    if (hud) reasons = (await cdp.send('LayerTree.compositingReasons', { layerId: l.layerId }).catch(() => ({}))).compositingReasonIds ?? [];
    rows.push({
      layerId: l.layerId,
      width: l.width,
      height: l.height,
      drawsContent: l.drawsContent,
      hud,
      label,
      reasons,
    });
  }
  await cdp.send('LayerTree.disable');
  return layersOf(rows);
};

async function measure(name) {
  const s = await SETUP[name]();
  const { page, ctx } = s;
  const row = {
    scene: name,
    quality,
    size: `${screen.width}x${screen.height}`,
    frames: FRAMES,
    errors: s.errors,
  };
  if (s.skipped) {
    row.skipped = s.skipped;
    await ctx.close();
    return row;
  }
  // how many elements the HUD's roots match here: a scene that measures nothing must not be a selector that missed
  row.roots = await page.evaluate((sel) => document.querySelectorAll(sel).length, HUD);
  // `--commits-only`: the HUD as it is, the React commits alone (a short pass)
  if (args['commits-only']) {
    await page.evaluate(async (n) => {
      window.__hudCost.on = true;
      await window.__hudCost.frames(n);
      window.__hudCost.on = false;
    }, FRAMES);
    const got = await page.evaluate(() => ({ commits: window.__hudCost.commits.map((x) => ({ names: x.names })), ms: window.__hudCost.dt.reduce((a, x) => a + x.ms, 0) }));
    await page.evaluate(() => (window.__hudCostDone = true));
    await ctx.close();
    row.commitsOnly = { all: commitsBy(got.commits, got.ms), hud: hudCommits(got.commits, FRAMES), pagePerFrame: +(got.commits.length / FRAMES).toFixed(3) };
    return row;
  }
  await page.screenshot({ path: join(out, `hud-cost-${name}-${quality}.png`) });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable', { timeDomain: 'timeTicks' });
  await page.evaluate((sel) => window.__hudCost.watch(sel), HUD);
  const sums = Object.fromEntries(VARIANTS.map((v) => [v, Object.fromEntries(METRICS.map((m) => [m, 0]))]));
  const frames = Object.fromEntries(VARIANTS.map((v) => [v, 0]));
  const start = Date.now();
  const layerSamples = [];
  const endless = []; // (the HUD's never-ending animations running, at the end of each HUD block)
  const block = async (v, n) => {
    await page.evaluate(
      ({ v, all, marks, scene }) =>
        window.__hudCost.away(v, {
          all,
          marks,
          scene: new Function(`return (${scene})()`),
        }),
      { v, all: HUD, marks: MARKS, scene: s.scene },
    );
    await page.evaluate(() => window.__hudCost.frames(3));
    await page.evaluate((v) => console.timeStamp(`hudcost:${v}`), v);
    const before = (await cdp.send('Performance.getMetrics')).metrics;
    await page.evaluate(
      async ({ n, renderer }) => {
        window.__hudCost.on = true;
        await window.__hudCost.frames(n, new Function(`return (${renderer})()`));
        window.__hudCost.on = false;
      },
      { n, renderer: s.renderer },
    );
    const after = (await cdp.send('Performance.getMetrics')).metrics;
    const d = metricsDelta(before, after, METRICS);
    for (const m of METRICS) sums[v][m] += d[m];
    frames[v] += n;
    // the compositor's layers, at the end of each block with the HUD as it is: how many there are moves with the
    // fight (a lock, a warning, a hit), so the worst moment is kept
    if (v === 'hud') {
      layerSamples.push(await layers(cdp, page));
      endless.push(await page.evaluate((sel) => window.__hudCost.endlessNow(sel), HUD));
    }
  };
  // the main pass: the variants in turn, a block each, till each has its frames
  for (let done = 0; done < FRAMES; done += BLOCK) for (const v of VARIANTS) await block(v, Math.min(BLOCK, FRAMES - done));
  const ms = Date.now() - start;
  const C = await page.evaluate(() => {
    const c = window.__hudCost;
    return {
      commits: c.commits.map((x) => ({
        variant: x.variant,
        t: x.t,
        names: x.names,
      })),
      muts: c.muts,
      dt: c.dt,
      draws: c.draws,
      tris: c.tris,
      sightDraws: c.sightDraws,
      sightTris: c.sightTris,
      radar: c.radar,
      radarDraws: c.radarDraws,
      radarFonts: c.radarFonts,
      frameIds: c.frameIds,
    };
  });
  // the trace: a shorter pass, the variants in turn again
  let trace = null;
  if (TRACE > 0) {
    await cdp.send('Tracing.start', {
      transferMode: 'ReturnAsStream',
      traceConfig: {
        includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack', 'v8.execute'],
      },
    });
    for (let done = 0; done < TRACE; done += Math.min(BLOCK, TRACE)) for (const v of VARIANTS) await block(v, Math.min(BLOCK, TRACE - done));
    await page.evaluate(() => console.timeStamp('hudcost:end'));
    const events = await readTrace(cdp);
    const thread = mainThread(events);
    const split = byVariant(events);
    trace = Object.fromEntries(
      VARIANTS.map((v) => {
        const evs = [...split[v], ...events.filter((e) => e.ph === 'M')];
        const n = Math.max(1, Math.ceil(TRACE / Math.min(BLOCK, TRACE)) * Math.min(BLOCK, TRACE));
        return [
          v,
          {
            steps: perFrame(traceTotals(evs, thread), n),
            forced: forcedOf(evs, thread),
            recalcElementsPerFrame: +(recalcElements(evs, thread) / n).toFixed(2),
          },
        ];
      }),
    );
  }
  // the forced layouts' places, from the served module's lines back to the file's
  for (const t of Object.values(trace ?? {})) for (const w of t.forced.where) w.at = await toSource(w.at);
  await page.evaluate(() => window.__hudCost.away('hud', { all: '', marks: '' }));
  const layerRow = layerSamples.reduce((a, b) => (b.hudBytes > a.hudBytes ? b : a), layerSamples[0] ?? (await layers(cdp, page)));
  layerRow.samples = layerSamples.map((l) => ({ hud: l.hud, mb: +(l.hudBytes / 1048576).toFixed(2) }));
  await page.evaluate(() => (window.__hudCostDone = true));
  await ctx.close();

  // the arithmetic
  const v = {};
  for (const name of VARIANTS) {
    const f = frames[name];
    const pf = perFrame(sums[name], f);
    const muts = C.muts.filter((m) => m.variant === name);
    const commits = C.commits.filter((c) => c.variant === name);
    v[name] = {
      frames: f,
      perFrame: pf,
      commits: commitsBy(
        commits,
        C.dt.filter((x) => x.variant === name).reduce((a, x) => a + x.ms, 0),
      ),
      commitsPerFrame: f ? +(commits.length / f).toFixed(3) : 0,
      writes: writesByTarget(muts, f),
      frame: spread(C.dt.filter((x) => x.variant === name).map((x) => x.ms)),
      draws: spread(C.draws.filter((x) => x.variant === name).map((x) => x.n)),
      tris: spread(C.tris.filter((x) => x.variant === name).map((x) => x.n)),
      sightDraws: spread(C.sightDraws.filter((x) => x.variant === name).map((x) => x.n)),
      sightTris: spread(C.sightTris.filter((x) => x.variant === name).map((x) => x.n)),
      trace: trace?.[name] ?? null,
    };
  }
  const hudMain = (k) => shareOf(v.hud.perFrame[k], v.none.perFrame[k]);
  row.ms = ms;
  row.variants = v;
  row.layers = layerRow;
  row.radar = {
    calls: +(C.radar.calls / Math.max(1, frames.hud + frames.marks + frames.sight)).toFixed(1),
    msPerFrame: +(C.radar.ms / Math.max(1, frames.hud + frames.marks + frames.sight)).toFixed(3),
  };
  row.share = {
    recalcStyleMs: hudMain('RecalcStyleDuration'),
    layoutMs: hudMain('LayoutDuration'),
    scriptMs: hudMain('ScriptDuration'),
    taskMs: hudMain('TaskDuration'),
    frameMs: shareOf(v.hud.frame.p50, v.none.frame.p50),
    marksFrameMs: shareOf(v.hud.frame.p50, v.marks.frame.p50),
    sightFrameMs: shareOf(v.hud.frame.p50, v.sight.frame.p50),
    sightDraws: shareOf(v.hud.sightDraws.p95, 0),
    sightTris: shareOf(v.hud.sightTris.p95, 0),
  };
  row.frameShare = frameShare(row.share.frameMs.delta);
  // what the budget reads
  const hudFrames = C.frameIds.filter((f) => f.variant === 'hud').map((f) => f.id);
  const ws = writeSpread(
    C.muts.filter((m) => m.variant === 'hud'),
    hudFrames,
  );
  const hudSecs = C.dt.filter((x) => x.variant === 'hud').reduce((a, x) => a + x.ms, 0) / 1000;
  row.hudCommits = hudCommits(
    C.commits.filter((c) => c.variant === 'hud'),
    frames.hud,
  );
  row.endless = endless;
  // (the manager's measures, 17 Dec: what the budget's table holds a scene to)
  row.held = {
    name,
    pageCommitsPerFrame: v.hud.commitsPerFrame,
    hudCommitsPerFrame: row.hudCommits.perFrame,
    writesP50: ws.p50,
    writesMax: ws.max,
    idleWritesPerFrame: ws.idlePerFrame,
    layoutsAdded: +Math.max(0, v.hud.perFrame.LayoutCount - v.none.perFrame.LayoutCount).toFixed(3),
    forcedPerFrame: v.hud.trace ? +(v.hud.trace.forced.count / TRACE).toFixed(3) : null,
    recalcsAdded: +Math.max(0, v.hud.perFrame.RecalcStyleCount - v.none.perFrame.RecalcStyleCount).toFixed(3),
    hudLayers: layerRow.hud,
    hudLayerMB: +(layerRow.hudBytes / 1048576).toFixed(2),
    endlessAnimations: endless.length ? Math.max(...endless) : 0,
    sightDraws: v.hud.sightDraws.p95,
    sightTris: v.hud.sightTris.p95,
    radarDrawsPerSecond: hudSecs > 0 ? +(C.radarDraws.filter((x) => x === 'hud').length / hudSecs).toFixed(2) : 0,
    radarDrawsPerFrame: frames.hud ? +(C.radarDraws.filter((x) => x === 'hud').length / frames.hud).toFixed(3) : 0,
    radarFontSets: frames.hud ? +(C.radarFonts.filter((x) => x === 'hud').length / frames.hud).toFixed(3) : 0,
    ms: { hudOf60: row.frameShare.of60, hudOf120: row.frameShare.of120 },
  };
  return row;
}

// ── the run ──
const report = {
  date: new Date().toISOString(),
  quality,
  size: `${screen.width}x${screen.height}`,
  frames: FRAMES,
  block: BLOCK,
  trace: TRACE,
  timing,
  software: !timing,
  scenes: [],
};
let failed = 0;
for (const name of scenes) {
  if (!SETUP[name]) {
    console.log(`no scene ${name} (${ALL.join(', ')})`);
    failed++;
    continue;
  }
  try {
    const row = await measure(name);
    report.scenes.push(row);
    if (row.commitsOnly) {
      const c = row.commitsOnly;
      console.log(`${name}: commits ${c.pagePerFrame}/frame, of them rendering the HUD ${c.hud.perFrame}/frame (${c.hud.by.map(([n, k]) => `${n} ${k}`).join(', ') || 'none'}); roots ${c.all.roots.map(([n, k]) => `${n} ${k}`).join(', ') || 'none'}`);
      await writeFile(join(out, 'hud-cost.json'), JSON.stringify(report, null, 2));
      continue;
    }
    if (row.skipped) {
      console.log(`${name}: skipped, ${row.skipped}`);
      continue;
    }
    const h = row.variants.hud;
    console.log(
      `${name}: commits ${h.commitsPerFrame}/frame, writes ${h.writes.perFrame}/frame (${h.writes.idlePerFrame} change nothing), recalcs ${h.perFrame.RecalcStyleCount}/frame, layouts ${h.perFrame.LayoutCount}/frame, style ${row.share.recalcStyleMs.delta} ms + layout ${row.share.layoutMs.delta} ms + script ${row.share.scriptMs.delta} ms a frame over the HUD away; layers ${row.layers.hud} (${(row.layers.hudBytes / 1048576).toFixed(1)} MB); radar ${row.radar.msPerFrame} ms`,
    );
  } catch (e) {
    failed++;
    report.scenes.push({
      scene: name,
      failed: String(e?.message ?? e).slice(0, 400),
    });
    console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 400)}`);
  }
  await writeFile(join(out, 'hud-cost.json'), JSON.stringify(report, null, 2));
}
await browser.close();
await server?.close();

if (args.check) {
  const table = JSON.parse(await readFile(join(HERE, 'scripts/combat-ui-cost.budget.json'), 'utf8'));
  const over = report.scenes.filter((r) => r.held).flatMap((r) => overBudget(r.held, table, { timing }));
  for (const o of over) console.log(`OVER ${o.scene}: ${o.what} ${o.is} (budget ${o.max})`);
  // each measure beside the design's target, and the gap still to close (the table's `target`: not held yet)
  for (const r of report.scenes.filter((x) => x.held)) {
    const gaps = gapTo(r.held, { ...(table.target ?? {}), ...(table.targets?.[r.scene] ?? {}) });
    console.log(`${r.scene}: ${gaps.map((g) => `${g.what} ${g.is} (target ${g.target}${g.gap ? `, ${g.gap} over` : ''})`).join(' · ')}`);
  }
  if (over.length) failed++;
  else console.log('within the budget');
}
process.exit(failed ? 1 : 0);
