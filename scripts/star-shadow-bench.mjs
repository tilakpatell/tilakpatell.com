// The star's shadow edge measured against physics, on the classic renderer
// in Chromium (lib/three/light/starShadow.js on lib/three/light/heroShadow.js's
// box): no ship of the site's, plain shapes of the right kind.
//
// 1. The band. A flat plate a gap g over a floor, its straight edge across
//    the frame, under a star of angular radius θ tilted α off the floor's
//    normal: the floor's light across the edge, read from above, is the share
//    of the star's disc the plate leaves open. Its 10 % to 90 % width is set
//    against the disc's own (DISC_10_90 of the band, 2·(g / cos α)·tan θ).
// 2. Acne. A smooth capsule is convex, so none of its lit pixels can be in
//    its own shadow: any the shadow darkens is acne (scripts/hull-acne.mjs's
//    test), at a high, a slanting and a grazing star.
// 3. The foot. A block standing on a slab: the slab's pixels the block's
//    shadow should cover, within a texel of its foot, that it leaves lit
//    (peter-panning).
//
//   node scripts/star-shadow-bench.mjs [--out docs/superpowers/evidence/ship-shadow/star-shadow.tsv] [--check]
//   PCF=1 node scripts/star-shadow-bench.mjs --out …/star-shadow-pcf-before.tsv   (three's PCF, as before)
//
// --check fails when a band is off physics by more than TOLERANCE (or a texel and a half, the least the
// kernel draws), any acne passes ACNE_MOST, or the foot lifts past LIFT_MOST.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GAPS = [0.25, 1, 2]; // m
export const THETAS = [0.005, 0.02, 0.05]; // rad (the far rim's star is 0.0096)
export const SIZES = [1024, 4096];
export const SUNS = [60, 25, 8]; // degrees over the capsule's long side
export const TOLERANCE = 0.2; // the band within a fifth of physics
export const ACNE_MOST = 0.002; // of the capsule's lit pixels
export const LIFT_MOST = 2.5; // map texels: how far out from the foot the shadow may come into its own (heroShadow's offset of a texel along the normal, and the kernel's least radius, LEAST)
export const SWIM_MOST = 0.02; // of the lit level: what the band may change in place when the camera moves a pixel
export const FOOT_R = Math.hypot(4, 4, 1.2); // the sphere round the slab and the block

// a disc's share left of x (x in radii): the 10 % to 90 % width of the edge it draws, in diameters
export function discShare(x) {
  if (x <= -1) return 0;
  if (x >= 1) return 1;
  return 1 - (Math.acos(x) - x * Math.sqrt(1 - x * x)) / Math.PI;
}
function crossing(target) {
  let lo = -1;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (discShare(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export const DISC_10_90 = (crossing(0.9) - crossing(0.1)) / 2;
export const expectedBand = (gap, theta, tilt = 0) => DISC_10_90 * 2 * (gap / Math.cos(tilt)) * Math.tan(theta);

const N = 512;
// the sphere round the floor (4 by 10 m: long, so a star slanted along the edge still throws the plate's shadow under the camera) and the plate over it
export const BOX_R = (gap) => Math.hypot(2, 5, gap / 2 + 0.01);
const PAGE = `<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" width="${N}" height="${N}"></canvas>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>
<script type="module">
const BOX_R = ${BOX_R.toString()};
const FOOT_R = ${FOOT_R};
import * as THREE from 'three';
import { createHeroShadow, SHADOW_TYPE } from '/src/lib/three/light/heroShadow';
import { pcssKey, pcssPatch } from '/src/lib/three/light/starShadow'; // (the specifier heroShadow's own import has: one module, one set of uniforms)
// (the bench's own hook for the star's edge: on the site it rides finish.js's compile hook, which the bench's
// plain materials do not take; starShadow.js's pcssPatch is the same kernel)
const pcssOn = (m, detail) => {
  if (!m || m.userData.slPcss) return;
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { before?.call(this, sh, r); pcssPatch(sh, detail); };
  m.customProgramCacheKey = function () { return (key ? key.call(this) : '') + pcssKey(detail); };
  m.userData.slPcss = detail;
  m.needsUpdate = true;
};
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = new URLSearchParams(location.search).has('pcf') ? THREE.PCFShadowMap : SHADOW_TYPE;
const lit = () => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); pcssOn(m, 'ultra'); return m; };
function read() {
  const gl = renderer.getContext();
  const px = new Uint8Array(${N} * ${N} * 4);
  gl.readPixels(0, 0, ${N}, ${N}, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return px;
}
function keyOf(scene, dir, size, theta, centre, r) {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.position.copy(dir).normalize().multiplyScalar(50).add(centre);
  light.target.position.copy(centre);
  scene.add(light, light.target);
  const shadow = createHeroShadow(light, { size });
  shadow.star(theta);
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  shadow.fit(centre, r);
  return light;
}
// 1: the floor's light across the plate's edge (x = 0), averaged down the edge, x in metres from it
window.band = (gap, theta, size, tiltDeg, shift = 0) => {
  const scene = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 10).rotateX(-Math.PI / 2), lit());
  // (the plate draws nothing in the camera's pass, colour or depth, and its own depth in the shadow's)
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2, 0.01, 10).translate(-1, gap, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  floor.receiveShadow = true;
  plate.castShadow = true;
  scene.add(floor, plate);
  const tilt = (tiltDeg * Math.PI) / 180;
  // (tilted along the edge, so the band across it is the star's own, through the slant length)
  const light = keyOf(scene, new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt)), size, theta, new THREE.Vector3(0, gap / 2, 0), BOX_R(gap));
  const half = Math.max(0.05, 2.5 * gap * Math.tan(theta) / Math.cos(tilt) + 0.02);
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 20);
  // (shift: the camera moved along x by that many of its own pixels, the floor and the light where they were)
  const dx = (shift * 2 * half) / ${N};
  cam.position.set(dx, 5, 0);
  cam.up.set(0, 0, -1);
  cam.lookAt(dx, 0, 0);
  renderer.render(scene, cam);
  const px = read();
  light.shadow.map?.dispose();
  if (shift !== null && window.__raw) return { px: Array.from(px), half };
  // (the column's mean luminance; x across the frame from −half to half)
  const prof = [];
  for (let c = 0; c < ${N}; c++) {
    let s = 0;
    for (let row = ${N} / 4; row < (3 * ${N}) / 4; row++) s += px[(row * ${N} + c) * 4 + 1];
    prof.push(s / (${N} / 2));
  }
  return { prof, half };
};
// 4: the same edge with the camera a pixel along: the floor's pixels should only move a pixel. What changes in
// place (the kernel's noise held to the screen while the floor moves under it) is swim: shimmer in motion. The
// mean of |A(x + 1) − B(x)| over the band's pixels, of the lit level
window.swim = (gap, theta, size) => {
  window.__raw = true;
  const a = window.band(gap, theta, size, 5, 0);
  const b = window.band(gap, theta, size, 5, 1);
  window.__raw = false;
  let sum = 0;
  let n = 0;
  let lit = 0;
  for (let row = ${N} / 4; row < (3 * ${N}) / 4; row++) {
    for (let c = 0; c < ${N} - 1; c++) {
      const va = a.px[(row * ${N} + c + 1) * 4 + 1];
      const vb = b.px[(row * ${N} + c) * 4 + 1];
      lit = Math.max(lit, va);
      // (only the band: a pixel neither wholly lit nor wholly dark in either)
      if ((va > 8 && va < 70) || (vb > 8 && vb < 70)) {
        sum += Math.abs(va - vb);
        n++;
      }
    }
  }
  return { swim: sum / Math.max(1, n) / Math.max(1, lit), pixels: n };
};
// 2 and 3: a capsule or a block on a slab, lit from the side at elevation sun, with the shadow and without
function shapes(kind) {
  const s = new THREE.Scene();
  const root = new THREE.Group();
  if (kind === 'capsule') root.add(new THREE.Mesh(new THREE.CapsuleGeometry(1, 6, 48, 96).rotateX(Math.PI / 2), lit()));
  else {
    root.add(new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8, 64, 1, 64), lit()));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1, 16, 32, 16).translate(0, 1.2, 0), lit()));
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  s.add(root);
  return { s, root };
}
window.shape = (kind, sun, size, theta, shadows) => {
  const { s, root } = shapes(kind);
  const el = (sun * Math.PI) / 180;
  const sphere = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere());
  const light = keyOf(s, new THREE.Vector3(Math.cos(el), Math.sin(el), 0.15), size, theta, sphere.center, sphere.radius);
  light.castShadow = shadows;
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.set(-1.5, 11, 6);
  cam.lookAt(0, kind === 'capsule' ? 0 : 0.5, 0);
  renderer.render(s, cam);
  const px = read();
  light.shadow.map?.dispose();
  return Array.from(px);
};
// 3: the slab along the block's foot on its shadow side, from above (the block itself unseen): each column's
// light against the same column unshadowed, x from the foot outward (m); the slab under the block (x > 0 here)
// is never seen, and is left out
window.foot = (sun, size, theta) => {
  const s = new THREE.Scene();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8, 64, 1, 64), lit());
  const block = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  slab.receiveShadow = slab.castShadow = true;
  block.castShadow = true;
  s.add(slab, block);
  const el = (sun * Math.PI) / 180;
  const light = keyOf(s, new THREE.Vector3(Math.cos(el), Math.sin(el), 0), size, theta, new THREE.Vector3(0, 0.6, 0), FOOT_R);
  const h = 0.05;
  const cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 20);
  cam.position.set(-0.5 - h, 5, 0); // (the frame's right edge on the foot, x = −0.5: the shadow side outward from it)
  cam.up.set(0, 0, -1);
  cam.lookAt(-0.5 - h, 0, 0);
  renderer.render(s, cam);
  const px = read();
  light.castShadow = false;
  renderer.render(s, cam);
  const bare = read();
  light.shadow.map?.dispose();
  const out = [];
  for (let c = ${N} - 1; c >= 0; c--) {
    let a = 0;
    let b = 0;
    for (let row = ${N} / 4; row < (3 * ${N}) / 4; row++) {
      a += px[(row * ${N} + c) * 4 + 1];
      b += bare[(row * ${N} + c) * 4 + 1];
    }
    out.push([((${N} - 1 - c + 0.5) * 2 * h) / ${N}, a / Math.max(1, b)]);
  }
  return out;
};
window.ready = true;
</script></body></html>`;

const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
// (the site's imports leave the extension off, as Vite takes them: a missing file is tried as .js)
async function fileOf(url) {
  const path = join(ROOT, decodeURIComponent(url.split('?')[0]));
  try {
    if ((await stat(path)).isFile()) return path;
  } catch {
    // (no such file: the .js below)
  }
  return `${path}.js`;
}
function serve() {
  const server = createServer(async (req, res) => {
    try {
      if (req.url === '/favicon.ico') return res.writeHead(204).end();
      if (req.url === '/' || req.url.startsWith('/?') || req.url === '/index.html') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
      const path = await fileOf(req.url);
      const body = await readFile(path);
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// the 10 % to 90 % width of a profile (m), between its shaded and its lit ends
export function bandOf(prof, half) {
  const n = prof.length;
  const ends = Math.max(4, Math.floor(n / 16));
  const a = prof.slice(0, ends).reduce((s, v) => s + v, 0) / ends;
  const b = prof.slice(n - ends).reduce((s, v) => s + v, 0) / ends;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const rising = b > a;
  const share = (v) => (v - lo) / Math.max(1e-6, hi - lo);
  const at = (t) => {
    for (let i = 1; i < n; i++) {
      const p = share(prof[rising ? i - 1 : n - i]);
      const q = share(prof[rising ? i : n - 1 - i]);
      if (p < t && q >= t) return i - 1 + (t - p) / Math.max(1e-6, q - p);
    }
    return NaN;
  };
  return ((at(0.9) - at(0.1)) * 2 * half) / n;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : join(ROOT, 'docs/superpowers/evidence/ship-shadow/star-shadow.tsv');
  const check = process.argv.includes('--check');
  const server = await serve();
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`http://127.0.0.1:${server.address().port}/${process.env.PCF ? "?pcf" : ""}`);
  await page.waitForFunction(() => globalThis.ready === true, null, { timeout: 60000 });
  const rows = [['test', 'gap or sun', 'theta', 'map', 'tilt', 'measured', 'physics', 'least', 'off by', 'pass'].join('\t')];
  let failed = 0;
  const row = (r) => {
    rows.push(r.join('\t'));
    console.log(r.join('\t'));
    if (r[r.length - 1] === 'no') failed++;
  };
  for (const size of SIZES) {
    for (const theta of THETAS) {
      for (const gap of GAPS) {
        for (const tilt of [5, 50]) // (never straight down: three's shadow camera keeps +y up, so it can't look along y)
          {
          const { prof, half } = await page.evaluate(([g, t, z, a]) => globalThis.band(g, t, z, a), [gap, theta, size, tilt]);
          const measured = bandOf(prof, half);
          const physics = expectedBand(gap, theta, (tilt * Math.PI) / 180);
          // (the kernel's least band, LEAST texels of radius, its 10–90 width; the box's side is the plate's sphere's)
          const texel = (2 * BOX_R(gap) * 1.05) / size;
          const least = DISC_10_90 * 2 * 1.5 * texel;
          const want = Math.max(physics, least);
          const off = Math.abs(measured - want) / want;
          row(['band', gap, theta, size, tilt, measured.toFixed(4), physics.toFixed(4), least.toFixed(4), off.toFixed(3), off <= TOLERANCE ? 'yes' : 'no']);
        }
      }
    }
  }
  const lum = (px, i) => px[i] + px[i + 1] + px[i + 2];
  for (const sun of SUNS) {
    for (const size of SIZES) {
      const off = await page.evaluate(([s, z]) => globalThis.shape('capsule', s, z, 0.0096, false), [sun, size]);
      const on = await page.evaluate(([s, z]) => globalThis.shape('capsule', s, z, 0.0096, true), [sun, size]);
      let lit = 0;
      let dark = 0;
      for (let k = 0; k < off.length; k += 4) {
        if (lum(off, k) < 60) continue;
        lit++;
        if (lum(off, k) - lum(on, k) > 24) dark++;
      }
      const share = dark / Math.max(1, lit);
      row(['acne', sun, 0.0096, size, 0, share.toFixed(5), 0, '', '', share <= ACNE_MOST ? 'yes' : 'no']);
    }
  }
  for (const size of SIZES) {
    for (const theta of THETAS) {
      const { swim, pixels } = await page.evaluate(([t, z]) => globalThis.swim(1, t, z), [theta, size]);
      row(['swim', 1, theta, size, 5, swim.toFixed(4), 0, '', pixels, swim <= SWIM_MOST ? 'yes' : 'no']);
    }
  }
  for (const sun of SUNS) {
    for (const size of SIZES) {
      const prof = await page.evaluate(([e, z]) => globalThis.foot(e, z, 0.0096), [sun, size]);
      const texel = (2 * FOOT_R * 1.05) / size;
      // (how far out from the foot the shadow is first nine tenths dark, in the map's texels as they lie on the
      // slab: a texel of a star 8° up is 7 times as long on the slab as across the light)
      const dark = prof.find(([, share]) => share <= 0.1);
      const lift = dark ? (dark[0] * Math.sin((sun * Math.PI) / 180)) / texel : Infinity;
      row(['foot', sun, 0.0096, size, 0, lift.toFixed(2), 0, '', '', lift <= LIFT_MOST ? 'yes' : 'no']);
    }
  }
  console.log(errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
  await browser.close();
  server.close();
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${rows.join('\n')}\n`);
  console.log(`→ ${out}`);
  if (check && (failed || errors.length)) process.exit(1);
}
