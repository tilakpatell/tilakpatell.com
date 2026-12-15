// How much a hull's own shadow acnes, and how far its contact shadow lifts,
// at each slope-scaled depth offset (lib/three/shipLook.js's HULL_DEPTH), on
// the classic renderer in Chromium: no ship of the site's, two plain shapes
// of the right kind. A dense capsule with smoothed normals is convex, so no
// lit pixel of it can be in its own shadow: any lit pixel the shadow darkens
// is acne. A block standing on a slab casts a shadow that must meet its
// foot: the slab's pixels along the foot that the shadow leaves lit are the
// lift (peter-panning). Each is drawn with the key's framing as the ships
// have it (lib/three/light/heroShadow.js: a box round the bounds, a texel's
// normal offset, three's back faces), at each map size and offset.
//
//   node scripts/hull-acne.mjs [--out docs/superpowers/evidence/ship-pbr/hull-acne.tsv]

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// (a depth offset of the hull's own, polygonOffset's factor and units: none, and three steps of it)
export const OFFSETS = [
  { factor: 0, units: 0 },
  { factor: 1, units: 1 },
  { factor: 2, units: 2 },
  { factor: 4, units: 4 },
];
export const SIZES = [512, 2048, 4096];
// the sun's height over the hull's long side, degrees: high, a slant, grazing
export const SUNS = [60, 25, 8];

const PAGE = `<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" width="512" height="512"></canvas>
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
const lit = (shadow) => new THREE.MeshStandardMaterial({ color: 0xbfc4cc, roughness: 0.6, metalness: 0 });
function scene(kind) {
  const s = new THREE.Scene();
  const root = new THREE.Group();
  if (kind === 'capsule') {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(1, 6, 48, 96).rotateX(Math.PI / 2), lit());
    root.add(m);
  } else if (kind === 'creased') {
    // (a dense box whose normals are smoothed across its hard edges, as a
    // hull's export welds them: the shading turns toward the key past where
    // the face itself does, the shadow terminator)
    const g = mergeVertices(new THREE.BoxGeometry(6, 1.2, 1.6, 120, 24, 32).deleteAttribute('normal').deleteAttribute('uv'));
    g.computeVertexNormals();
    root.add(new THREE.Mesh(g, lit()));
  } else if (kind === 'sheet' || kind === 'sheet-double') {
    // (a fin or a panel modelled as one sheet over a hull: its front to the sun,
    // so three's default, the material's back faces into the map, has nothing
    // of it to draw; 'sheet-double' casts both sides)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8, 64, 1, 64), lit());
    const m = lit();
    if (kind === 'sheet-double') m.shadowSide = THREE.DoubleSide;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2).translate(0, 1.5, 0), m);
    sheet.userData.sheet = true;
    root.add(slab, sheet);
  } else {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 8, 64, 1, 64), lit());
    const block = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1, 16, 32, 16).translate(0, 1.2, 0), lit());
    root.add(slab, block);
  }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  s.add(root);
  return { s, root };
}
// heroShadow's box: round the bounds' sphere, in the light's view; a texel's normal offset
function frame(light, root, size) {
  const box = new THREE.Box3().setFromObject(root);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = sphere.radius * 1.05;
  light.target.position.copy(sphere.center);
  light.target.updateMatrixWorld();
  light.updateMatrixWorld();
  const cam = light.shadow.camera;
  const d = light.position.distanceTo(sphere.center);
  Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: d - r, far: d + r });
  cam.updateProjectionMatrix();
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = Math.max(1.5, (2 / 2048) * size);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = (2 * r) / size;
  light.shadow.map?.dispose();
  light.shadow.map = null;
}
function draw(kind, sun, size, offset, shadows) {
  const { s, root } = scene(kind);
  const light = new THREE.DirectionalLight(0xffffff, 3);
  const el = (sun * Math.PI) / 180;
  // (from the side, so the camera above sees the terminator and the shadow both)
  light.position.set(Math.cos(el) * 10, Math.sin(el) * 10, 1.5);
  light.castShadow = shadows;
  s.add(light, light.target, new THREE.AmbientLight(0xffffff, 0.15));
  frame(light, root, size);
  const depth = offset.factor || offset.units ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, polygonOffset: true, polygonOffsetFactor: offset.factor, polygonOffsetUnits: offset.units }) : undefined;
  root.traverse((o) => { if (o.isMesh && depth) o.customDepthMaterial = depth; });
  camera.position.set(-1.5, 11, 6);
  camera.lookAt(0, kind === 'capsule' ? 0 : 0.5, 0);
  renderer.render(s, camera);
  const gl = renderer.getContext();
  const px = new Uint8Array(512 * 512 * 4);
  gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px);
  light.shadow.map?.dispose();
  return px;
}
// the sheet's own pixels: it white and the rest black, unlit
function sheetMask(kind) {
  const { s, root } = scene(kind);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  root.traverse((o) => { if (o.isMesh) o.material = o.userData.sheet ? white : black; });
  camera.position.set(-1.5, 11, 6);
  camera.lookAt(0, kind === 'capsule' ? 0 : 0.5, 0);
  renderer.render(s, camera);
  const gl = renderer.getContext();
  const px = new Uint8Array(512 * 512 * 4);
  gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return px;
}
// the lit pixels a shadow darkens (on the capsule: acne), and, on the slab, how
// much of the shadow's foot the offset left lit against no offset at all
window.measure = (kind, sun, size, offset) => {
  const off = draw(kind, sun, size, offset, false);
  const on = draw(kind, sun, size, offset, true);
  const mask = kind.startsWith('sheet') ? sheetMask(kind) : null;
  let litN = 0, dark = 0, sheetLit = 0, sheetDark = 0;
  for (let i = 0; i < off.length; i += 4) {
    const a = off[i] + off[i + 1] + off[i + 2];
    if (a < 60) continue; // (the background and the faces away from the key)
    litN++;
    const darker = a - (on[i] + on[i + 1] + on[i + 2]) > 24;
    if (darker) dark++;
    // (the sheet's own sunlit face: nothing stands between it and the sun, so any darkening is its own acne)
    if (mask && mask[i] > 128) {
      sheetLit++;
      if (darker) sheetDark++;
    }
  }
  return { lit: litN, dark, sheetLit, sheetDark, px: on };
};
window.ready = true;
</script></body></html>`;

const TYPES = { '.js': 'text/javascript', '.html': 'text/html' };
function serve() {
  const server = createServer(async (req, res) => {
    try {
      if (req.url === '/' || req.url === '/index.html') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
      const body = await readFile(join(ROOT, decodeURIComponent(req.url.split('?')[0])));
      res.writeHead(200, { 'content-type': TYPES[extname(req.url)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : join(ROOT, 'docs/superpowers/evidence/ship-pbr/hull-acne.tsv');
  const server = await serve();
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => globalThis.ready === true);
  const rows = [['shape', 'sun', 'map', 'factor', 'units', 'lit px', 'darkened px', 'share', 'sheet lit px', 'sheet darkened px'].join('\t')];
  // the slab's foot: what the shadow covers with no offset, and how much of that each offset leaves lit
  for (const kind of ['capsule', 'creased', 'block', 'sheet', 'sheet-double']) {
    for (const sun of SUNS) {
      for (const size of SIZES) {
        for (const o of OFFSETS) {
          const m = await page.evaluate(([k, s, z, f]) => {
            const r = globalThis.measure(k, s, z, f);
            return { lit: r.lit, dark: r.dark, sheetLit: r.sheetLit, sheetDark: r.sheetDark };
          }, [kind, sun, size, o]);
          rows.push([kind, sun, size, o.factor, o.units, m.lit, m.dark, (m.dark / Math.max(1, m.lit)).toFixed(4), kind.startsWith('sheet') ? m.sheetLit : '', kind.startsWith('sheet') ? m.sheetDark : ''].join('\t'));
          console.log(rows[rows.length - 1]);
        }
      }
    }
  }
  await browser.close();
  server.close();
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${rows.join('\n')}\n`);
  console.log(`→ ${out}`);
}
