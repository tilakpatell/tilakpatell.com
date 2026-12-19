/* global window */
// A generated ringed world shot from fixed cameras set by its ring and its star,
// each camera twice: today's ring and the photoreal one (`?rings=photo`,
// src/components/expanse/scene/ringPhoto.js), so the two are judged from the
// same place, in the game's own light, on the graphics chip.
//
//   node scripts/houdini/space/rings/ring-shots.mjs [--planet E:1,0:164:0] [--size 3840x2160]
//     [--quality ultra] [--shots far,lit,plane,unlit,back,skim] [--only on|off]
//     [--out C:/houdini-space/rings/shots] [--url http://127.0.0.1:5173] [--move 0]
//
// The cameras, from the ring's own frame (its normal n, the star's way s):
//   far    the whole ring, 4.2 outer radii off, 24Â° over the lit face, the star a little behind the eye
//   lit    the lit face nearer, 2.2 outer radii, 32Â° up, across the ring to the planet
//   plane  near the plane, 1.5 outer radii, 3Â° over the lit face
//   unlit  the same as `lit` from under the ring, the face the star doesn't see
//   back   the star behind the planet: the eye on the far side, 10Â° off the plane
//   skim   a few ship lengths over the sheet in the broad middle ring, looking along it
// `--move N` also shoots N frames of the `plane` camera sliding sideways
// (written as <shot>-move-<i>), to look for shimmer.
//
// Writes <out>/<planet>-<shot>-<on|off>.png and shots.json: the frame's time,
// its real size, the renderer and the errors seen.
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
// (an icy ring round a G star's innermost giant, at its star's full light, in the start's own sector;
// find-ringed.mjs lists others with each one's share of its star's light: E:0,0:3:8 is an outer one, at a 25th)
const planet = text('planet', 'E:0,0:93:0');
const tier = text('quality', 'ultra');
const [W, H] = text('size', '3840x2160').split('x').map(Number);
const out = resolve(text('out', 'C:/houdini-space/rings/shots'));
// (on first: its eyes are kept, and the off frames are taken from them)
const sides = args.only === 'on' ? [1] : args.only === 'off' ? [0] : [1, 0];
const shots = text('shots', 'far,lit,plane,unlit,back,skim').split(',').filter(Boolean);
const moves = Number(text('move', '0')) || 0;
const fov = Number(text('fov', '0')) || 0;

// (each camera: how far off, in the ring's outer radii; its height over the plane (rad, + is the lit face);
// its way round from the star's side (rad); and what it looks at: the planet, or a point on the ring)
export const CAMERAS = {
  far: { off: 4.2, up: 0.42, round: 0.55 },
  lit: { off: 2.2, up: 0.56, round: 0.8 },
  plane: { off: 1.5, up: 0.052, round: 0.9 },
  unlit: { off: 2.2, up: -0.56, round: 0.8 },
  back: { off: 3.0, up: 0.17, round: Math.PI - 0.12 },
  skim: { skim: true },
};

async function serve() {
  const given = text('url', null);
  if (given) return { base: given.replace(/\/$/, ''), stop: async () => {} };
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } });
  await server.listen();
  return { base: `http://127.0.0.1:${server.httpServer.address().port}`, stop: () => server.close(), server };
}

// (where the generator puts the planet now, so the ship can be sent there before the page has its sector)
async function whereIs(server, id) {
  let own = null;
  if (!server) {
    const { createServer } = await import('vite');
    own = await createServer({ root: ROOT, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null } });
  }
  try {
    const { resolvePlace } = await (server ?? own).ssrLoadModule('/src/components/universe/places/resolve.js');
    const { lookup } = await (server ?? own).ssrLoadModule('/src/astra/expedition.js');
    const p = resolvePlace(id);
    // (the planet's real radius: Astra's, in Earth radii, that the map's radius was squeezed from)
    const er = p?.src?.row?.address ? lookup(p.src.row.address)?.er : null;
    return { at: p?.at ?? null, km: er ? er * 6371 : null };
  } finally {
    await own?.close();
  }
}

// (in the page: the camera held at `cam` round the planet's ring; returns where it looked, or null while not built)
const aim = ([id, cam, slide, pose]) => {
  const d = window.__universeDebug;
  const { THREE, scene, state } = d;
  const ring = scene.getObjectByName(`ring:${id}`);
  const place = d.places.resolve(id);
  if (!ring || !place) return null;
  const row = place.src.row;
  // (everything in the map's own frame: the held view is turned by the map's yaw as it is drawn, scene.js's applyView)
  let map = ring;
  while (map.parent && map.parent !== scene) map = map.parent;
  map.updateMatrixWorld(true);
  const toMap = map.matrixWorld.clone().invert();
  const turnBack = new THREE.Quaternion().setFromRotationMatrix(toMap);
  const at = ring.getWorldPosition(new THREE.Vector3()).applyMatrix4(toMap);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(ring.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(turnBack).normalize();
  // (the star's way, from the ring's own light: its material's uSun, in the world)
  const sunU = ring.material.uniforms?.uSun?.value;
  const sun = sunU ? sunU.clone().applyQuaternion(turnBack).normalize() : new THREE.Vector3(1, 0, 0);
  // the lit face is the side of the plane the star is on
  const litSide = Math.sign(sun.dot(n)) || 1;
  const N = n.clone().multiplyScalar(litSide);
  // the star's way laid in the plane: the frame's x; y = N Ã— x
  const x = sun.clone().addScaledVector(N, -sun.dot(N));
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).addScaledVector(N, -N.x);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(N, x);
  const outer = row.ringBand.outer;
  let eye;
  let look;
  if (cam.skim) {
    // a little over the sheet at 0.72 of the way out, looking round the ring towards the planet's limb
    const rr = row.ringBand.inner + 0.62 * (outer - row.ringBand.inner);
    const a = 0.9;
    const p = at.clone().addScaledVector(x, Math.cos(a) * rr).addScaledVector(y, Math.sin(a) * rr);
    eye = p.clone().addScaledVector(N, 0.6);
    look = at.clone().addScaledVector(N, row.radius * 0.1);
  } else {
    const dir = x.clone().multiplyScalar(Math.cos(cam.round)).addScaledVector(y, Math.sin(cam.round));
    eye = at.clone().addScaledVector(dir, Math.cos(cam.up) * cam.off * outer).addScaledVector(N, Math.sin(cam.up) * cam.off * outer);
    look = at.clone();
  }
  if (slide) {
    const side = new THREE.Vector3().crossVectors(look.clone().sub(eye), N).normalize();
    eye.addScaledVector(side, slide);
  }
  // (the "off" frame from the "on" frame's very eye, so the moons, the star and the sky are the same and only the ring differs)
  let up = N;
  if (pose) {
    eye = new THREE.Vector3(...pose.eye);
    look = new THREE.Vector3(...pose.look);
    up = new THREE.Vector3(...pose.up);
  }
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, look, up));
  const dist = Math.min(eye.distanceTo(look), 2);
  const target = eye.clone().addScaledVector(look.clone().sub(eye).normalize(), dist);
  // (the ship out of the frame: behind the eye, near enough that the system stays built)
  const back = eye.clone().addScaledVector(look.clone().sub(eye).normalize(), -40);
  d.teleport(back.x, back.y, back.z);
  state.held = { name: 'rings', view: { target, quat, dist }, t: state.held?.t ?? 0 };
  const arr = (v) => v.toArray();
  return {
    photo: Boolean(ring.material.uniforms?.uProfile),
    href: window.location.href,
    n: n.toArray().map((v) => +v.toFixed(3)),
    sun: sun.toArray().map((v) => +v.toFixed(3)),
    sunUp: Math.asin(Math.min(1, Math.abs(sun.dot(n)))),
    outer,
    inner: row.ringBand.inner,
    radius: row.radius,
    pose: { eye: arr(eye), look: arr(look), up: arr(up) },
    frame: { at: arr(at), x: arr(x), y: arr(y) },
  };
};

// (in the page, after a frame: the point on the ring a 100% crop should be centred on, the nearest of the
// dense ring's middle round it that is on screen and not behind the planet, and map units a pixel there)
const cropAt = ([frame, ring, radius, at]) => {
  const d = window.__universeDebug;
  const { THREE, scene, camera } = d;
  let map = scene.getObjectByName(ring);
  while (map.parent && map.parent !== scene) map = map.parent;
  map.updateMatrixWorld(true);
  const V = (a) => new THREE.Vector3(...a);
  const c = V(frame.at);
  const camW = camera.getWorldPosition(new THREE.Vector3());
  const planet = c.clone().applyMatrix4(map.matrixWorld);
  const pc = planet.clone().project(camera);
  const pr = Math.atan(radius / planet.distanceTo(camW)) / ((camera.fov * Math.PI) / 360);
  let best = null;
  for (let i = 0; i < 180; i++) {
    const t = (i / 180) * 2 * Math.PI;
    const w = c.clone().addScaledVector(V(frame.x), Math.cos(t) * at).addScaledVector(V(frame.y), Math.sin(t) * at).applyMatrix4(map.matrixWorld);
    const s = w.clone().project(camera);
    if (Math.abs(s.x) > 0.8 || Math.abs(s.y) > 0.8 || s.z > 1) continue;
    const dist = w.distanceTo(camW);
    // (not where the planet covers it, unless the ring is in front of the planet there)
    const behind = Math.hypot((s.x - pc.x) * camera.aspect, s.y - pc.y) < pr && dist > planet.distanceTo(camW);
    if (behind) continue;
    if (!best || dist < best.dist) best = { x: (s.x + 1) / 2, y: (1 - s.y) / 2, dist };
  }
  if (!best) return null;
  const h = d.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
  return { x: +best.x.toFixed(4), y: +best.y.toFixed(4), unitsPerPx: (2 * best.dist * Math.tan((camera.fov * Math.PI) / 360)) / h };
};

async function main() {
  const { base, stop, server } = await serve();
  const exe = findChromium() ?? (existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe') ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : null);
  if (!exe) throw new Error('no Chromium (set CHROMIUM=)');
  const browser = await chromium.launch({ executablePath: exe, args: gpuArgs([], { uncapped: true }) });
  const errors = [];
  const report = { planet, tier, size: [W, H], shots: {} };
  const poses = new Map(); // shot → the on frame's pose and crop
  const near = await whereIs(server, planet);
  report.radiusKm = near?.km ?? null;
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
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 1500)));
      await page.goto(`${base}/?quality=${tier}&calibrate=off${on ? '&rings=photo' : ''}#/universe`, { waitUntil: 'domcontentloaded', timeout: 1200000 });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 250 });
      report.renderer ??= await page.evaluate(() => {
        const gl = window.__universeDebug.renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      });
      if (isSoftware(report.renderer)) console.log(`(drawn in software: ${report.renderer})`);
      await hideAround(page);
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      // near the planet's sector first, so it loads; then near the planet till its ring is built
      await page.evaluate(
        ([id, at]) => {
          const d = window.__universeDebug;
          if (d.places.resolve(id)) return;
          if (at) d.teleport(at[0] + 600, at[1] + 200, at[2] + 600, 0, 0);
          else {
            const [, cube] = /^E:([-\d,]+)/.exec(id);
            const [sx, sz, sy = 0] = cube.split(',').map(Number);
            d.teleport(sx * 120000, sy * 120000, sz * 120000, 0, 0);
          }
        },
        [planet, near?.at ?? null],
      );
      for (let i = 0; !(await page.evaluate((id) => Boolean(window.__universeDebug.places.resolve(id)), planet)); i++) {
        if (i % 15 === 0) console.log('waiting for the planet', JSON.stringify(await page.evaluate(() => [window.__universeDebug.state.ship.x, window.__universeDebug.state.ship.z].map(Math.round))));
        if (i > 450) throw new Error(`${planet} never resolved in the page`);
        await page.waitForTimeout(2000);
      }
      await page.evaluate((id) => {
        const d = window.__universeDebug;
        const p = d.places.resolve(id);
        const r = p.src.row.ringBand?.outer ?? p.src.row.radius * 3;
        d.teleport(p.at[0] + r * 3, p.at[1] + r, p.at[2] + r * 3);
      }, planet);
      // (what the page holds while it waits: the planet's row, what is built, the rings drawn)
      for (let i = 0; ; i++) {
        const seen = await page.evaluate((id) => {
          const d = window.__universeDebug;
          const p = d.places.resolve(id);
          const rings = [];
          d.scene.traverse((o) => o.name?.startsWith('ring:') && rings.push(o.name));
          const sys = id.split(':').slice(0, 3).join(':');
          return { has: rings.includes(`ring:${id}`), band: p?.src?.row?.ringBand ?? null, at: p?.at, ship: [d.state.ship.x, d.state.ship.y, d.state.ship.z].map(Math.round), built: [...d.expanse.built()].slice(0, 8), sysBuilt: d.expanse.built().has(sys), rings: rings.slice(0, 8) };
        }, planet);
        if (seen.has) break;
        if (i % 10 === 0) console.log('waiting for the ring', JSON.stringify(seen));
        if (i > 120) throw new Error(`no ring:${planet} after 4 minutes: ${JSON.stringify(seen)}`);
        await page.waitForTimeout(2000);
      }
      if (fov) await page.evaluate((f) => ((window.__universeDebug.camera.fov = f), window.__universeDebug.camera.updateProjectionMatrix()), fov);
      for (const name of shots) {
        const cam = CAMERAS[name];
        if (!cam) continue;
        const frames = moves && name === 'plane' ? moves : 0;
        for (let i = -1; i < frames; i++) {
          const slide = i < 0 ? 0 : (i + 1) * 0.08;
          const key = `${name}:${i}`;
          const kept = on ? null : (poses.get(key)?.pose ?? null);
          let where = await page.evaluate(aim, [planet, cam, slide, kept]);
          await page.evaluate(() => window.__universe().frames(8));
          where = await page.evaluate(aim, [planet, cam, slide, kept]);
          // (a server on --url that is another checkout's draws today's ring under the switch: refuse it)
          if (where && Boolean(on) !== where.photo) throw new Error(`${name}: the switch is ${on ? 'on' : 'off'} but the ring drawn is ${where.photo ? 'the photo one' : "today's"}: is ${base} this checkout's server?`);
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
          await page.evaluate(aim, [planet, cam, slide, kept]);
          await page.evaluate(() => window.__universe().frames(2));
          // (the crop on the dense ring's middle, from the on frame's: the same place in both)
          if (on) poses.set(key, { pose: where.pose, crop: await page.evaluate(cropAt, [where.frame, `ring:${planet}`, where.radius, where.inner + 0.55 * (where.outer - where.inner)]) });
          const crop = poses.get(key)?.crop ?? null;
          const kmPerPx = crop && report.radiusKm ? +((crop.unitsPerPx * report.radiusKm) / where.radius).toFixed(2) : null;
          const png = await page.screenshot({ type: 'png', timeout: 600000 });
          const meta = await sharp(png).metadata();
          const file = `${planet.replace(/[^\w]+/g, '_')}-${name}${i < 0 ? '' : `-move-${i}`}-${on ? 'on' : 'off'}`;
          await mkdir(out, { recursive: true });
          await writeFile(join(out, `${file}.png`), png);
          report.shots[file] = { ...real, picture: [meta.width, meta.height], crop, kmPerPx, where };
          console.log(file, JSON.stringify(report.shots[file]));
        }
      }
      await ctx.close();
    }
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

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
