/* global window */
// The Star Destroyer's hull on the universe map, measured: held views of the
// flown ship (in sun, in its own shadow, against the sun, from the side, from
// below, close on the plates and on the engines), each shot with the hull
// drawn and with it hidden, so the pixels that changed are the hull's. Over
// those pixels: the luminance histogram, the share clipped white and crushed
// black, the lit plate against the trench (the 90th centile over the 10th, in
// linear light), the saturation. Beside them, what the mounted materials
// resolve to and what lights them.
//
//   node scripts/destroyer-hull-measure.mjs [--quality ultra] [--out <dir>] [--views sun,shadow] [--check]
//     PORT (5173): the dev server's (npx vite --port 5173)
//     --surface off: the hull's paint as the file has it (lib/three/hullSurface.js's layer switched off), for the old picture
//     --check: exit 1 when a sunlit view clips more than CLIP of its hull pixels
//
// Software GL draws the same shaders as a chip, slower: the numbers are the
// picture's, the frame times are not.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { hullStats, CLIP } from './lib/hull-stats.mjs';

const args = parseArgs(process.argv.slice(2));
const quality = args.quality ?? 'ultra';
const out = args.out ?? process.env.OUT ?? 'destroyer-outside'; // (OUT: where the desktop's proof collects a script's pictures)
const W = Number(process.env.W ?? 1280);
const H = Number(process.env.H ?? 720);
mkdirSync(out, { recursive: true });

// A view is where the eye stands, in ship lengths, in a frame of the ship and
// its star: `sun` towards the star, `up` the ship's up, `side` across both.
// `at` is where it looks, along the ship's own axis (0 the middle, +1 a
// length astern), and `lift` above the keel line.
export const VIEWS = {
  sun: { eye: { sun: 1.1, up: 0.55, side: 0.7 }, at: 0, fov: 40 },
  shadow: { eye: { sun: -1.0, up: 0.45, side: 0.8 }, at: 0, fov: 40 },
  against: { eye: { sun: -1.45, up: 0.12, side: 0.1 }, at: 0, fov: 40 },
  side: { eye: { sun: 0.25, up: 0.08, side: 1.5 }, at: 0, fov: 40 },
  below: { eye: { sun: 0.2, up: -1.0, side: 0.5 }, at: 0, fov: 40 },
  plates: { eye: { sun: 0.12, up: 0.16, side: 0.14 }, at: -0.08, fov: 36 },
  engines: { eye: { sun: 0.1, up: 0.1, side: 0.22 }, at: 0.52, back: 0.42, fov: 36 },
};
const views = (args.views ? String(args.views).split(',') : Object.keys(VIEWS)).filter((v) => VIEWS[v]);

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=4096'] });
const errors = [];
const report = { quality, viewport: [W, H], views: {} };
let failed = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript((q) => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-tour', '"skipped"');
    window.localStorage.setItem('tp-quality', q);
    window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
    window.localStorage.setItem('tp-universe-ship', JSON.stringify('destroyer'));
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.sessionStorage.setItem('tp-gl-anyway', 'true');
    window.__tpKeepFrames = true;
  }, quality);
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && /shader|WebGL|GLSL|program/i.test(m.text()) && errors.push(m.text()));
  await page.goto(`http://localhost:${process.env.PORT ?? 5173}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
  await page.waitForTimeout(4000);
  // (the pace held at its whole picture: software GL calibrates to its last step otherwise)
  const hold = async () => {
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => {
        window.__RUNTIME__?.quality?.setLevel?.(0);
        window.__RUNTIME__?.current?.world?.lowerQuality?.(0);
      });
      await page.evaluate(() => window.__universe().frames(2));
    }
  };
  await hold();
  await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
  await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' }); // (the HUD off the frame: the hull is what is measured)
  if (args.surface === 'off') await page.evaluate(async () => ((await import('/src/lib/three/hullSurface.js')).SURFACE_ON.value = 0));
  // wait for the master's maps (the hull mounts its far cut first)
  await page.waitForTimeout(6000);

  // What the mounted ship is made of and lit by.
  report.ship = await page.evaluate(() => {
    const d = window.__universeDebug;
    const g = d.state.model.group;
    const mats = new Map();
    let meshes = 0, cast = 0, take = 0;
    g.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      cast += o.castShadow ? 1 : 0;
      take += o.receiveShadow ? 1 : 0;
      for (const m of [].concat(o.material)) {
        if (mats.has(m.uuid)) continue;
        const px = (t) => (t ? `${t.image?.width ?? t.source?.data?.width ?? '?'}:${t.colorSpace || 'linear'}:a${t.anisotropy}` : null);
        mats.set(m.uuid, {
          name: m.name, type: m.type, mesh: o.name, color: m.color?.toArray().map((v) => +v.toFixed(3)), metalness: m.metalness, roughness: m.roughness,
          emissive: m.emissive?.toArray().map((v) => +v.toFixed(3)), emissiveIntensity: m.emissiveIntensity, envMapIntensity: m.envMapIntensity,
          vertexColors: m.vertexColors, toneMapped: m.toneMapped, normalScale: m.normalScale?.x, aoMapIntensity: m.aoMapIntensity,
          map: px(m.map), normalMap: px(m.normalMap), roughnessMap: px(m.roughnessMap), metalnessMap: px(m.metalnessMap), aoMap: px(m.aoMap), emissiveMap: px(m.emissiveMap),
          uv: Boolean(o.geometry.attributes.uv), colorAttr: Boolean(o.geometry.attributes.color), instances: o.count ?? null,
        });
      }
    });
    const lights = [];
    d.scene.traverse((o) => {
      if (!o.isLight) return;
      lights.push({ type: o.type, name: o.name, intensity: +o.intensity.toFixed(3), color: o.color.toArray().map((v) => +v.toFixed(2)), visible: o.visible, castShadow: Boolean(o.castShadow),
        shadow: o.castShadow && o.shadow ? { map: o.shadow.mapSize.toArray(), span: o.shadow.camera.right - o.shadow.camera.left, far: o.shadow.camera.far, bias: o.shadow.bias, normalBias: o.shadow.normalBias, radius: o.shadow.radius } : null });
    });
    const r = d.renderer;
    return {
      length: d.state.model.length, meshes, cast, take, materials: [...mats.values()], lights,
      environment: Boolean(d.scene.environment), environmentIntensity: d.scene.environmentIntensity ?? null,
      toneMapping: r.toneMapping, exposure: r.toneMappingExposure, shadowMap: { enabled: r.shadowMap?.enabled, type: r.shadowMap?.type },
      backend: r.backend?.isWebGPUBackend ? 'webgpu' : r.backend ? 'webgl2 (node renderer)' : 'webgl',
      post: d.post ? Object.fromEntries(Object.entries(d.post).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string')) : null,
      star: d.light?.traced?.().star ?? null, ship: [d.state.ship.x, d.state.ship.y, d.state.ship.z],
    };
  });

  // Hold the camera at a view, the way the scene's own poses do (state.held:
  // a target, a turn and a distance in the map's frame, the ship held still).
  const holdView = (v) =>
    page.evaluate(async (v) => {
      const d = window.__universeDebug, T = d.THREE, g = d.state.model.group, map = g.parent;
      const L = d.state.model.length;
      map.updateWorldMatrix(true, true);
      const loc = (p) => map.worldToLocal(p.clone());
      const mid = loc(new T.Box3().setFromObject(g).getCenter(new T.Vector3()));
      let key = null, ex = null;
      d.scene.traverse((o) => o.isDirectionalLight && o.castShadow && (key = o));
      g.traverse((o) => (o.userData.imperialExhaust || o.name === 'Drives') && (ex ??= o)); // (astern: where its drives are)
      const sun = loc(key.getWorldPosition(new T.Vector3())).sub(loc(key.target.getWorldPosition(new T.Vector3()))).normalize();
      const stern = loc(new T.Box3().setFromObject(ex).getCenter(new T.Vector3())).sub(mid).setY(0).normalize();
      const up = new T.Vector3(0, 1, 0);
      const upS = up.clone().addScaledVector(sun, -up.dot(sun)).normalize();
      const side = new T.Vector3().crossVectors(sun, upS).normalize();
      const at = mid.clone().addScaledVector(stern, (v.at ?? 0) * L);
      const eye = at.clone().addScaledVector(sun, v.eye.sun * L).addScaledVector(upS, v.eye.up * L).addScaledVector(side, v.eye.side * L).addScaledVector(stern, (v.back ?? 0) * L);
      const quat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, at, up));
      d.state.held = { name: 'hull', view: { target: at, quat, dist: eye.distanceTo(at) }, t: 0 };
      await window.__universe().frames(3);
    }, v);
  // Hidden for the frame without it, then each mesh back as it was: the ship's group also holds the stand-in
  // the model replaced (its wedge, and the flat discs across its mouths), which the site keeps hidden. Set
  // visible all round, the stand-in's discs covered every bell and its wedge showed through the plating.
  const hull = (on) =>
    page.evaluate((on) => {
      window.__universeDebug.state.model.group.traverse((o) => {
        if (!o.isMesh || o.userData.imperialExhaust || /core|liner|vane|exhaust/i.test(`${o.name} ${o.material?.name ?? ''}`)) return;
        if (!on) {
          o.userData.measureWas ??= o.visible;
          o.visible = false;
        } else if ('measureWas' in o.userData) {
          o.visible = o.userData.measureWas;
          delete o.userData.measureWas;
        }
      });
    }, on);

  for (const name of views) {
    await holdView(VIEWS[name]);
    await hull(true);
    await page.evaluate(() => window.__universe().frames(5));
    const withHull = await page.screenshot({ type: 'png', timeout: 300000 });
    await hull(false);
    await page.evaluate(() => window.__universe().frames(4));
    const without = await page.screenshot({ type: 'png', timeout: 300000 });
    await hull(true);
    await sharp(withHull).jpeg({ quality: 90 }).toFile(join(out, `star-destroyer-${name}-${quality}.jpg`));
    // (one view with the hull hidden too: what is left on the frame there is not the hull's own, a mark or a part of the scene's)
    if (name === 'sun') await sharp(without).jpeg({ quality: 90 }).toFile(join(out, `star-destroyer-${name}-${quality}-hull-hidden.jpg`));
    const [a, b] = await Promise.all([withHull, without].map((p) => sharp(p).removeAlpha().raw().toBuffer()));
    const s = hullStats(a, b);
    report.views[name] = s;
    console.log(name.padEnd(8), `hull ${(s.share * 100).toFixed(1)}%`, `clip ${(s.clipped * 100).toFixed(2)}%`, `crush ${(s.crushed * 100).toFixed(2)}%`, `p10/p50/p90 ${s.p10.toFixed(3)}/${s.p50.toFixed(3)}/${s.p90.toFixed(3)}`, `plate:trench ${s.contrast.toFixed(1)}`, `sat ${s.saturation.toFixed(3)}`, `mean sRGB ${s.mean.toFixed(0)}`);
    writeFileSync(join(out, `${quality}.json`), JSON.stringify(report, null, 1));
    if (args.check && ['sun', 'side', 'plates'].includes(name) && s.clipped > CLIP) failed++, console.log(`  FAIL: ${name} clips ${(s.clipped * 100).toFixed(2)}% of the hull, over ${CLIP * 100}%`);
  }
  writeFileSync(join(out, `${quality}.json`), JSON.stringify(report, null, 1));
} finally {
  console.log(errors.length ? `errors: ${errors.slice(0, 6).join('\n')}` : 'no page errors');
  await browser.close();
}
if (failed || (args.check && errors.length)) process.exit(1);
