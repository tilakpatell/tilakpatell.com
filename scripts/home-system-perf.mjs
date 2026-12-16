/* global window, document, requestAnimationFrame */
// The home solar system on the universe map, measured: what each frame costs
// and what it sends the graphics chip (draw calls, triangles, textures,
// geometries, shader programs), while the ship sits, flies through the
// system and comes up to the Home station's hangar, at each level asked for;
// and a picture of each phase, so a number has the view it was taken in.
//
//   node scripts/home-system-perf.mjs [--quality low,ultra] [--size 1280x720]
//     [--out <dir>] [--port 5323] [--shots]
//
// It starts its own Vite. Frame times in software GL (the Linux cloud) are
// SwiftShader's and say only which phase is heavier; the counts are the
// renderer's own and hold on any machine. A row a phase: frames, the frame
// time's p50, p95 and max (ms), frames over 50 ms, and the renderer's counts
// at its end, with the shader programs compiled during it (a program first
// compiled mid-flight is a hitch on a real chip). `report.json` in --out.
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
const out = resolve(args.out ?? process.env.OUT ?? 'lab/home-system-perf'); // (OUT: the desktop proof's folder, scripts/desktop/proof.mjs)
const port = Number(args.port ?? 5323);
const base = process.env.BASE ?? `http://localhost:${port}`;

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

// counted in the page: every frame's time, and the renderer's info at a phase's end
const RECORD = () => {
  const r = { frames: [], long: [], last: performance.now(), on: true };
  // (main-thread stalls: what the page's own code held the frame for, the graphics chip apart)
  try {
    r.obs = new PerformanceObserver((l) => r.on && r.long.push(...l.getEntries().map((e) => Math.round(e.duration))));
    r.obs.observe({ type: 'longtask' });
  } catch {
    /* no long tasks here */
  }
  const step = (t) => {
    r.frames.push(t - r.last);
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

const summary = (frames) => {
  const f = [...frames].sort((a, b) => a - b);
  const at = (q) => +(f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0).toFixed(1);
  return { frames: f.length, p50: at(0.5), p95: at(0.95), max: at(1), over50: f.filter((x) => x > 50).length };
};

const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor({}) }) });
const report = { size: [W, H], software: !process.env.CHROME, rows: [] };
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
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`[${q}] pageerror ${e.message}`));
    await page.goto(`${base}/?quality=${q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.renderer && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 600000 });
    const phase = async (name, act, ms) => {
      const before = await page.evaluate(COUNTS);
      await page.evaluate(RECORD);
      if (act) await act();
      await page.waitForTimeout(ms);
      const { frames, long } = await page.evaluate(() => ((window.__hsp.on = false), window.__hsp.obs?.disconnect(), { frames: window.__hsp.frames.slice(1), long: window.__hsp.long }));
      const after = await page.evaluate(COUNTS);
      const row = { quality: q, phase: name, ...summary(frames), longest: Math.max(0, ...long), stalls: long.length, stalled: long.reduce((a, b) => a + b, 0), ...after, compiled: after.programs - before.programs };
      if (args.drawn) row.drawn = await page.evaluate(DRAWN);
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
    // from ten kilometres out, flown in at the Home station (its hull is built from NEAR_BUILD, 60 hull lengths)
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
      },
      12000,
    );
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    // up to the Home station's hangar, nose on its door, a few hull lengths out
    await phase(
      'station',
      () =>
        page.evaluate(() => {
          const d = window.__universeDebug;
          const at = d.home.at('home');
          // 300 m out on a diagonal, nose on the station's middle
          const off = 0.027 * 300;
          d.teleport(at[0] + off, at[1] + 0.027 * 40, at[2] + off, Math.PI / 4, -0.1); // (headingTo(−off, −off): ship.js, heading 0 noses down −z)
        }),
      10000,
    );
    await ctx.close();
  }
} finally {
  await browser.close();
  if (vite) process.kill(-vite.pid);
}
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`report in ${out}`);
