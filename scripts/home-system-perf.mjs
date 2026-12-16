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
const out = resolve(args.out ?? 'lab/home-system-perf');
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
  const r = { frames: [], last: performance.now(), on: true };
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

const summary = (frames) => {
  const f = [...frames].sort((a, b) => a - b);
  const at = (q) => +(f[Math.min(f.length - 1, Math.floor(q * f.length))] ?? 0).toFixed(1);
  return { frames: f.length, p50: at(0.5), p95: at(0.95), max: at(1), over50: f.filter((x) => x > 50).length };
};

const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: launchArgs({ angle: angleFor({}) }) });
const report = { size: [W, H], software: !process.env.CHROME, rows: [] };
try {
  for (const q of levels) {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    page.on('pageerror', (e) => console.log(`[${q}] pageerror ${e.message}`));
    await page.goto(`${base}/?quality=${q}#/universe`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.renderer && document.querySelector('.universe-map')?.dataset.gl === 'on', null, { timeout: 600000 });
    const phase = async (name, act, ms) => {
      const before = await page.evaluate(COUNTS);
      await page.evaluate(RECORD);
      if (act) await act();
      await page.waitForTimeout(ms);
      const frames = await page.evaluate(() => ((window.__hsp.on = false), window.__hsp.frames.slice(1)));
      const after = await page.evaluate(COUNTS);
      const row = { quality: q, phase: name, ...summary(frames), ...after, compiled: after.programs - before.programs };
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
    // up to the Home station's hangar, nose on its door, a few hull lengths out
    await phase(
      'station',
      () =>
        page.evaluate(() => {
          const d = window.__universeDebug;
          const bay = d.home.bay('home');
          const m = bay?.mouth?.();
          const at = m?.at ?? d.home.at('home');
          const face = m?.face ?? [0, 0, 1];
          const off = 0.027 * 260;
          const p = [0, 1, 2].map((i) => at[i] + face[i] * off);
          d.teleport(p[0], p[1] + 0.027 * 20, p[2], Math.atan2(-face[0], -face[2]), -0.08);
        }),
      10000,
    );
    await page.close();
  }
} finally {
  await browser.close();
  if (vite) process.kill(-vite.pid);
}
await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`report in ${out}`);
