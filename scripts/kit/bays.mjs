// Bakes the city's bays (src/components/invincible/world/bays.js): each a
// 4 m by 3 m storey of the Downtown City MegaKit's wall, its modules from
// public/kit/city/ pictured face-on (an orthographic camera looking at
// their fronts) in headless Chromium, three passes a bay: the colour (the
// materials' maps and colours, unlit), the normals (the modules' geometry
// and their normal maps, in the wall's frame) and where the glass is (its
// glass and interiors, and any hole in the wall). Into
// two sheets: bays.webp (colour, the glass in its alpha) and bays-n.webp.
//
//   node scripts/kit/bays.mjs            (writes public/kit/city/bays.webp and bays-n.webp)
//
// Needs no server: three and the GLBs are served to the page from disk.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { BAY, BAYS, CELL, SHEET } from '../../src/components/invincible/world/bays.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const kit = join(root, 'public/kit/city');
const manifest = JSON.parse(readFileSync(join(kit, 'index.json'), 'utf8'));
const chrome = process.env.CHROME ?? '/opt/pw-browsers/chromium';
const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e));
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.route('http://bake.local/**', (route) => {
  const path = new URL(route.request().url()).pathname;
  const file = path.startsWith('/three/') ? join(root, 'node_modules', path) : path.startsWith('/kit/') ? join(kit, path.slice(5)) : null;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body></body>' });
  if (!file) return route.fulfill({ status: 404 });
  return route.fulfill({ body: readFileSync(file), contentType: file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
});
await page.goto('http://bake.local/');
const files = [...new Set(BAYS.flatMap((b) => b.parts.map(([m]) => manifest.models[m]?.file)))];
if (files.includes(undefined)) throw new Error('a bay names a model the kit has not got');
const shots = await page.evaluate(
  async ({ BAYS, BAY, CELL, files }) => {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const models = new Map();
    for (const f of files) {
      const g = await loader.loadAsync(`/kit/${f}`);
      for (const n of g.scene.children) if (!n.name.endsWith('lod1')) models.set(n.name, n);
    }
    const W = BAY.w * CELL;
    const H = BAY.h * CELL;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const camera = new THREE.OrthographicCamera(-BAY.w / 2, BAY.w / 2, BAY.h, 0, 0.01, 10);
    camera.position.set(0, 0, 5);
    const glassy = (m) => /Glass|FakeInterior/.test(m?.name ?? '');
    const out = [];
    for (const bay of BAYS) {
      const scene = new THREE.Scene();
      for (const [name, x, y = 0] of bay.parts) {
        // (in a holder: the node's own transform is the import's move and scale back to metres)
        const holder = new THREE.Group();
        holder.add(models.get(name).clone(true));
        holder.position.set(x, y, 0);
        scene.add(holder);
      }
      const meshes = [];
      scene.traverse((o) => o.isMesh && meshes.push(o));
      const keep = meshes.map((o) => o.material);
      const pass = (make, clear) => {
        meshes.forEach((o, i) => (o.material = make(keep[i])));
        renderer.setClearColor(clear[0], clear[1]);
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      };
      const colour = pass((m) => new THREE.MeshBasicMaterial({ map: m.map ?? null, color: m.color ?? 0xffffff, side: THREE.DoubleSide }), [0x808080, 1]);
      const normal = pass((m) => new THREE.MeshNormalMaterial({ normalMap: m.normalMap ?? null, normalScale: m.normalScale ?? new THREE.Vector2(1, 1), side: THREE.DoubleSide }), [0x8080ff, 1]);
      const glass = pass((m) => new THREE.MeshBasicMaterial({ color: glassy(m) ? 0xffffff : 0x000000, side: THREE.DoubleSide }), [0xffffff, 1]); // (a hole in the wall is a window too)
      out.push({ colour, normal, glass });
    }
    return out;
  },
  { BAYS, BAY, CELL, files },
);
await browser.close();

const png = (url) => Buffer.from(url.split(',')[1], 'base64');
const W = BAY.w * CELL;
const H = BAY.h * CELL;
const sheet = { colour: [], normal: [] };
for (let i = 0; i < shots.length; i++) {
  const left = (i % SHEET.cols) * W;
  const top = Math.floor(i / SHEET.cols) * H;
  const rgb = await sharp(png(shots[i].colour)).removeAlpha().raw().toBuffer();
  const mask = await sharp(png(shots[i].glass)).removeAlpha().extractChannel(0).raw().toBuffer();
  const rgba = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    rgba[p * 4] = rgb[p * 3];
    rgba[p * 4 + 1] = rgb[p * 3 + 1];
    rgba[p * 4 + 2] = rgb[p * 3 + 2];
    rgba[p * 4 + 3] = 255 - mask[p]; // (the wall opaque, the glass 0)
  }
  sheet.colour.push({ input: await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), left, top });
  sheet.normal.push({ input: png(shots[i].normal), left, top });
}
const blank = (bg) => sharp({ create: { width: SHEET.w, height: SHEET.h, channels: 4, background: bg } });
writeFileSync(join(kit, 'bays.webp'), await blank({ r: 128, g: 128, b: 128, alpha: 0 }).composite(sheet.colour).webp({ quality: 88, alphaQuality: 100 }).toBuffer());
writeFileSync(join(kit, 'bays-n.webp'), await blank({ r: 128, g: 128, b: 255, alpha: 1 }).composite(sheet.normal).removeAlpha().webp({ quality: 92 }).toBuffer());
console.log(`${shots.length} bays → public/kit/city/bays.webp, bays-n.webp (${SHEET.w}×${SHEET.h})`);
