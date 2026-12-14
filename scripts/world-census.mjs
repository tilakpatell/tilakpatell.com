/* global window, document, HTMLCanvasElement */
// What a world holds while it is up, and what it leaves behind: the census
// of a route on the built site. scripts/perf-probe.mjs times frames and
// scripts/payload-check.mjs weighs a download; neither says whether a world
// lets go of its WebGL contexts, its frame loops, its DOM and its listeners
// when the visitor leaves, or whether it goes on drawing under its own menu.
//
//   npm run build
//   node scripts/world-census.mjs [--view desktop|tablet] [--quality low|mid|high|ultra]
//     [--settle 10] [--visits 2] [--leave /home] [--out lab/census/<name>.json] [--url http://127.0.0.1:4173]
//     [--ship xwing|none] [--menu Escape|m] [--graph on] /hogwarts /scranton …
//
// It serves dist/ with `vite preview` unless --url names a server. For each
// route, as a returning visitor: the Classic page (the floor everything is
// read against), into the world and --settle seconds in it, Esc pressed and
// the draws read under whatever came up, back to the Classic page, in again
// and out again (--menu names another key for the menu: m, with --ship none,
// is the universe map's nav map over a map that is not frozen under it, its
// still up: pages/Universe.jsx's `covered`). At each stop one row: frames a second, requestAnimationFrame
// callbacks a frame, draw calls a frame, WebGL contexts made so far and
// still live (attached to the page, and drawing), the JS heap after a forced
// collection, the page's listeners and DOM nodes, and the megabytes fetched
// since the last stop. A world that leaks is one whose `left 2` row is over
// its `left 1`: contexts still live, nodes and listeners climbing.
//
// Headless Chromium draws in software here, so the frames a second are this
// machine's and the site is at its `low` level unless --quality says; the
// counts and the bytes are everyone's. --view tablet is a 1024 × 768 touch
// screen at a pixel ratio of 2: phones never enter the Universe
// (docs/health/RULES.md, "Device support"), so there is no phone view.
//
// --graph on (lane FL6's census of the living figures,
// docs/superpowers/plans/2026-12-14-engine-floor-laneFL6-figures.md): the
// site from the dev server instead of dist/ (its hook, lib/three/animator.js's
// window.__tpFigures, is in development only), and on the first visit in, the
// live animators and each scene that holds them (lib/three/gpuFigures/
// census.js: objects, the visible, skinned meshes, bones, the figures' own
// bones), and a CPU profile of 5 s summed by function: the main thread's
// script, the graph's walk (three's matrix updates), the mixers (three's
// animation system) and animator.js's own work.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { angleFor, findChromium, launchArgs } from "./lib/chromium.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const argv = process.argv.slice(2);
const opt = {
  view: "desktop",
  settle: 10,
  out: null,
  leave: "/home",
  quality: null,
  url: null,
  visits: 2,
  ship: "xwing",
  menu: "Escape",
  graph: null,
};
const routes = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) opt[argv[i].slice(2)] = argv[++i];
  else routes.push(argv[i]);
}
if (!routes.length)
  throw new Error("name a route: node scripts/world-census.mjs /hogwarts");

// ── the server: vite preview of dist/, as payload-check.mjs starts it ──
let server = null;
let base = opt.url ? opt.url.replace(/\/$/, "") : null;
const dev = opt.graph === "on";
if (!base) {
  if (!dev && !existsSync(join(ROOT, "dist/index.html")))
    throw new Error("no dist/ to serve: npm run build first");
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(
    dirname(createRequire(import.meta.url).resolve("vite/package.json")),
    "bin/vite.js",
  );
  server = spawn(
    process.execPath,
    [
      vite,
      ...(dev ? [] : ["preview"]),
      "--port",
      String(port),
      "--strictPort",
      "--host",
      "127.0.0.1",
    ],
    { cwd: ROOT, stdio: "ignore" },
  );
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > (dev ? 120000 : 30000)) {
      server.kill();
      throw new Error(`vite ${dev ? "" : "preview "}never answered`);
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

const VIEWS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  tablet: {
    viewport: { width: 1024, height: 768 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    userAgent:
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  },
};
if (!VIEWS[opt.view]) throw new Error(`no view ${opt.view} (desktop, tablet)`);

// ── what is counted in the page ──
function inPage() {
  const S = (window.__census = {
    ctxs: [],
    rafCalls: 0,
    draws: 0,
    frames: 0,
    perCtx: new Map(),
    long: [],
    created: 0,
  });
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...a) {
    const had = this.__c;
    const ctx = getContext.call(this, type, ...a);
    if (ctx && /webgl/.test(type) && !had) {
      this.__c = true;
      S.created++;
      S.ctxs.push({
        canvas: new WeakRef(this),
        gl: new WeakRef(ctx),
        type,
        at: Math.round(performance.now()),
      });
    }
    return ctx;
  };
  for (const P of [
    window.WebGL2RenderingContext?.prototype,
    window.WebGLRenderingContext?.prototype,
  ]) {
    if (!P) continue;
    for (const name of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
      "drawRangeElements",
    ]) {
      const f = P[name];
      if (!f) continue;
      P[name] = function (...a) {
        S.draws++;
        S.perCtx.set(this, (S.perCtx.get(this) ?? 0) + 1);
        return f.apply(this, a);
      };
    }
  }
  // every rAF callback counted; a frame is one tick of our own rAF
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      S.rafCalls++;
      return cb(t);
    });
  const tick = () => {
    S.frames++;
    raf(tick);
  };
  raf(tick);
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        S.long.push([
          Math.round(e.startTime),
          Math.round(e.duration),
          Math.round(e.blockingDuration ?? 0),
          (e.scripts ?? [])
            .slice(0, 3)
            .map(
              (s) =>
                `${s.sourceFunctionName || s.invoker || "?"}@${(s.sourceURL || "").split("/").pop()}:${Math.round(s.duration)}`,
            )
            .join(" "),
        ]);
    }).observe({ type: "long-animation-frame", buffered: true });
  } catch {
    /* no LoAF */
  }
  S.sample = async (ms) => {
    const a = { raf: S.rafCalls, draws: S.draws, frames: S.frames };
    S.perCtx = new Map();
    await new Promise((r) => setTimeout(r, ms));
    const frames = Math.max(1, S.frames - a.frames);
    const live = S.ctxs.filter((c) => {
      const gl = c.gl.deref();
      const cv = c.canvas.deref();
      return gl && cv && !gl.isContextLost();
    });
    return {
      frames,
      fps: Math.round((frames / ms) * 1000),
      rafPerFrame: Math.round(((S.rafCalls - a.raf) / frames) * 10) / 10,
      drawsPerFrame: Math.round((S.draws - a.draws) / frames),
      ctxMade: S.created,
      ctxLive: live.length,
      ctxAttached: live.filter((c) => c.canvas.deref().isConnected).length,
      ctxDrawing: S.perCtx.size,
      canvases: live.map((c) => {
        const cv = c.canvas.deref();
        return `${cv.width}x${cv.height}${cv.isConnected ? "" : " detached"}${S.perCtx.has(c.gl.deref()) ? ` ${Math.round(S.perCtx.get(c.gl.deref()) / frames)}d/f` : " idle"} .${(cv.className || cv.parentElement?.className || "").toString().split(" ")[0]}`;
      }),
    };
  };
}

const exe = findChromium();
if (!exe) throw new Error("no Chromium (set CHROMIUM=/path/to/chrome)");
const browser = await chromium.launch({
  executablePath: exe,
  args: [
    ...launchArgs({ angle: angleFor() }),
    "--js-flags=--expose-gc",
    "--enable-precise-memory-info",
  ],
});
const out = {};
for (const route of routes) {
  const ctx = await browser.newContext(VIEWS[opt.view]);
  ctx.setDefaultNavigationTimeout(120000);
  await ctx.addInitScript(([level, ship]) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    if (level) set("tp-quality", level);
    set("tp-intro", "1");
    set("tp-start", '"universe"');
    set("tp-sound", "off");
    set("tp-worlds", JSON.stringify("load"));
    set("tp-software", JSON.stringify("on"));
    set("tp-tour", "skipped");
    if (ship !== "none") set("tp-universe-ship", JSON.stringify(ship));
    window.sessionStorage.setItem("tp-galaxy-intro", "1");
    window.sessionStorage.setItem("tp-me-opening", "1");
    set("tp-map3d", "force");
  }, [opt.quality, opt.ship]);
  await ctx.addInitScript(inPage);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  const reqs = new Map();
  let wire = [];
  cdp.on("Network.requestWillBeSent", (e) =>
    reqs.set(e.requestId, { url: e.request.url, type: e.type }),
  );
  cdp.on("Network.loadingFinished", (e) => {
    const r = reqs.get(e.requestId);
    if (r) wire.push({ url: r.url, type: r.type, bytes: e.encodedDataLength });
  });
  const kind = (u) => {
    const m = u.split("?")[0].match(/\.([a-z0-9]+)$/i);
    const x = m ? m[1].toLowerCase() : "other";
    return ["js", "mjs"].includes(x)
      ? "js"
      : ["glb", "gltf", "bin"].includes(x)
        ? "glb"
        : ["webp", "png", "jpg", "jpeg", "avif", "ktx2", "hdr", "exr"].includes(
              x,
            )
          ? "img"
          : ["mp3", "ogg", "wav", "m4a", "mp4", "webm"].includes(x)
            ? "media"
            : ["wasm"].includes(x)
              ? "wasm"
              : ["json"].includes(x)
                ? "json"
                : ["css", "woff2", "html"].includes(x)
                  ? "shell"
                  : "other";
  };
  const bytes = () => {
    const by = {};
    let total = 0;
    for (const w of wire) {
      by[kind(w.url)] = (by[kind(w.url)] ?? 0) + w.bytes;
      total += w.bytes;
    }
    const top = [...wire]
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 8)
      .map(
        (w) =>
          `${w.url.replace(base, "").slice(0, 70)} ${(w.bytes / 1e6).toFixed(2)}MB`,
      );
    const r = {
      totalMB: +(total / 1e6).toFixed(2),
      n: wire.length,
      by: Object.fromEntries(
        Object.entries(by).map(([k, v]) => [k, +(v / 1e6).toFixed(2)]),
      ),
      top,
    };
    wire = [];
    return r;
  };
  const mem = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    await page.waitForTimeout(300);
    await cdp.send("HeapProfiler.collectGarbage");
    const { metrics } = await cdp.send("Performance.getMetrics");
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
    return {
      heapMB: Math.round(m.JSHeapUsedSize / 1048576),
      listeners: m.JSEventListeners,
      nodes: m.Nodes,
    };
  };
  const settle = Number(opt.settle) * 1000;
  const snap = async (label) => {
    const s = await page.evaluate((ms) => window.__census.sample(ms), 3000);
    return { label, ...s, ...(await mem()), fetched: bytes() };
  };
  // (--graph on: the figures and the scenes that hold them, and where 5 s of
  // the main thread goes)
  const WALK = /^(updateMatrixWorld|updateWorldMatrix|updateMatrix|compose|multiplyMatrices|premultiply|multiply|traverse|traverseVisible|decompose)$/;
  const MIXER = /^(update|_update|_updateWeight|_updateTimeScale|_updateTime|accumulate|accumulateAdditive|apply|evaluate|interpolate_|_select|_slerp|_slerpAdditive|_lerp|_lerpAdditive|slerpFlat|multiplyQuaternionsFlat|setValue_.*|getValue_.*|_setAdditiveIdentity.*|_activateAction|_lendBinding|_lendAction)$/;
  const graph = async () => {
    const figures = await page.evaluate(() => window.__tpFigures?.() ?? null).catch((e) => ({ error: String(e).slice(0, 120) }));
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
    const m0 = await cdp.send("Performance.getMetrics");
    const f0 = await page.evaluate(() => window.__census.frames);
    await cdp.send("Profiler.start");
    await page.waitForTimeout(5000);
    const { profile } = await cdp.send("Profiler.stop");
    const m1 = await cdp.send("Performance.getMetrics");
    const frames = Math.max(1, (await page.evaluate(() => window.__census.frames)) - f0);
    const metric = (m, k) => m.metrics.find((x) => x.name === k)?.value ?? 0;
    const self = new Map();
    const byId = new Map(profile.nodes.map((nd) => [nd.id, nd]));
    for (let i = 0; i < profile.samples.length; i++) {
      const nd = byId.get(profile.samples[i]);
      const { functionName, url } = nd.callFrame;
      const key = `${functionName || "(anonymous)"}@${(url || "").split("/").pop().split("?")[0]}`;
      self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    }
    const sum = (test) => [...self].filter(([k]) => test(k)).reduce((a, [, v]) => a + v, 0);
    const three = (k) => /@(three[^@]*|chunk-[^@]*)\.js$/.test(k);
    const name = (k) => k.split("@")[0];
    const ms = (v) => Math.round(v);
    return {
      figures,
      frames,
      scriptMs: ms((metric(m1, "ScriptDuration") - metric(m0, "ScriptDuration")) * 1000),
      walkMs: ms(sum((k) => three(k) && WALK.test(name(k)))),
      mixerMs: ms(sum((k) => three(k) && MIXER.test(name(k)))),
      animatorMs: ms(sum((k) => /@animator\.js$/.test(k))),
      top: [...self].filter(([k]) => !/^\((idle|program|garbage collector|root)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${ms(v)}`),
    };
  };
  const rows = [];
  const go = async (hash) => {
    await page.evaluate((h) => (window.location.hash = h), hash);
  };
  try {
    // 0: the Classic page first, for the floor everything is compared with
    await page.goto(`${base}/#${opt.leave}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(6000);
    rows.push(await snap("classic"));
    // (--visits: in and out that many times; a heap that climbs past the second is a leak)
    for (let n = 1; n <= Number(opt.visits); n++) {
      await go(route);
      const t = Date.now();
      await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll("canvas")].some(
              (c) => c.width > 300 && c.height > 200,
            ),
          null,
          { timeout: 120000 },
        )
        .catch(() => {});
      await page
        .waitForLoadState("networkidle", { timeout: 60000 })
        .catch(() => {});
      // (and the world up: until then the runtime is still making it and
      // walking its quality levels behind the loading veil, a dozen draws a
      // level timed one by one, whatever is open over it. In software that
      // outlasts --settle, and the draws read under Esc were the walk's, not
      // the world's: what a world on its way shows is jumps/wayCover.js's)
      await page
        .waitForFunction(
          () =>
            !document.querySelector(
              'main [data-gl="loading"], main [data-fresh], main .loading-veil:not(.is-done)',
            ),
          null,
          { timeout: 120000 },
        )
        .catch(() => {});
      await page.waitForTimeout(settle);
      const s = await snap(`in ${n}`);
      s.upS = Math.round((Date.now() - t) / 100) / 10;
      if (dev && n === 1) s.graph = await graph();
      if (n === 1) {
        // with the world's menu open (Escape), is the scene still drawn?
        await page.keyboard.press(opt.menu);
        await page.waitForTimeout(1500);
        const m = await page.evaluate((ms) => window.__census.sample(ms), 2000);
        s.menu = {
          drawsPerFrame: m.drawsPerFrame,
          rafPerFrame: m.rafPerFrame,
          dialog: await page.evaluate(
            () =>
              !!document.querySelector(
                "[role=dialog], .hud-menu-sheet, dialog[open]",
              ),
          ),
        };
        await page.keyboard.press(opt.menu);
        await page.waitForTimeout(500);
      }
      rows.push(s);
      await go(opt.leave);
      await page.waitForTimeout(7000);
      rows.push(await snap(`left ${n}`));
    }
  } catch (e) {
    rows.push({ label: "failed", error: String(e).split("\n")[0] });
  }
  const long = await page.evaluate(() => window.__census.long).catch(() => []);
  out[route] = {
    rows,
    errors: errors.slice(0, 5),
    long: long.filter((l) => l[1] > 200).slice(0, 40),
  };
  const f = (r) =>
    `${(r.label ?? "").padEnd(8)} fps ${String(r.fps).padStart(3)} raf/f ${String(r.rafPerFrame).padStart(4)} draws/f ${String(r.drawsPerFrame).padStart(5)} ctx made ${r.ctxMade} live ${r.ctxLive} attached ${r.ctxAttached} drawing ${r.ctxDrawing} heap ${r.heapMB}MB listeners ${r.listeners} nodes ${r.nodes} fetched ${r.fetched?.totalMB}MB/${r.fetched?.n}${r.menu ? ` | menu: draws/f ${r.menu.drawsPerFrame} dialog ${r.menu.dialog}` : ""}${r.upS ? ` up ${r.upS}s` : ""}`;
  console.log(`\n== ${route} (${opt.view})`);
  for (const r of rows) console.log(r.error ? `failed ${r.error}` : f(r));
  const last = rows.filter((r) => r.label?.startsWith("left")).pop();
  if (last?.canvases?.length)
    console.log(`  still live after leaving: ${last.canvases.join(" | ")}`);
  const first = rows.find((r) => r.label === "in 1");
  if (first)
    console.log(
      `  in: ${first.canvases.join(" | ")}\n  fetched by kind ${JSON.stringify(first.fetched.by)}\n  top: ${first.fetched.top.join("; ")}`,
    );
  const g = first?.graph;
  if (g) {
    const sc = g.figures?.scenes ?? [];
    console.log(`  graph: ${g.figures?.animators ?? "?"} animators; ${sc.map((x) => `${x.type} ${x.objects} objects (${x.visible} visible), ${x.skinned} skinned, ${x.bones} bones, ${x.figures} figures with ${x.figureBones} bones`).join("; ") || "no figures"}`);
    console.log(`  main thread over 5 s (${g.frames} frames): script ${g.scriptMs} ms, the graph's walk ${g.walkMs}, the mixers ${g.mixerMs}, animator.js ${g.animatorMs}; a frame ${(g.scriptMs / g.frames).toFixed(1)} ms`);
    console.log(`  top: ${g.top.join("; ")}`);
  }
  if (errors.length) console.log(`  errors: ${errors.slice(0, 3).join(" | ")}`);
  await ctx.close();
}
if (opt.out) {
  mkdirSync(dirname(opt.out), { recursive: true });
  writeFileSync(
    opt.out,
    JSON.stringify(
      { view: opt.view, quality: opt.quality ?? "auto", routes: out },
      null,
      1,
    ),
  );
}
await browser.close();
server?.kill();
