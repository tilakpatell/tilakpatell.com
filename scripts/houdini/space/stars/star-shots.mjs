/* global window */
// Today's stars from six fixed cameras, at the game's own lens, for judging at
// 100% against telescope photographs (the stars builder's brief, step 1).
//
//   node scripts/houdini/space/stars/star-shots.mjs [--url http://127.0.0.1:5173]
//     [--quality ultra] [--size 3840x2160] [--out C:/houdini-space/stars/before]
//     [--shots overview,sun-frame,sun-near,sun-edge,volt,dwarf] [--dwarf E:0,0:n]
//     [--query stars=baked]
//
// The cameras (each star's eye on the line from the star toward the map's
// middle, 0.15 rad over it, so the same each run):
//   overview   the map's own overview pose (poses.js)
//   sun-frame  the Sun's disc two thirds of the frame's height
//   sun-near   the Sun from where its heat starts (starHeat.js's hotEdge, 1.3
//              radii from its middle), as near as a ship flies unburnt, at its middle
//   sun-edge   from the same place, its limb in the middle of the frame
//   volt       Volt, the blue-white deep-space star, two thirds of the frame
//   dwarf      a generated red dwarf (the first class-M system in the start's
//              sector, or --dwarf), two thirds of the frame
//
// Without --url it starts its own dev server and closes it at the end. Writes
// <out>/<shot>.png and shots.json: each frame's time, the star's radius and the
// eye's distance (map units), the lens, the renderer and the errors seen.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { gpuArgs, isSoftware } from '../../../desktop/proof-gpu.mjs';
import { parseArgs } from '../../../lib/args.mjs';
import { findChromium } from '../../../lib/chromium.mjs';
import { hideAround } from '../../../lib/nebula-shots.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const text = (name, or) => (typeof args[name] === 'string' ? args[name] : or);
const tier = text('quality', 'ultra');
const [W, H] = text('size', '3840x2160').split('x').map(Number);
const out = resolve(text('out', 'C:/houdini-space/stars/before'));
const shots = text('shots', 'overview,sun-frame,sun-near,sun-edge,volt,dwarf').split(',').filter(Boolean);
const query = text('query', '');

// (each camera: which star, and how it is framed: `frame` the disc's share of the frame's height,
// `near` the eye's distance in the star's radii, `limb` the limb in the middle rather than the disc)
export const CAMERAS = {
  overview: { pose: 'overview' },
  'sun-frame': { star: 'sun', frame: 2 / 3 },
  'sun-near': { star: 'sun', near: 1.3 },
  'sun-edge': { star: 'sun', near: 1.3, limb: true },
  volt: { star: 'volt', frame: 2 / 3 },
  dwarf: { star: 'dwarf', frame: 2 / 3 },
};

async function serve() {
  const given = text('url', null);
  const { createServer } = await import('vite');
  if (given) {
    const own = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null } });
    return { base: given.replace(/\/$/, ''), stop: () => own.close(), server: own };
  }
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  return { base: `http://127.0.0.1:${server.httpServer.address().port}`, stop: () => server.close(), server };
}

// (a generated red dwarf: the first system of the start's sector whose star is class M)
async function findDwarf(server) {
  const given = text('dwarf', null);
  const { resolvePlace } = await server.ssrLoadModule('/src/components/universe/places/resolve.js');
  const { starOf } = await server.ssrLoadModule('/src/components/expanse/gen/astraSystems.js');
  for (let n = 0; n < 400; n++) {
    const id = given ?? `E:0,0:${n}`;
    const p = resolvePlace(id);
    if (p) {
      const star = starOf(id);
      if (given || star.class === 'M') return { id, at: p.at, star };
    }
    if (given) break;
  }
  return null;
}

// (in the page: the star's middle and radius, in the map's frame, which the held view and teleport take)
const starNow = async ([which, dwarf]) => {
  const d = window.__universeDebug;
  if (which === 'dwarf') {
    const p = d.places.resolve(dwarf.id);
    return p ? { at: p.at, r: dwarf.star.size, id: dwarf.id } : null;
  }
  const { STARS } = await import('/src/components/universe/deep.js');
  const s = STARS.find((x) => x.id === which);
  return s ? { at: [...s.at], r: s.r, id: s.id } : null;
};

// (in the page: hold the camera on a star by a camera's framing; returns what it did)
const aimAt = ([star, cam]) => {
  const d = window.__universeDebug;
  const { THREE, state, camera } = d;
  const c = new THREE.Vector3(...star.at);
  const half = (camera.fov * Math.PI) / 360;
  // (the eye on the line from the star toward the map's middle, a little over it)
  const out = c.clone().negate().setY(0);
  if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
  out.normalize();
  const dir = out.clone().multiplyScalar(Math.cos(0.15)).add(new THREE.Vector3(0, Math.sin(0.15), 0)).normalize();
  // two thirds of the height: the disc's angular radius θ with tan θ = share · tan(half)
  const dist = cam.frame ? star.r / Math.sin(Math.atan(cam.frame * Math.tan(half))) : star.r * cam.near;
  const eye = c.clone().addScaledVector(dir, dist);
  let look = c.clone();
  if (cam.limb) {
    // the limb's tangent point: turned off the middle by asin(r / dist), about the horizontal across the line
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const toMid = c.clone().sub(eye).normalize();
    look = eye.clone().add(toMid.applyAxisAngle(side, Math.asin(star.r / dist)));
  }
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0)));
  const fwd = look.clone().sub(eye).normalize();
  const hold = Math.min(eye.distanceTo(look), 2);
  const target = eye.clone().addScaledVector(fwd, hold);
  const back = eye.clone().addScaledVector(fwd, -40);
  d.teleport(back.x, back.y, back.z);
  state.held = { name: 'stars', view: { target, quat, dist: hold }, t: state.held?.t ?? 0 };
  return { eye: eye.toArray().map((v) => +v.toFixed(2)), dist: +dist.toFixed(2), radii: +(dist / star.r).toFixed(3), fov: camera.fov, discShare: +(Math.tan(Math.asin(Math.min(1, star.r / dist))) / Math.tan(half)).toFixed(3) };
};

async function main() {
  const { base, stop, server } = await serve();
  const exe = findChromium() ?? (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : null);
  if (!exe) throw new Error('no Chromium (set CHROMIUM=)');
  const errors = [];
  const report = { tier, size: [W, H], query, shots: {} };
  const browser = await chromium.launch({ executablePath: exe, args: gpuArgs([], { uncapped: true }) });
  try {
    const dwarf = shots.includes('dwarf') ? await findDwarf(server) : null;
    report.dwarf = dwarf;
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
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 1500)));
    await page.goto(`${base}/?quality=${tier}&calibrate=off${query ? `&${query}` : ''}#/universe`, { waitUntil: 'domcontentloaded', timeout: 1200000 });
    await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
    report.renderer = await page.evaluate(() => {
      const gl = window.__universeDebug.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    });
    if (isSoftware(report.renderer)) console.log(`(drawn in software: ${report.renderer})`);
    await hideAround(page);
    await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
    for (const name of shots) {
      const cam = CAMERAS[name];
      if (!cam) continue;
      let where;
      if (cam.pose) {
        await page.evaluate((p) => window.__universe().pose(p), cam.pose);
        where = { pose: cam.pose };
      } else {
        if (cam.star === 'dwarf' && dwarf && !(await page.evaluate(starNow, [cam.star, dwarf]))) {
          // (the dwarf's sector loaded first: the ship sent near it, then waited for)
          await page.evaluate((at) => window.__universeDebug.teleport(at[0] + 600, at[1] + 200, at[2] + 600), dwarf.at);
          for (let i = 0; i < 120 && !(await page.evaluate(starNow, [cam.star, dwarf])); i++) await page.waitForTimeout(2000);
        }
        const now = await page.evaluate(starNow, [cam.star, dwarf]);
        if (!now) {
          errors.push(`${name}: no star ${cam.star}`);
          continue;
        }
        where = { star: now, ...(await page.evaluate(aimAt, [now, cam])) };
      }
      // (the exposure settles as the star enters the frame: held there, then timed, then shot)
      await page.evaluate(() => window.__universe().frames(40));
      if (!cam.pose) await page.evaluate(aimAt, [where.star, cam]);
      const real = await page.evaluate(async () => {
        const { renderer, post, THREE } = window.__universeDebug;
        if (post) post.sharpness = 1;
        await window.__universe().frames(6);
        const t0 = performance.now();
        await window.__universe().frames(20);
        const ms = (performance.now() - t0) / 20;
        const b = renderer.getDrawingBufferSize(new THREE.Vector2());
        return { ms: Math.round(ms * 10) / 10, buffer: [b.x, b.y], calls: renderer.info.render.calls };
      });
      await page.evaluate(() => window.__universe().frames(2));
      const png = await page.screenshot({ type: 'png', timeout: 600000 });
      const meta = await sharp(png).metadata();
      await mkdir(out, { recursive: true });
      await writeFile(join(out, `${name}.png`), png);
      report.shots[name] = { ...real, picture: [meta.width, meta.height], where };
      console.log(name, JSON.stringify(report.shots[name]));
    }
    await ctx.close();
  } catch (e) {
    errors.push(String(e?.stack ?? e));
  }
  report.errors = [...new Set(errors)].slice(0, 30);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'shots.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
  await stop();
  if (report.errors.length) console.log(`ERRORS ${report.errors.join(' | ').slice(0, 4000)}`);
  process.exit(report.errors.length ? 1 : 0);
}

main();
