/* global window */
// The player’s Imperial II in a controlled stretch of the map. Each sheet
// uses one checkout and one detail level. Use an earlier tree for the old
// sheets, with its own src, the matching public and npm ci installed.
//   CHROME=/usr/bin/chromium node scripts/destroyer-shot.mjs old /path/to/earlier/tree
//   CHROME=/usr/bin/chromium node scripts/destroyer-shot.mjs new
// The sheet, audit and each view’s renderer.info go in the evidence folder.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const [edition = 'new', from = '.'] = process.argv.slice(2);
if (!['old', 'new'].includes(edition)) throw new Error('Choose old or new');
const out = 'docs/superpowers/evidence/destroyer-hull';
const w = 960;
const h = 480;
// Eyes and aims in the original mesh’s metre frame, vertical field of view,
// direction to the key and throttle. The first and last use the same sun.
const sun = [-0.75, 0.42, -0.5];
const poses = [
  ['Bow in sunlight', [-1600, 820, -1500], [0, 60, 135], 27, sun, 1],
  ['The seven drives', [870, 580, 2200], [0, 100, 380], 29, [0.82, 0.48, 0.44], 0.5],
  ['The tower’s shadow', [580, 405, 240], [0, 174, 410], 36, [-0.7, 0.5, 0.5], 1],
  ['Bridge and plating', [-278, 235, 197], [0, 230, 485], 37, sun, 0],
  ['Side trench', [-442, 26, 21], [-250, 0, 72], 34, [-0.3, 0.68, -0.9], 1],
  ['Ventral bay in shade', [330, -485, -300], [0, -100, -85], 42, sun, 1],
];

// Keep the exact same modules as a visit, including Vite’s transforms and
// three’s shared shader chunks. No extra page or debug hooks in the site.
const stage = `
import * as THREE from 'three';
import { detailLevel } from '/src/lib/detail.js';
import { joinPicture } from '/src/lib/three/picture.js';
import { buildShip, DESTROYER_HULL } from '/src/components/universe/shipModels.js';
import { heroFile, loadHeroModel } from '/src/components/universe/heroModel.js';
import { createEngines } from '/src/components/universe/engines.js';
import { createShipExhaust } from '/src/components/universe/shipExhaust.js';
import { createSpaceLight } from '/src/components/universe/spaceLight.js';
import { createPost, createSpaceEnvironment, MAP_LENS } from '/src/components/universe/post.js';
import { KEY } from '/src/components/universe/lighting.js';
import { readSkyLevel } from '/src/components/universe/skyLevel.js';

const detail = detailLevel();
const small = detail === 'low';
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
renderer.setSize(${w}, ${h});
const camera = new THREE.PerspectiveCamera(30, ${w / h}, 0.03, 300);
const scene = new THREE.Scene();
const map = new THREE.Group();
const key = new THREE.DirectionalLight('#fff8f0', KEY);
scene.add(map, key);
const house = joinPicture({ renderer, scene, tier: detail, space: true, shadows: false, toneMap: false });
const texture = async (name) => {
  const t = await new THREE.TextureLoader().loadAsync('/textures/universe/' + name + '.webp');
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const [sky, backdrop, model] = await Promise.all([
  texture('sky-glow-sm'), texture(small ? 'sky-sm' : 'sky-hq'),
  loadHeroModel(heroFile('destroyer', DESTROYER_HULL, detail)),
]);
if (!model) throw new Error('No player hull loaded');
backdrop.mapping = THREE.EquirectangularReflectionMapping;
scene.background = backdrop;
const own = readSkyLevel(sky, KEY);
scene.environment = createSpaceEnvironment(renderer, sky, { joined: true }).make().texture;
const ship = buildShip('destroyer');
map.add(ship.group);
const engines = createEngines({ parent: map, clock: () => 0 });
const exhaust = createShipExhaust({ parent: map, engines, small });
exhaust.mount('destroyer', ship);
const light = createSpaceLight({
  renderer, scene, map, camera, house, key, sky, detail,
  skyLevel: () => own, hero: () => ship.group, worlds: { near: () => [] },
  engine: () => exhaust, blasts: { glows: () => [] },
});
ship.dress(model);
house.adopt(model);
if (!ship.mount(model)) throw new Error('Mount failed');
exhaust.mounted();
const post = createPost(renderer, scene, camera, { small, upscale: true, chain: true, film: true });
post.setToe(...MAP_LENS.toe);
post.contrast(MAP_LENS.contrast);
post.exposure(house.exposure);
renderer.info.autoReset = false;

// Snapshot the actual bound layers after the livery, throttle and shadow
// pass. The GLB’s mesh and instance colours are independent attributes.
function audit() {
  if (!scene.environment || !own?.every(c => c > 0) || !light.probe.sh.coefficients[0].length()) throw new Error('No sky light');
  if (!renderer.shadowMap.enabled || !key.shadow.map) throw new Error('No key shadow');
  const rows = [];
  model.traverse((o) => {
    if (!o.isMesh || o.userData.imperialExhaust) return;
    const a = o.geometry.attributes;
    for (const m of [o.material].flat()) {
      const slots = {};
      for (const [name, t] of Object.entries(m)) {
        if (!t?.isTexture) continue;
        slots[name] = [t.image.width, t.image.height, t.colorSpace || 'linear', 'uv' + (t.channel || ''), t.anisotropy];
      }
      rows.push({
        mesh: o.name, material: m.name, instances: o.count ?? 1,
        uv: Object.keys(a).filter((k) => k.startsWith('uv')), vertexColour: Boolean(a.color && m.vertexColors),
        instanceColour: Boolean(o.instanceColor), aoAttribute: Boolean(a._ao && m.defines.SL_AO != null),
        colour: m.color.toArray(), roughness: m.roughness, metalness: m.metalness,
        emissive: m.emissive?.toArray(), strength: m.emissiveIntensity,
        environment: m.envMapIntensity, cast: o.castShadow, receive: o.receiveShadow, slots,
      });
    }
  });
  return { detail, exposure: house.exposure, sky: own, environment: scene.environmentIntensity, shadowSize: key.shadow.mapSize.x, rows };
}
const at = (p) => new THREE.Vector3(...p).applyMatrix4(model.matrixWorld);
window.view = ([title, eye, aim, fov, dir, throttle], first) => {
  map.position.set(0, 0, 0);
  map.updateMatrixWorld(true);
  map.position.copy(at(eye)).negate();
  camera.lookAt(at(aim).add(map.position));
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  map.updateMatrixWorld(true);
  key.position.set(...dir).setLength(200);
  ship.setThrottle(throttle);
  exhaust.set(throttle, 0);
  exhaust.update(0, 0, camera);
  engines.update(0, camera, ${h});
  exhaust.update(0, 0, camera);
  light.frame();
  renderer.info.reset();
  light.draw(() => post.render(${w}, ${h}));
  const { calls, triangles } = renderer.info.render;
  return {
    png: renderer.domElement.toDataURL(), info: { title, calls, triangles },
    audit: first ? audit() : null,
  };
};
`;

const server = await createServer({
  root: resolve(from), configFile: false, logLevel: 'error',
  server: { host: '127.0.0.1', port: 5239, watch: null, hmr: false },
  cacheDir: 'node_modules/.vite-destroyer',
  optimizeDeps: { noDiscovery: true, include: ['three', 'react', 'react-dom', 'react-router-dom', 'react/jsx-runtime', 'cookie'] },
  plugins: [{
    name: 'destroyer-check',
    configureServer(vite) {
      vite.middlewares.use('/hull.html', (_, res) => {
        res.setHeader('Content-Type', 'text/html');
        res.end('<link rel="icon" href="data:,">');
      });
    },
    resolveId(id) { if (id === '/stage.js') return join(resolve(from), 'stage.js'); },
    load(id) { if (id === join(resolve(from), 'stage.js')) return stage; },
  }],
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

function label(title, side, height, large = false) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}">
    <rect width="100%" height="100%" fill="#101820"/>
    <text x="24" y="${height / 2 + 7}" fill="#f5f9ff" font-family="DejaVu Sans" font-size="${large ? 26 : 20}" font-weight="bold">${title}</text>
    <text x="${w - 24}" y="${height / 2 + 6}" fill="#9ac6da" text-anchor="end" font-family="DejaVu Sans" font-size="17">${side}</text>
  </svg>`);
}

async function capture(detail) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') { console.error(m.text()); errors.push(m.text()); } });
  await page.goto(`${server.resolvedUrls.local[0]}hull.html?quality=${detail}&calibrate=off`);
  await page.evaluate(() => import('/stage.js').then(() => true));
  const layers = [];
  let top = 0;
  function add(input, height) {
    layers.push({ input, left: 0, top });
    top += height;
  }
  const title = detail === 'ultra' ? 'Ultra' : 'Low';
  const revision = edition === 'new' ? 'New' : 'Old';
  add(label('Imperial II   /   ' + title, revision + '     ·     Hull lighting', 80, true), 80);
  const views = [];
  let audit;
  for (const [i, pose] of poses.entries()) {
    const shot = await page.evaluate(([p, first]) => window.view(p, first), [pose, i === 0]);
    if (errors.length) throw new Error(errors.join('\n'));
    if (i === 0) audit = shot.audit;
    console.log(edition, detail, shot.info);
    views.push(shot.info);
    add(label(`0${i + 1}     ${pose[0]}`, `${pose[3]}° vertical     ·     ${100 * pose[5]}% throttle`, 52), 52);
    add(Buffer.from(shot.png.split(',')[1], 'base64'), h);
  }
  const files = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.glb') || r.name.endsWith('destroyerAO.bin')).map((r) => [new URL(r.name).pathname, r.decodedBodySize]));
  await page.close();
  if (audit.detail !== detail || !files.length) throw new Error('Unexpected ship detail or download');
  if (edition === 'new') {
    const hull = audit.rows.find((m) => m.mesh === 'Hull');
    const size = detail === 'ultra' ? 8192 : 512;
    if (hull?.slots.map?.[0] !== size || !hull.vertexColour || !hull.aoAttribute) throw new Error('Missing plate layer');
    if (audit.rows.some((m) => !(m.cast && m.receive && m.environment > 0))) throw new Error('Unlit mesh');
  }
  const path = join(out, edition + '-' + detail);
  await writeFile(path + '.json', JSON.stringify({ files, ...audit, views }, null, 2) + '\n');
  await sharp({ create: { width: w, height: top, channels: 3, background: '#101820' } })
    .composite(layers).webp({ quality: 88 }).toFile(path + '.webp');
  // The same patch on the lit deck of view 1, on the final sheet.
  const pixels = await sharp(path + '.webp').extract({ left: 438, top: 132 + 245, width: 172, height: 52 }).removeAlpha().raw().toBuffer();
  let luma = 0;
  let bright = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const y = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    luma += y;
    if (y > 220) bright++;
  }
  console.log(path, 'mean deck luma', Math.round(luma * 3 / pixels.length), 'above 220', (bright * 300 / pixels.length).toFixed(2) + '%');
}

try {
  await server.listen();
  await mkdir(out, { recursive: true });
  for (const level of ['ultra', 'low']) await capture(level);
} finally {
  await browser.close();
  await server.close();
}
