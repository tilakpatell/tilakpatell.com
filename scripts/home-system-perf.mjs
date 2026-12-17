/* global window, document, requestAnimationFrame */
// The home solar system on the universe map, measured: what each frame costs
// and what it sends the graphics chip (draw calls, triangles, textures,
// geometries, shader programs), while the ship sits, flies through the
// system and comes up to the Home station's hangar, at each level asked for;
// and a picture of each phase, so a number has the view it was taken in.
//
//   node scripts/home-system-perf.mjs [--quality low,ultra] [--size 1280x720]
//     [--out <dir>] [--port 5323] [--shots] [--drawn] [--why]
//     [--phases settle,idle,fly,approach,station,outside]
//
// It starts its own Vite. Frame times in software GL (the Linux cloud) are
// SwiftShader's and say only which phase is heavier; the counts are the
// renderer's own and hold on any machine. A row a phase: frames, the frame
// time's p50, p95 and max (ms), frames over 50 ms, and the renderer's counts
// at its end, with the shader programs compiled during it (a program first
// compiled mid-flight is a hitch on a real chip). `report.json` in --out.
//
// The phases: `settle` and `idle` sat on the map; `fly` ahead and round to the
// left; `approach` flown in at the Home station from ten kilometres and stopped
// STOP out (until 17 Dec it flew on into the station, crashed and landed);
// `station` the ship stopped beside the Home station's hangar, nose on it, under
// the station's body (until 17 Dec it was put by the body's middle, already
// landed, so what that phase timed was the Classic page); `outside` no measure,
// a picture: the whole Home station from outside, its hangar hung under it and
// the ship stopped beside the hangar for scale, the map's camera held there and
// the page's HUD hidden (`<level>-outside.png`).
//
// --why says what each stall was: the frames over 50 ms (`row.why`, the longest
// eight and the eight that gained the most, in the order they fell) with when in the phase each fell, what the renderer gained over it
// (programs by name, textures, geometries, the scene's new top-level things),
// the WebGL calls that ran in it and their time (uploads and compiles: a stall
// in a GL call is the chip's or its driver's), where the ship was (the dock's
// phase, its distance to Home in metres) and the main thread's own time in it
// by file and by function, from a CPU profile sampled each millisecond (Vite
// serves the source as written, so a file is the source's; three.js is
// `node_modules/.vite/deps/three…`). In software GL every frame is over 50 ms:
// read what a frame gained, not its time. And `report.hull`, a level's whole
// visit (the phases and between them): every frame that sent textures to the
// chip or changed the Home hull's meshes, with how far the ship was from Home,
// so its build, a step a frame, is seen frame by frame.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const levels = String(args.quality ?? 'low,ultra').split(',');
const [W, H] = String(args.size ?? '1280x720').split('x').map(Number);
const out = resolve(args.out ?? 'lab/home-system-perf');
const port = Number(args.port ?? 5323);
const base = process.env.BASE ?? `http://localhost:${port}`;
const PHASES = ['settle', 'idle', 'fly', 'approach', 'station', 'outside'];
const phases = String(args.phases ?? PHASES.join(',')).split(',');
for (const p of phases) if (!PHASES.includes(p)) throw new Error(`--phases is of ${PHASES.join(', ')}, not ${p}`);
const M = 0.027; // map units a metre (data/hulls.js's MAP_METRE)
const STOP = 2000; // metres from the Home station's middle where `approach` stops

await mkdir(out, { recursive: true });
let vite = null;
if (!process.env.BASE) {
  vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// the WebGL calls a stall is looked into by, each counted and timed in the page (--why): uploads, compiles, links,
// and the reads that wait on them. Draws are not wrapped (thousands a frame).
const GL_TIMED = ['texImage2D', 'texSubImage2D', 'texStorage2D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap', 'bufferData', 'bufferSubData', 'compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'readPixels'];
const GL_WRAP = (names) => {
  const calls = (window.__hspGl = {});
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const n of names) {
      const f = C.prototype[n];
      if (typeof f !== 'function' || f.__hsp) continue;
      const g = function (...a) {
        const t = performance.now();
        try {
          return f.apply(this, a);
        } finally {
          const c = (calls[n] ??= { n: 0, ms: 0 });
          c.n++;
          c.ms += performance.now() - t;
        }
      };
      g.__hsp = true;
      C.prototype[n] = g;
    }
  }
};

// counted in the page: every frame's time, and the renderer's info at a phase's end; with `why`, each frame over
// 50 ms with what came with it
const RECORD = (why) => {
  const r = { frames: [], long: [], why: [], t0: performance.now(), last: performance.now(), on: true };
  // (main-thread stalls: what the page's own code held the frame for, the graphics chip apart)
  try {
    r.obs = new PerformanceObserver((l) => r.on && r.long.push(...l.getEntries().map((e) => Math.round(e.duration))));
    r.obs.observe({ type: 'longtask' });
  } catch {
    /* no long tasks here */
  }
  const d = window.__universeDebug;
  const g = d.renderer;
  const dockPhase = () => {
    try {
      return d.dock?.now?.()?.phase ?? null;
    } catch {
      return null; // (the dock's code not fetched yet)
    }
  };
  const look = () => {
    const s = d.state?.ship;
    const at = d.home?.at('home');
    return {
      programs: (g.info.programs ?? []).map((p) => p.name),
      textures: g.info.memory.textures,
      geometries: g.info.memory.geometries,
      top: d.scene.children.map((o) => o.name || o.type),
      gl: Object.fromEntries(Object.entries(window.__hspGl ?? {}).map(([k, v]) => [k, { ...v }])),
      dock: dockPhase(),
      home: s && at ? Math.round(Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) / 0.027) : null,
    };
  };
  // (against two frames back: which rAF callback runs first in a frame, the scene's or this one, is not ours to say)
  const back = [];
  const more = (a, b) => b.filter((x) => !a.includes(x));
  const step = (t) => {
    const dt = t - r.last;
    r.frames.push(dt);
    if (why) {
      const now = look();
      const was = back[0];
      if (dt > 50 && was && r.frames.length > 1) {
        const gl = Object.entries(now.gl)
          .map(([k, v]) => [k, { n: v.n - (was.gl[k]?.n ?? 0), ms: +(v.ms - (was.gl[k]?.ms ?? 0)).toFixed(1) }])
          .filter(([, v]) => v.n > 0)
          .sort((a, b) => b[1].ms - a[1].ms);
        r.why.push({ at: Math.round(r.last - r.t0), from: r.last, to: t, ms: Math.round(dt), programs: more(was.programs, now.programs), textures: now.textures - was.textures, geometries: now.geometries - was.geometries, added: more(was.top, now.top), gl: Object.fromEntries(gl), dock: now.dock, home: now.home });
      }
      back.push(now);
      if (back.length > 2) back.shift();
    }
    r.last = t;
    if (r.on) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  window.__hsp = r;
};
const COUNTS = () => {
  const g = window.__universeDebug.renderer;
  const i = g.info;
  return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length ?? 0 };
};

// the whole visit's frames that sent textures, compiled programs or changed the Home hull's meshes (two, its mast and the box that
// stands in, until it is built): `report.hull` (--why)
const TRACE = () => {
  const d = window.__universeDebug;
  const g = d.renderer;
  const t = { frames: [], last: performance.now(), t0: performance.now() };
  const meshes = () => {
    let n = 0;
    d.scene.getObjectByName('home-hull-home')?.traverse((o) => (n += o.isMesh ? 1 : 0));
    return n;
  };
  const programs = () => g.info.programs?.length ?? 0;
  let was = { textures: g.info.memory.textures, hull: meshes(), programs: programs() };
  const step = (now) => {
    const is = { textures: g.info.memory.textures, hull: meshes(), programs: programs() };
    if ((is.textures !== was.textures || is.hull !== was.hull || is.programs !== was.programs) && t.frames.length < 200) {
      const s = d.state?.ship;
      const at = d.home?.at('home');
      const made = is.programs > was.programs ? g.info.programs.slice(was.programs).map((x) => ({ name: x.name, key: x.cacheKey })) : undefined;
      t.frames.push({ at: Math.round(now - t.t0), ms: Math.round(now - t.last), textures: is.textures - was.textures, programs: is.programs - was.programs, made, hull: is.hull, home: s && at ? Math.round(Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) / 0.027) : null });
    }
    was = is;
    t.last = now;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  window.__hspTrace = t;
};

// what the frame draws, by the scene's top-level things: meshes that pass the camera's frustum, their triangles
// (instances counted), and those drawn though wholly hidden (opacity 0, or nothing visible under a hidden parent)
const DRAWN = () => {
  const d = window.__universeDebug;
  const { scene, camera, THREE } = d;
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const by = {};
  const seen = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isLine) return;
    if (!seen(o)) return;
    // (named by its named ancestors nearest the scene, two deep: the root group is one Group round everything)
    const names = [];
    for (let p = o; p && p !== scene; p = p.parent) if (p.name) names.unshift(p.name);
    const key = names.slice(0, 2).join('/') || o.type;
    const g = o.geometry;
    const n = g?.index ? g.index.count / 3 : (g?.attributes?.position?.count ?? 0) / 3;
    const k = (by[key] ??= { meshes: 0, inView: 0, tris: 0, culledOff: 0, clear: 0 });
    k.meshes++;
    if (o.frustumCulled === false) k.culledOff++;
    if (!g?.boundingSphere) g?.computeBoundingSphere?.();
    const inView = o.frustumCulled === false || (g?.boundingSphere && frustum.intersectsObject(o));
    if (!inView) return;
    k.inView++;
    k.tris += Math.round(n * (o.isInstancedMesh ? o.count : 1));
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((m) => m && (m.opacity === 0 || m.visible === false))) k.clear++;
  });
  return Object.entries(by)
    .filter(([, v]) => v.inView)
    .sort((a, b) => b[1].tris - a[1].tris)
    .slice(0, 25)
    .map(([name, v]) => ({ name, ...v }));
};

// the Home station's hangar: its hull's own frame (homeHull.js's `hull`, at its door) under the group at the
// station's middle; `fly` the frame the ship flies in (the station's parent's), else the scene's
const HULL = (fly) => {
  const d = window.__universeDebug;
  const own = d.scene.getObjectByName('home-hull-home');
  const hull = own.children.find((c) => c.isGroup);
  const at = hull.getWorldPosition(new d.THREE.Vector3());
  return (fly ? own.parent.parent.worldToLocal(at) : at).toArray();
};
// the Home station in the frame the ship flies in (its station's parent's, which the map turns each frame to keep the
// camera behind the ship): its middle and its hangar's, and its size (map units), read off its hangar's drop: the
// hangar hangs homeBays.js's BAY.drop, 1.55 sizes, under its middle, and its body is about two sizes across (its
// bounds would take in its sign and its antenna)
const PLACE = () => {
  const d = window.__universeDebug;
  const own = d.scene.getObjectByName('home-hull-home');
  const frame = own.parent.parent;
  const at = own.parent.position.clone();
  const hull = frame.worldToLocal(own.children.find((c) => c.isGroup).getWorldPosition(new d.THREE.Vector3()));
  return { at: at.toArray(), hull: hull.toArray(), size: (at.y - hull.y) / 1.55 };
};

const summary = (frames) => {
  const f = [...frames].sort((a, b) => a - b);
  const at = (q) => +(f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0).toFixed(1);
  return { frames: f.length, p50: at(0.5), p95: at(0.95), max: at(1), over50: f.filter((x) => x > 50).length };
};

// a CPU profile's self time in a window of the page's clock (ms), by file and by function (--why); `zero` the
// page's clock as the profile began
const trim = (url) => (url ? url.replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '') : '');
function selfIn(profile, from, to, zero) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const byFile = {};
  const byFn = {};
  let t = zero;
  for (let i = 0; i < profile.samples.length; i++) {
    t += (profile.timeDeltas[i] ?? 0) / 1000;
    if (t < from || t > to) continue;
    const cf = nodes.get(profile.samples[i])?.callFrame ?? {};
    const file = trim(cf.url) || cf.functionName || '(native)';
    const fn = `${trim(cf.url) || '-'}:${cf.functionName || '(anonymous)'}`;
    const dt = (profile.timeDeltas[i + 1] ?? 1000) / 1000;
    byFile[file] = (byFile[file] ?? 0) + dt;
    byFn[fn] = (byFn[fn] ?? 0) + dt;
  }
  const top = (o, k) =>
    Object.entries(o)
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([n, ms]) => ({ n, ms: Math.round(ms) }));
  return { files: top(byFile, 6), functions: top(byFn, 8) };
}

const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor({}) }) });
const report = { size: [W, H], software: !process.env.CHROME, why: Boolean(args.why), rows: [] };
try {
  for (const q of levels) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    // (straight onto the map, as the station shots go: no intro, no tour, the map drawn even in software)
    await ctx.addInitScript(() => {
      const set = (k, v) => window.localStorage.setItem(k, v);
      set('tp-intro', '1');
      set('tp-start', '"universe"');
      set('tp-sound', 'off');
      set('tp-worlds', JSON.stringify('load'));
      set('tp-software', JSON.stringify('on'));
      set('tp-tour', 'skipped');
      set('tp-map3d', 'force');
      set('tp-universe-ship', JSON.stringify('falcon'));
      set('tp-video', JSON.stringify({ v: 1, universeResolution: 'fixed' }));
      window.__tpNoShaderChecks = true;
    });
    if (args.why) await ctx.addInitScript(GL_WRAP, GL_TIMED);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`[${q}] pageerror ${e.message}`));
    const cdp = args.why ? await ctx.newCDPSession(page) : null;
    if (cdp) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    }
    await page.goto(`${base}/?quality=${q}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 }); // (a cold Vite serves its first page slowly)
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.renderer && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 600000 });
    if (args.why) await page.evaluate(TRACE);
    const phase = async (name, act, ms) => {
      if (!phases.includes(name)) return;
      const before = await page.evaluate(COUNTS);
      if (cdp) await cdp.send('Profiler.start');
      const zero = cdp ? await page.evaluate(() => performance.now()) : 0;
      await page.evaluate(RECORD, Boolean(args.why));
      if (act) await act();
      await page.waitForTimeout(ms);
      const { frames, long, why } = await page.evaluate(() => ((window.__hsp.on = false), window.__hsp.obs?.disconnect(), { frames: window.__hsp.frames.slice(1), long: window.__hsp.long, why: window.__hsp.why }));
      const profile = cdp ? (await cdp.send('Profiler.stop')).profile : null;
      const after = await page.evaluate(COUNTS);
      const row = { quality: q, phase: name, ...summary(frames), longest: Math.max(0, ...long), stalls: long.length, stalled: long.reduce((a, b) => a + b, 0), ...after, compiled: after.programs - before.programs };
      if (args.drawn) row.drawn = await page.evaluate(DRAWN);
      if (args.why) {
        if (profile) row.profiled = { samples: profile.samples.length, ms: Math.round((profile.endTime - profile.startTime) / 1000), from: Math.round(zero) };
        // (the eight longest, and the eight that gained the most: in software GL every frame is long)
        const gained = (w) => w.textures + w.programs.length * 4 + w.added.length;
        const longest = [...why].sort((a, b) => b.ms - a.ms).slice(0, 8);
        const most = why.filter((w) => gained(w) > 0 && !longest.includes(w)).sort((a, b) => gained(b) - gained(a)).slice(0, 8);
        row.why = [...longest, ...most]
          .sort((a, b) => a.at - b.at)
          .map(({ from, to, ...w }) => ({ ...w, ...(profile ? selfIn(profile, from, to, zero) : {}) }));
      }
      report.rows.push(row);
      console.log(JSON.stringify(row));
      if (args.shots) await page.screenshot({ path: join(out, `${q}-${name}.png`) });
    };
    await phase('settle', null, 6000);
    await phase('idle', null, 6000);
    await phase(
      'fly',
      async () => {
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(4000);
        await page.keyboard.down('ArrowLeft');
        await page.waitForTimeout(2000);
        await page.keyboard.up('ArrowLeft');
      },
      4000,
    );
    await page.keyboard.up('KeyW');
    // from ten kilometres out, flown in at the Home station (its hull is built from NEAR_BUILD, 60 hull lengths), and
    // stopped STOP out: flown on, it goes into the station's body
    const far = () =>
      page
        .evaluate(() => {
          const d = window.__universeDebug;
          const s = d.state.ship;
          const at = d.home.at('home');
          return s ? Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]) / 0.027 : Infinity;
        })
        .catch(() => 0);
    let stopping = null;
    await phase(
      'approach',
      async () => {
        await page.evaluate(() => {
          const d = window.__universeDebug;
          const at = d.home.at('home');
          const off = (0.027 * 10000) / Math.SQRT2;
          d.teleport(at[0] + off, at[1], at[2] + off, Math.PI / 4, 0);
        });
        await page.keyboard.down('ShiftLeft');
        await page.keyboard.down('KeyW');
        stopping = (async () => {
          for (let i = 0; i < 400 && (await far()) > STOP; i++) await new Promise((r) => setTimeout(r, 30));
          await page.keyboard.up('KeyW');
          await page.keyboard.up('ShiftLeft');
          await page.evaluate(() => {
            const d = window.__universeDebug;
            const s = d.state.ship;
            d.teleport(s.x, s.y, s.z, s.heading, s.pitch ?? 0); // (held where it is, its speed none)
          });
        })();
      },
      12000,
    );
    await stopping;
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    // the ship stopped beside the Home station's hangar, 400 m out from its door on the diagonal at its height, nose
    // on it: under the station's body, clear of it
    await phase(
      'station',
      async () => {
        const hp = await page.evaluate(HULL, true);
        await page.evaluate(
          ({ hp, m }) => {
            const off = (m * 400) / Math.SQRT2;
            window.__universeDebug.teleport(hp[0] + off, hp[1], hp[2] + off, Math.PI / 4, 0); // (heading π/4 noses down (−x, −z): ship.js)
          },
          { hp, m: M },
        );
      },
      10000,
    );
    // the whole Home station from outside: its hangar hung under it, the ship stopped beside the hangar for scale, the
    // camera held where the station's body and its hangar fill most of the frame
    if (phases.includes('outside')) {
      const OUT = [1, 0, 0.35]; // (the side it is seen from, in the frame the ship flies in)
      const hp = await page.evaluate(HULL, true);
      await page.evaluate(
        ({ hp, OUT, m }) => {
          const d = window.__universeDebug;
          const V = d.THREE.Vector3;
          // (the ship beside the hangar on the side it is seen from, 90 m toward the camera, 140 m along, 30 m up, nose
          // along the hangar)
          const out = new V(...OUT).normalize();
          const side = new V(-out.z, 0, out.x);
          const s = new V(...hp).addScaledVector(out, m * 90).addScaledVector(side, m * 140).add(new V(0, m * 30, 0));
          d.teleport(s.x, s.y, s.z, Math.atan2(side.x, side.z), 0);
        },
        { hp, OUT, m: M },
      );
      await page.waitForTimeout(4000); // (the hull built round it: hullSteps.js, a step a frame)
      const where = await page.evaluate(PLACE);
      await page.evaluate(
        ({ where, OUT }) => {
          const d = window.__universeDebug;
          const V = d.THREE.Vector3;
          const { size } = where;
          const top = where.at[1] + 1.15 * size; // (its antenna's tip)
          const low = where.hull[1] - 0.25 * size;
          const mid = new V(where.at[0], (top + low) / 2, where.at[2]);
          const tall = top - low;
          const wide = 2.3 * size;
          const fov = (d.camera.fov * Math.PI) / 180;
          const far = (Math.max(tall, wide / d.camera.aspect) * 0.54) / Math.tan(fov / 2) + size;
          const eye = mid
            .clone()
            .addScaledVector(new V(...OUT).normalize(), far)
            .add(new V(0, tall * 0.08, 0));
          const frame = d.scene.getObjectByName('home-hull-home').parent.parent;
          d.renderer.domElement.dataset.hsp = 'map';
          // (held each frame where the scene is drawn, after the scene has put its camera behind the ship: the eye and
          // the middle from the ship's frame into the world as the map is turned now)
          const was = d.scene.onBeforeRender;
          d.scene.onBeforeRender = function (r, s, cam, ...rest) {
            if (cam === d.camera) {
              window.__hspHeld = (window.__hspHeld ?? 0) + 1;
              frame.updateWorldMatrix(true, false);
              const e = frame.localToWorld(eye.clone());
              cam.position.copy(cam.parent ? cam.parent.worldToLocal(e) : e);
              cam.lookAt(frame.localToWorld(mid.clone()));
              cam.updateMatrixWorld(true);
            }
            return was?.call(this, r, s, cam, ...rest);
          };
          window.__hspEye = { eye: eye.toArray(), mid: mid.toArray(), far, metres: { size: Math.round(size / 0.027), far: Math.round(far / 0.027) } };
        },
        { where, OUT },
      );
      await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas[data-hsp] { visibility: visible !important; }' });
      await page.waitForTimeout(3000);
      const eye = await page.evaluate(() => ({ ...window.__hspEye, held: window.__hspHeld ?? 0 }));
      const row = { quality: q, phase: 'outside', ...(await page.evaluate(COUNTS)), place: { ...where, ...eye } };
      report.rows.push(row);
      console.log(JSON.stringify(row));
      await page.screenshot({ path: join(out, `${q}-outside.png`) });
    }
    if (args.why) (report.hull ??= {})[q] = await page.evaluate(() => window.__hspTrace.frames);
    await ctx.close();
  }
} finally {
  await browser.close();
  if (vite) process.kill(-vite.pid);
}
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`report in ${out}`);
