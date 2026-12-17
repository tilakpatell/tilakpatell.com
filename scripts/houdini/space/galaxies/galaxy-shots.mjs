/* global window, innerWidth, innerHeight */
// The far galaxies in the game: one galaxy of each type on the universe map's sky, shot from three distances, as
// they are today and with the baked family (`?galaxies=baked`, src/components/universe/sky/bakedGalaxies.js), so a
// bake is judged where a visitor sees it, in the game's own light, never from an offline preview.
//
//   node scripts/houdini/space/galaxies/galaxy-shots.mjs [--views spiral,barred,edge,elliptical]
//     [--at far,mid,close] [--size 3840x2160] [--quality ultra] [--only on|off] [--exposure 1.6]
//     [--atlases C:/houdini-space/galaxies/publish] [--out C:/houdini-space/galaxies/shots] [--url http://127.0.0.1:5173]
//
// The atlases are copied from --atlases into public/houdini-space/galaxies/ (gitignored) when given. The galaxies
// are the universe's own (src/lib/space/galaxies.js), found round the `galaxy-near` pose: the nearest of each kind
// the view asks for, the eye put `at` of its radii off its middle, tilted from its axis as the view says (face on
// is 0 degrees). Writes <out>/<view>-<at>-<on|off>.png, a 1024-pixel 100% crop round the galaxy's middle beside it
// (-crop.png), and shots.json: each frame's time, its real size, the galaxy, its size on the screen.
// On the desktop it draws on the graphics chip (scripts/desktop/proof-gpu.mjs's flags); elsewhere pass --chromium.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { gpuArgs, isSoftware } from '../../../desktop/proof-gpu.mjs';
import { parseArgs } from '../../../lib/args.mjs';
import { hideAround } from '../../../lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (name, or) => (typeof args[name] === 'string' ? args[name] : or);
const tier = text('quality', 'ultra');
const [W, H] = text('size', '3840x2160').split('x').map(Number);
const out = resolve(ROOT, text('out', 'C:/houdini-space/galaxies/shots'));
const exposure = args.exposure ? Number(args.exposure) : null;
const sides = args.only === 'on' ? [1] : args.only === 'off' ? [0] : [0, 1];
// a view: the sky kind, which of that kind (0 the nearest), and the eye's tilt off the galaxy's axis (degrees)
const VIEWS = {
  spiral: { kind: 'spiral', nth: 0, tilt: 25 },
  barred: { kind: 'barred', nth: 0, tilt: 20 },
  edge: { kind: 'ring', nth: 0, tilt: 84 },
  'edge-spiral': { kind: 'spiral', nth: 1, tilt: 88 },
  elliptical: { kind: 'elliptical', nth: 0, tilt: 50 },
};
// how far off (the galaxy's radii)
const AT = { far: 30, mid: 8, close: 2.5 };
const views = text('views', 'spiral,barred,edge,elliptical').split(',').filter((v) => VIEWS[v]);
const ats = text('at', 'far,mid,close').split(',').filter((a) => AT[a]);

async function copyAtlases() {
  const from = text('atlases', null);
  if (!from) return;
  const dir = join(ROOT, 'public/houdini-space/galaxies');
  await mkdir(dir, { recursive: true });
  for (const f of (await readdir(from)).filter((n) => /^(atlas-[ab]-\d+\.webp|meta\.json)$/.test(n))) await copyFile(join(from, f), join(dir, f));
}

async function serve() {
  const given = text('url', null);
  if (given) return { base: given.replace(/\/$/, ''), stop: () => {} };
  const port = await new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  const child = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 240; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) return { base, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error('the dev server did not come up');
}

async function browserPath() {
  if (args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM) return args.chromium || process.env.PROOF_CHROME || process.env.CHROMIUM;
  const roots = [join(homedir(), 'AppData/Local/ms-playwright'), '/opt/pw-browsers'];
  for (const root of roots) {
    for (const n of (await readdir(root).catch(() => [])).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()) {
      const exe = ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome'].map((p) => join(root, n, p)).find(existsSync);
      if (exe) return exe;
    }
  }
  throw new Error('no Chromium (pass --chromium)');
}

// puts the eye on a view of its galaxy, `k` of its radii off; → the galaxy, and where its middle is on the screen
const aimAt = ([view, k]) =>
  (async () => {
    const { state, camera, THREE } = window.__universeDebug;
    const { galaxiesNear } = await import('/src/lib/space/galaxies.js');
    const home = window.__galaxyShotHome;
    const g = galaxiesNear(home, { most: Infinity }).filter((r) => r.kind === view.kind)[view.nth];
    if (!g) throw new Error(`no ${view.kind} galaxy near the pose`);
    const axis = new THREE.Vector3(...g.axis).normalize();
    const side = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const tilt = (view.tilt * Math.PI) / 180;
    const way = axis.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.sin(tilt)).normalize();
    const at = new THREE.Vector3(...g.at);
    const from = at.clone().addScaledVector(way, g.reach * k);
    const v = state.held.view;
    const look = at.clone().sub(from).normalize();
    const up = Math.abs(look.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    v.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(from, at, up));
    v.target.copy(from).addScaledVector(look, v.dist);
    await window.__universe().frames(4);
    // (the map draws relative to the eye, so a world point is not projected: the eye looks straight at the galaxy,
    // its middle is the frame's, and its radius on the screen is the angle it is drawn at, sky/galaxies.js's)
    const { galaxyDrawn } = await import('/src/components/universe/sky/galaxies.js');
    const drawn = galaxyDrawn(Math.atan2(g.reach, g.reach * k));
    const half = (camera.fov * Math.PI) / 360;
    return { id: g.id, name: g.name, kind: g.kind, reach: g.reach, k, centre: [innerWidth / 2, innerHeight / 2], radiusPx: Math.round((Math.tan(drawn) / Math.tan(half)) * (innerHeight / 2)) };
  })();

const material = () => {
  let m = null;
  window.__universeDebug.scene.traverse((o) => {
    if (o.material?.name === 'sky.galaxies') m = o.material;
  });
  return m;
};

await copyAtlases();
const { base, stop } = await serve();
const browser = await chromium.launch({ executablePath: await browserPath(), args: gpuArgs([], { uncapped: true }) });
const errors = [];
const report = { tier, size: [W, H], exposure, shots: {} };
try {
  for (const on of sides) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript((q) => {
      window.localStorage.setItem('tp-intro', '1');
      window.localStorage.setItem('tp-start', '"universe"');
      window.localStorage.setItem('tp-quality', q);
      window.localStorage.setItem('tp-universe-ship', '"falcon"');
      window.__tpKeepFrames = true;
    }, tier);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message ?? e)));
    page.on('console', (m) => m.type() === 'error' && /shader|program|GLSL|WebGL|galax/i.test(m.text()) && errors.push(m.text().slice(0, 3000)));
    page.on('console', (m) => m.type() === 'warning' && /galaxies/.test(m.text()) && errors.push(m.text()));
    await page.goto(`${base}/?quality=${tier}&calibrate=off${on ? '&galaxies=baked' : ''}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
    await page.waitForFunction(() => window.__universeDebug.renderer.domElement.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
    report.renderer ??= await page.evaluate(() => {
      const gl = window.__universeDebug.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    });
    if (isSoftware(report.renderer)) console.log(`(drawn in software: ${report.renderer})`);
    await page.waitForTimeout(2000);
    await hideAround(page);
    await page.evaluate(() => window.__universe().pose('galaxy-near'));
    await page.evaluate(() => {
      const s = window.__universe().ship;
      window.__galaxyShotHome = [s.x, s.y, s.z];
      window.__universeDebug.post?.grain?.(0);
    });
    await page.evaluate(`window.__galaxyMaterial = ${material}`);
    const mode = await page.evaluate(() => (window.__galaxyMaterial()?.uniforms.bakedA ? 'baked' : 'off'));
    if (mode !== (on ? 'baked' : 'off')) throw new Error(`the page drew the galaxies ${mode}, asked ${on ? 'baked' : 'off'}`);
    if (on) {
      await page.waitForFunction(() => window.__galaxyMaterial().uniforms.uBakedReady.value === 1, null, { timeout: 300000, polling: 1000 });
      if (exposure) await page.evaluate((x) => (window.__galaxyMaterial().uniforms.uBakedExposure.value = x), exposure);
    }
    for (const name of views) {
      for (const at of ats) {
        const g = await page.evaluate(aimAt, [VIEWS[name], AT[at]]);
        const real = await page.evaluate(async () => {
          const { renderer, post, THREE } = window.__universeDebug;
          if (post) post.sharpness = 1; // (the pace softens a slow frame: a picture is drawn at the screen's own pixels)
          await window.__universe().frames(8);
          const t0 = performance.now();
          await window.__universe().frames(20);
          const ms = (performance.now() - t0) / 20;
          const b = renderer.getDrawingBufferSize(new THREE.Vector2());
          return { ms: Math.round(ms * 10) / 10, buffer: [b.x, b.y], scene: post?.target ? [post.target.width, post.target.height] : [b.x, b.y] };
        });
        const png = await page.screenshot({ type: 'png', timeout: 600000 });
        const meta = await sharp(png).metadata();
        if (meta.width < W || meta.height < H || real.buffer[0] < W || real.scene[0] < W) throw new Error(`${name}-${at}: the frame is ${real.buffer}, its scene ${real.scene} and the picture ${meta.width} × ${meta.height}, under ${W} × ${H}`);
        const file = `${name}-${at}-${on ? 'on' : 'off'}`;
        await mkdir(out, { recursive: true });
        await writeFile(join(out, `${file}.png`), png);
        const c = Math.min(1024, W, H);
        const left = Math.round(Math.min(Math.max(g.centre[0] - c / 2, 0), W - c));
        const top = Math.round(Math.min(Math.max(g.centre[1] - c / 2, 0), H - c));
        await sharp(png).extract({ left, top, width: c, height: c }).toFile(join(out, `${file}-crop.png`));
        report.shots[file] = { ...real, galaxy: g };
        console.log(file, JSON.stringify(report.shots[file]));
      }
    }
    await ctx.close();
  }
} catch (e) {
  errors.push(String(e?.stack ?? e));
}
report.errors = errors;
await mkdir(out, { recursive: true });
await writeFile(join(out, 'shots.json'), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();
stop();
if (errors.length) console.log(`FAIL ${errors.join(' | ').slice(0, 4000)}`);
process.exit(errors.length ? 1 : 0);
