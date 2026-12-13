/* global window */
// The Invincible page's figures: the site's own Meshy models of the cast
// (public/models/invincible/, credits.json beside them), photographed here
// once in three poses each, so the page shows the people without loading
// three.js. Each picture is the model in one frame of one of its own clips,
// lit like a comic panel (a hard white key, a rim in the file's colour),
// on a clear ground, three-quarters on and facing right; the page turns the
// blue corner round with CSS. The standing shots are the rigs' own idle:
// their hover bends the knees and pushes the pelvis forward, which the
// auto-rig's hip weights show as a bulge at the crotch and thighs. Idle
// turns the body as it breathes, so a stance is turned back, by its hips
// and shoulders, to the bind pose's three-quarters.
//
//   public/models/invincible/figures/<id>-<pose>.webp   (stand, win, lose; fly)
//
// Each is shipped at twice the size it is drawn (800 x 1000; the flying shot
// 1280 x 640), with an ink outline of its own round the figure (INK, the
// page's --inv-ink, OUTLINE px at the shipped size), so the people read as
// inked into the comic panels rather than as renders laid on them (the UX
// audit's question 8, the owner's yes).
//
// Rendering runs in headless Chromium (SwiftShader is enough).
//
// Run:   node scripts/inv-figures.mjs [ids...]
import { createServer } from 'node:http';
import { mkdir, stat } from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'public/models/invincible/figures');

// id (the page's file): the model, its rim colour, and each pose as
// [clip, how far through it (0 to 1)]; the caped lose on their feet (a cape
// upside down hides who it is); Mark has a fourth, flying, for the top of
// the page
const STAND = ['idle', 0.45];
export const FIGURES = {
  mark: { model: 'mark', rim: '#3d8bff', stand: STAND, win: ['land', 0.3], lose: ['land', 0.85], fly: ['fly', 0.3] },
  nolan: { model: 'omni-man', rim: '#ff3344', stand: STAND, win: ['land', 0.3], lose: ['hit', 0.3] },
  eve: { model: 'eve', rim: '#ff5fb0', stand: STAND, win: ['land', 0.3], lose: ['land', 0.85] },
  allen: { model: 'allen', rim: '#42d67a', stand: STAND, win: ['cheer', 0.45], lose: ['look', 0.3] },
  thragg: { model: 'thragg', rim: '#9b5cff', stand: STAND, win: ['land', 0.3], lose: ['hit', 0.3] },
  cecil: { model: 'cecil', rim: '#8aa4bf', stand: STAND, win: ['talk', 0.45], lose: ['look', 0.6] },
  mauler: { model: 'mauler', rim: '#3fa9ff', stand: STAND, win: ['throw', 0.6], lose: ['down', 0.3] },
  seismic: { model: 'seismic', rim: '#ffb02e', stand: STAND, win: ['quake', 0.6], lose: ['down', 0.3] },
  debbie: { model: 'debbie', rim: '#ff7a59', stand: STAND, win: ['cheer', 0.45], lose: ['look', 0.6] },
  flaxan: { model: 'flaxan', rim: '#b8ff3c', stand: STAND, win: ['hit', 0.45], lose: ['down', 0.3] },
};
// how far each shot is turned to the viewer's right, in radians
const TURN = 0.55;
const POSES = ['stand', 'win', 'lose', 'fly'];
// [width, height] shipped; rendered at twice this and scaled down
const SIZE = { stand: [800, 1000], win: [800, 1000], lose: [800, 1000], fly: [1280, 640] };
// the ink line: its colour and its width at the shipped size (6px, drawn at half size: the page's 3px)
const INK = { r: 10, g: 13, b: 26 };
const OUTLINE = 6;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, alpha: true, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.02).texture;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const toB64 = (buf) => { let s = ''; const CH = 0x8000; for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH)); return btoa(s); };
// the body's facing: the angle of the line from its left hip (or shoulder)
// to its right, seen from above; the bind pose turned by TURN measures
// TURN - PI
const across = (root, a, b) => {
  const l = root.getObjectByName(b).getWorldPosition(new THREE.Vector3()).sub(root.getObjectByName(a).getWorldPosition(new THREE.Vector3()));
  return Math.atan2(-l.z, l.x);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
window.shoot = async (url, clipName, at, rim, w, h, turn, square) => {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  const clip = gltf.animations.find((c) => c.name === clipName);
  if (!clip) throw new Error('no clip ' + clipName + ' in ' + url);
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * at);
  // three-quarters on, facing the viewer's right
  root.rotation.y = turn;
  root.updateMatrixWorld(true);
  if (square) {
    // a stance squared up: hips and shoulders, averaged, back to the bind
    // pose's facing
    const hips = across(root, 'LeftUpLeg', 'RightUpLeg');
    const chest = across(root, 'LeftArm', 'RightArm');
    const now = Math.atan2(Math.sin(hips) + Math.sin(chest), Math.cos(hips) + Math.cos(chest));
    root.rotation.y += wrap(turn - Math.PI - now);
    root.updateMatrixWorld(true);
  }
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    o.computeBoundingBox();
    box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
    o.frustumCulled = false;
  });
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(28, w / h, 0.01, 100);
  // a little below the chest, looking up: the comic's hero angle
  const fit = Math.max(size.y / (2 * Math.tan(THREE.MathUtils.degToRad(14))), size.x / (2 * Math.tan(THREE.MathUtils.degToRad(14)) * (w / h))) * 1.12;
  cam.position.set(mid.x, mid.y - size.y * 0.12, mid.z + fit);
  cam.lookAt(mid.x, mid.y, mid.z);
  const scene = new THREE.Scene();
  scene.add(root);
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-1.2, 2, 2.2); scene.add(key);
  const back = new THREE.DirectionalLight(new THREE.Color(rim), 4.5); back.position.set(1.6, 0.8, -1.4); scene.add(back);
  const side = new THREE.DirectionalLight(new THREE.Color(rim), 1.6); side.position.set(-2, 0.2, -0.6); scene.add(side);
  renderer.setSize(w, h, false);
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
  const buf = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
  renderer.setRenderTarget(null);
  rt.dispose();
  return toB64(buf);
};
window.ready = true;
</script>`;

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/shoot.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(PAGE);
    return;
  }
  const file = join(ROOT, path);
  const allowed = file.startsWith(join(ROOT, 'node_modules/three/')) || file.startsWith(join(ROOT, 'public/models/invincible/'));
  if (!allowed || !existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('console', (m) => m.type() === 'error' && console.log('page:', m.text()));
page.on('pageerror', (e) => console.log('page:', e.message));
await page.goto(`http://127.0.0.1:${port}/shoot.html`);
await page.waitForFunction(() => window.ready);

// the ink line: the figure's own shape grown by OUTLINE px (its alpha cut
// hard and grown: sharp's erode grows the white, the edge softened a hair),
// filled with INK and laid under the figure
async function inked(png, w, h) {
  const alpha = await sharp(png).extractChannel('alpha').threshold(16).erode(OUTLINE).blur(0.6).raw().toBuffer();
  const line = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    line[i * 4] = INK.r;
    line[i * 4 + 1] = INK.g;
    line[i * 4 + 2] = INK.b;
    line[i * 4 + 3] = alpha[i];
  }
  return sharp(line, { raw: { width: w, height: h, channels: 4 } }).composite([{ input: png }]).png().toBuffer();
}

// the GPU reads bottom row first
const flip = (buf, w, h) => {
  const out = Buffer.alloc(buf.length);
  for (let y = 0; y < h; y++) buf.copy(out, (h - 1 - y) * w * 4, y * w * 4, (y + 1) * w * 4);
  return out;
};

const only = process.argv.slice(2);
await mkdir(OUT, { recursive: true });
for (const [id, f] of Object.entries(FIGURES)) {
  if (only.length && !only.includes(id)) continue;
  for (const pose of POSES.filter((p) => f[p])) {
    const [clip, at] = f[pose];
    const [W, H] = SIZE[pose];
    const square = f[pose] === STAND;
    const b64 = await page.evaluate(([u, c, t, r, w, h, n, q]) => window.shoot(u, c, t, r, w, h, n, q), [`/public/models/invincible/${f.model}.glb`, clip, at, f.rim, W * 2, H * 2, TURN, square]);
    const rgba = flip(Buffer.from(b64, 'base64'), W * 2, H * 2);
    const file = join(OUT, `${id}-${pose}.webp`);
    const figure = await sharp(rgba, { raw: { width: W * 2, height: H * 2, channels: 4 } }).resize(W, H, { kernel: 'lanczos3' }).png().toBuffer();
    await sharp(await inked(figure, W, H)).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(file);
    console.log(`figure ${`${id}-${pose}`.padEnd(16)} ${clip.padEnd(6)} ${Math.round((await stat(file)).size / 1024)} KB`);
  }
}
await browser.close();
server.close();
