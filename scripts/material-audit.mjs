/* global window, OffscreenCanvas */
// Every material the universe map's ships, stations and props draw, read in
// the running scene at a level, and held to docs/health/GRAPHICS.md's
// "Surfaces" and "Light": paint and plaster as dielectrics, roughness that
// varies, something reflected, a shade that is never black.
//
//   node scripts/material-audit.mjs [--quality high] [--ships falcon,xwing,destroyer] [--no-station]
//     [--size 1600x900] [--out lab/material-audit/<quality>] [--url http://127.0.0.1:5173]
//
// It starts the dev server on a free port (the poses are a DEV hook) unless
// --url names one, and drives the machine's own chip (lib/chromium.mjs:
// Direct3D 11 on Windows, SwiftShader where there is none). For each ship it
// opens /universe flying it, parks at the Home station (poses.js's `station`),
// holds the pace at its whole picture (level 0), and walks the scene:
//
//   <out>/materials.csv   a row a material (by uuid): who draws it (the path under the map), its kind
//                         (lib/material-audit.mjs's kindOf, by its name), metalness and roughness (their
//                         maps, and the maps' means where the picture is readable), clearcoat, the
//                         environment it reflects, at what intensity and how bright (a white rough metal
//                         ball rendered under it alone, linear), the probe's irradiance where the scene's
//                         one probe is (its mean and its dimmest axis), the shade those give its albedo,
//                         and its flags (lib/material-audit.mjs's flagsOf)
//   <out>/<subject>.jpg   the ship (and the Home station's hull) held three-quarter on to the key, lit side
//                         and shade side, with <subject>-hidden.jpg the same frame without it
//   <out>/report.json     the rows, the flags' counts, the worst ten, each picture's luminance over the
//                         subject's own pixels: mean (linear), the share under 0.02 linear, the share clipped
//
// What a row's shade is: the probe's light at its dimmest axis over π, plus
// the environment's mean where it lights diffuse (the finish's uSlEnvDiffuse),
// by the albedo (its colour by its map's mean where readable, else by 0.5).
// The house look's own shade colour is left out, so the frame's dark share is
// the measured answer and the row's the cause.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { flagsOf, frameLuma, kindOf, shadeOf, toCsv, worst } from './lib/material-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = parseArgs(process.argv.slice(2));
const quality = args.quality ?? 'high';
const ships = String(args.ships ?? 'falcon,xwing,destroyer')
  .split(',')
  .filter(Boolean);
const station = !args.noStation;
const [W, H] = String(args.size ?? '1600x900')
  .split('x')
  .map(Number);
const out = resolve(ROOT, args.out ?? join('lab/material-audit', quality));
mkdirSync(out, { recursive: true });

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });
let server = null;
let base = typeof args.url === 'string' ? args.url.replace(/\/$/, '') : null;
if (!base) {
  const port = await freePort();
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  const up = Date.now();
  for (;;) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      /* not yet */
    }
    if (Date.now() - up > 90000) throw new Error('the dev server never answered');
    await new Promise((r) => setTimeout(r, 300));
  }
}

// ── in the page: the scene walked, a row a material ──
function walk() {
  const d = window.__universeDebug;
  const T = d.THREE;
  const scene = d.scene;
  const renderer = d.renderer;
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // a picture's channels' means (and the spread of one), where the picture can be drawn (not a compressed one)
  const pics = new Map();
  const picture = (t) => {
    if (!t) return null;
    if (pics.has(t.uuid)) return pics.get(t.uuid);
    let res = null;
    try {
      const img = t.image ?? t.source?.data;
      if (img && !t.isCompressedTexture && (img.width > 0 || img.naturalWidth > 0)) {
        const c = new OffscreenCanvas(48, 48);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 48, 48);
        const px = g.getImageData(0, 0, 48, 48).data;
        const n = px.length / 4;
        const m = [0, 0, 0];
        const s = [0, 0, 0];
        const srgb = t.colorSpace === 'srgb';
        let y = 0;
        for (let i = 0; i < px.length; i += 4) {
          for (let k = 0; k < 3; k++) {
            const v = px[i + k] / 255;
            m[k] += v;
            s[k] += v * v;
          }
          y += srgb ? luma(lin(px[i] / 255), lin(px[i + 1] / 255), lin(px[i + 2] / 255)) : luma(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
        }
        res = { mean: m.map((v) => v / n), sd: s.map((v, k) => Math.sqrt(Math.max(0, v / n - (m[k] / n) ** 2))), luma: y / n };
      }
    } catch {
      res = null;
    }
    pics.set(t.uuid, res);
    return res;
  };
  // how bright an environment is: a white, fully rough, fully metal ball under it alone, linear, its mean
  const envs = new Map();
  const ball = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1 }));
  const stage = new T.Scene();
  stage.add(ball);
  const eye = new T.PerspectiveCamera(30, 1, 0.1, 10);
  eye.position.set(0, 0, 4);
  const target = new T.WebGLRenderTarget(32, 32, { type: T.FloatType });
  const envLevel = (tex) => {
    if (!tex) return null;
    if (envs.has(tex.uuid)) return envs.get(tex.uuid);
    const was = renderer.getRenderTarget();
    stage.environment = tex;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(stage, eye);
    const px = new Float32Array(32 * 32 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 32, 32, px);
    renderer.setRenderTarget(was);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0.5) ((sum += luma(px[i], px[i + 1], px[i + 2])), n++);
    const v = n ? sum / n : 0;
    envs.set(tex.uuid, v);
    return v;
  };
  // the scene's light from all round: its probe (one, round the ship) and any ambient still lit
  const sh = [];
  let ambient = 0;
  scene.traverse((o) => {
    if (o.isLightProbe && o.visible) sh.push(o);
    else if (o.isAmbientLight && o.visible) ambient += luma(o.color.r, o.color.g, o.color.b) * o.intensity;
  });
  const axes = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ].map((a) => new T.Vector3(...a));
  const irr = axes.map((n) =>
    sh.reduce((s, p) => {
      const c = p.sh.getIrradianceAt(n, new T.Color());
      return s + luma(c.r, c.g, c.b) * p.intensity;
    }, ambient),
  );
  const probe = { mean: irr.reduce((s, v) => s + v, 0) / irr.length, min: Math.min(...irr), max: Math.max(...irr), probes: sh.length, ambient };
  const finish = window.__materialAuditFinish ?? null;
  const envDiffuse = finish?.uSlEnvDiffuse?.value ?? 1;

  const pathOf = (o) => {
    const p = [];
    for (let x = o; x && x !== scene && p.length < 8; x = x.parent) p.unshift(x.name || x.type);
    return p;
  };
  const shipGroup = d.state.model?.group ?? null;
  const home = (d.planets ?? []).find((p) => p.id === 'home')?.group ?? null;
  const under = (o, g) => {
    for (let x = o; x; x = x.parent) if (x === g) return true;
    return false;
  };
  const rows = new Map();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      const had = rows.get(m.uuid);
      if (had) {
        had.meshes++;
        had.seen ||= o.visible;
        continue;
      }
      const lit = Boolean(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial);
      const env = m.envMap ?? (m.isMeshStandardMaterial ? scene.environment : null);
      // (three r187's PMREM is a cube render target marked isPMREMTexture, its image six faces; r186's was a sheet)
      const envImage = Array.isArray(env?.image) ? env.image[0] : env?.image;
      const colour = m.color ? luma(m.color.r, m.color.g, m.color.b) : null;
      const cmap = picture(m.map);
      const rmap = picture(m.roughnessMap);
      const mmap = picture(m.metalnessMap);
      const hooks = [
        ...Object.getOwnPropertyNames(m.userData),
        m.customProgramCacheKey
          ? String(m.customProgramCacheKey.call(m))
              .split('|')
              .filter((s) => s && s.length < 40)
              .join('|')
          : '',
      ].filter(Boolean);
      const emissive = m.emissive ? luma(m.emissive.r, m.emissive.g, m.emissive.b) * (m.emissiveIntensity ?? 1) : 0;
      rows.set(m.uuid, {
        uuid: m.uuid,
        owner: shipGroup && under(o, shipGroup) ? 'ship' : home && under(o, home) ? 'station' : 'other',
        path: pathOf(o).join(' / '),
        name: m.name || '',
        type: m.type,
        lit,
        meshes: 1,
        seen: o.visible,
        emissive,
        transmission: m.transmission ?? 0,
        metalness: m.metalness ?? null,
        metalnessMap: Boolean(m.metalnessMap),
        metalnessMapMean: mmap ? mmap.mean[2] : null,
        roughness: m.roughness ?? null,
        roughnessMap: Boolean(m.roughnessMap),
        roughnessMapMean: rmap ? rmap.mean[1] : null,
        roughnessMapSd: rmap ? rmap.sd[1] : null,
        roughHook: m.userData.hullSurface?.uHsLayer?.value > 0 ? 'hullSurface' : null,
        normalMap: Boolean(m.normalMap),
        clearcoat: m.clearcoat ?? null,
        env: env ? `${env.isPMREMTexture ? 'pmrem' : env.isRenderTargetTexture ? 'target' : 'texture'} ${envImage?.width ?? '?'}x${envImage?.height ?? '?'}` : null,
        envIntensity: env ? (m.envMapIntensity ?? 1) * (m.envMap ? 1 : (scene.environmentIntensity ?? 1)) : 0,
        envLevel: lit && env ? envLevel(env) : null,
        albedo: colour === null ? null : colour * (cmap ? cmap.luma : m.map ? 0.5 : 1),
        albedoFrom: cmap ? 'map' : m.map ? 'guess' : 'colour',
        probeMean: probe.mean,
        probeMin: probe.min,
        hooks: hooks.join(' '),
      });
    }
  });
  target.dispose();
  ball.geometry.dispose();
  ball.material.dispose();
  return { rows: [...rows.values()], probe, envDiffuse, environment: scene.environment ? { intensity: scene.environmentIntensity } : null };
}

// ── the run ──
const browser = await chromium.launch({ executablePath: findChromium() ?? undefined, args: [...launchArgs({ angle: angleFor() }), '--js-flags=--max-old-space-size=8192'] });
const errors = [];
const all = new Map();
const pictures = {};
let probe = null;
let envDiffuse = 1;
const subjects = ships.map((ship) => ({ ship, subject: ship }));
if (station) subjects.push({ ship: ships[0], subject: 'station' });
try {
  for (const { ship, subject } of subjects) {
    const t0 = Date.now();
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    try {
      await ctx.addInitScript(
        ([q, s]) => {
          window.localStorage.setItem('tp-intro', '1');
          window.localStorage.setItem('tp-start', '"universe"');
          window.localStorage.setItem('tp-tour', '"skipped"');
          window.localStorage.setItem('tp-quality', q);
          window.localStorage.setItem('tp-universe-online', JSON.stringify('off'));
          window.localStorage.setItem('tp-universe-ship', JSON.stringify(s));
          window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
          window.sessionStorage.setItem('tp-gl-anyway', 'true');
          window.__tpKeepFrames = true;
        },
        [quality, ship],
      );
      const page = await ctx.newPage();
      page.setDefaultTimeout(600000);
      page.on('pageerror', (e) => errors.push(`${subject}: ${String(e.message ?? e)}`));
      page.on('console', (m) => m.type() === 'error' && /shader|WebGL|GLSL|program/i.test(m.text()) && errors.push(`${subject}: ${m.text().slice(0, 300)}`));
      await page.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: 600000, polling: 500 });
      await page.waitForFunction(() => window.__universeDebug?.renderer?.domElement?.parentElement?.dataset.gl === 'on', null, { timeout: 600000, polling: 500 });
      await page.waitForTimeout(3000);
      await page.evaluate(() => window.__universe().pose('station'));
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => {
          window.__RUNTIME__?.quality?.setLevel?.(0);
          window.__RUNTIME__?.current?.world?.lowerQuality?.(0);
        });
        await page.evaluate(() => window.__universe().frames(2));
      }
      await page.evaluate(() => window.__universeDebug.post?.grain?.(0));
      await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
      await page.evaluate(async () => {
        window.__materialAuditFinish = (await import('/src/lib/three/light/finish.js')).FINISH;
      });
      await page.waitForTimeout(6000); // (a model's finest cut and its maps, and the probe's cube whole)
      // held three-quarter on to the key, from its lit side, round toward the shade
      const ok = await page.evaluate(async (what) => {
        const d = window.__universeDebug,
          T = d.THREE;
        const g = what === 'station' ? (d.planets ?? []).find((p) => p.id === 'home')?.group : d.state.model.group;
        if (!g) return false;
        const map = g.parent;
        map.updateWorldMatrix(true, true);
        const loc = (p) => map.worldToLocal(p.clone());
        const box = new T.Box3().setFromObject(g);
        const mid = loc(box.getCenter(new T.Vector3()));
        const L = box.getSize(new T.Vector3()).length() / map.getWorldScale(new T.Vector3()).x;
        let key = null;
        d.scene.traverse((o) => o.isDirectionalLight && o.castShadow && (key ??= o));
        if (!key) d.scene.traverse((o) => o.isDirectionalLight && (key ??= o));
        const sun = loc(key.getWorldPosition(new T.Vector3()))
          .sub(loc(key.target.getWorldPosition(new T.Vector3())))
          .normalize();
        const up = new T.Vector3(0, 1, 0);
        const upS = up.clone().addScaledVector(sun, -up.dot(sun)).normalize();
        const side = new T.Vector3().crossVectors(sun, upS).normalize();
        const at = mid.clone();
        const eye = at
          .clone()
          .addScaledVector(sun, 0.55 * L)
          .addScaledVector(side, 0.85 * L)
          .addScaledVector(upS, 0.3 * L);
        const quat = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, at, up));
        d.state.held = { name: 'audit', view: { target: at, quat, dist: eye.distanceTo(at) }, t: 0 };
        await window.__universe().frames(6);
        return true;
      }, subject);
      if (!ok) throw new Error(`${subject}: nothing to hold`);
      await page.waitForTimeout(2000);
      await page.evaluate(() => window.__universe().frames(8));
      const show = (on) =>
        page.evaluate(
          ([on, what]) => {
            const d = window.__universeDebug;
            const g = what === 'station' ? (d.planets ?? []).find((p) => p.id === 'home')?.group : d.state.model.group;
            g.traverse((o) => {
              if (!o.isMesh) return;
              if (!on) {
                o.userData.auditWas ??= o.visible;
                o.visible = false;
              } else if ('auditWas' in o.userData) {
                o.visible = o.userData.auditWas;
                delete o.userData.auditWas;
              }
            });
          },
          [on, subject],
        );
      const withIt = await page.screenshot({ type: 'png', timeout: 300000 });
      await show(false);
      await page.evaluate(() => window.__universe().frames(8));
      const without = await page.screenshot({ type: 'png', timeout: 300000 });
      await show(true);
      await page.evaluate(() => window.__universe().frames(4));
      await sharp(withIt)
        .jpeg({ quality: 90 })
        .toFile(join(out, `${subject}.jpg`));
      await sharp(without)
        .jpeg({ quality: 85 })
        .toFile(join(out, `${subject}-hidden.jpg`));
      const [a, b] = await Promise.all([withIt, without].map((p) => sharp(p).removeAlpha().raw().toBuffer()));
      const lum = frameLuma(a, b);
      pictures[subject] = { ship, ...lum };
      console.log(
        `${subject.padEnd(10)} pixels ${(lum.share * 100).toFixed(1)}%  mean ${lum.mean.toFixed(4)}  under 0.02 ${(lum.dark * 100).toFixed(1)}%  clipped ${(lum.clipped * 100).toFixed(2)}%  (${((Date.now() - t0) / 1000).toFixed(0)} s)`,
      );
      if (subject !== 'station' || !all.size) {
        const walked = await page.evaluate(walk);
        probe ??= walked.probe;
        envDiffuse = walked.envDiffuse;
        for (const r of walked.rows) {
          const key = r.uuid;
          const owner = r.owner === 'ship' ? `ship:${ship}` : r.owner;
          if (all.has(key)) continue;
          // (the same file's material is a new uuid in a new page: one row a name, path and owner)
          const id = `${owner}|${r.path}|${r.name}|${r.type}`;
          if ([...all.values()].some((x) => x.id === id)) continue;
          all.set(key, { ...r, id, owner, subject });
        }
      }
    } catch (e) {
      const said = String(e.message ?? e).split('\n')[0];
      errors.push(`${subject}: ${said}`);
      console.log(`FAIL ${subject}: ${said}`);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}

const rows = [...all.values()].map((r) => {
  const kind = kindOf(r);
  const shade = r.lit && r.albedo != null ? shadeOf({ albedo: r.albedo, probeMin: r.probeMin, envLevel: (r.envLevel ?? 0) * (r.envIntensity ?? 0), envDiffuse }) : null;
  const row = { ...r, kind, shade };
  return { ...row, flags: flagsOf(row) };
});
// ships, stations and props: what the brief audits; the rest (planets, sky, effects) are drawn in shaders of their own
const audited = rows.filter((r) => r.lit);
const counts = {};
for (const r of audited) for (const f of r.flags) counts[f] = (counts[f] ?? 0) + 1;
const top = worst(audited, 10);
const columns = [
  'owner',
  'path',
  'name',
  'type',
  'kind',
  'meshes',
  'seen',
  'metalness',
  'metalnessMap',
  'metalnessMapMean',
  'roughness',
  'roughnessMap',
  'roughnessMapMean',
  'roughnessMapSd',
  'roughHook',
  'normalMap',
  'clearcoat',
  'env',
  'envIntensity',
  'envLevel',
  'albedo',
  'albedoFrom',
  'probeMean',
  'probeMin',
  'shade',
  'emissive',
  'flags',
  'hooks',
];
writeFileSync(join(out, 'materials.csv'), toCsv(audited, columns));
writeFileSync(
  join(out, 'report.json'),
  `${JSON.stringify({ quality, size: [W, H], probe, envDiffuse, materials: audited.length, counts, worst: top.map((r) => ({ owner: r.owner, name: r.name, path: r.path, kind: r.kind, metalness: r.metalness, roughness: r.roughness, roughnessMap: r.roughnessMap, env: r.env, envLevel: r.envLevel, shade: r.shade, flags: r.flags })), pictures, errors: [...new Set(errors)].slice(0, 10) }, null, 1)}\n`,
);
console.log(`materials ${audited.length} lit; flags ${JSON.stringify(counts)}`);
console.log(`probe mean ${probe?.mean?.toFixed(4)} min ${probe?.min?.toFixed(4)} (${probe?.probes} probe, ambient ${probe?.ambient?.toFixed(4)}), env diffuse ${envDiffuse}`);
for (const r of top)
  console.log(
    `  ${r.flags.join('+').padEnd(30)} ${r.owner.padEnd(16)} ${String(r.name).slice(0, 28).padEnd(28)} ${r.kind.padEnd(8)} m ${r.metalness ?? '-'} r ${r.roughness ?? '-'} env ${r.envLevel?.toFixed?.(4) ?? '-'} shade ${r.shade?.toFixed?.(4) ?? '-'}`,
  );
console.log(errors.length ? `errors: ${[...new Set(errors)].slice(0, 5).join('\n')}` : 'no page errors');
console.log(`wrote ${out}`);
