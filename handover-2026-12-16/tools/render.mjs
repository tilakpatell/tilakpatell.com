// A reference picture of each ship as the owner's own model draws it (three-quarter view, even light, white ground).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = '/home/user/tilakpatell.com';
const SHIPS = { executor: 'galaxy/executor.glb', shuttle: 'galaxy/shuttle.glb', lightcruiser: 'galaxy/lightcruiser.glb', gozanti: 'galaxy/gozanti.glb', lucrehulk: 'galaxy/lucrehulk.glb', coreship: 'galaxy/coreship.glb', acclamator: 'galaxy/acclamator.glb', freighter: 'galaxy/freighter.glb', transport: 'galaxy/transport.glb', ig2000: 'galaxy/ig2000.glb', nebulon: 'galaxy/hq/nebulon.glb', 'death-star': 'universe/death-star.hq.glb' };
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.html': 'text/html' };
const page = `<!doctype html><body style="margin:0;background:#fff"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1536, 1536); r.setClearColor(0xffffff); r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
const ktx = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(r);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
window.shoot = async (url, az, el) => {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xbbbbbb, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(3, 5, 4); scene.add(key);
  const g = (await loader.loadAsync(url)).scene; scene.add(g);
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
  const cam = new THREE.PerspectiveCamera(28, 1, s / 100, s * 20);
  cam.position.set(c.x + s * 2.3 * Math.cos(el) * Math.sin(az), c.y + s * 2.3 * Math.sin(el), c.z + s * 2.3 * Math.cos(el) * Math.cos(az)); cam.lookAt(c);
  r.render(scene, cam); return r.domElement.toDataURL('image/jpeg', 0.93);
};
window.ready = true;
</script></body>`;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const f = u.startsWith('/node_modules/') ? path.join(ROOT, u) : path.join(ROOT, 'public', u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction('window.ready');
for (const [n, f] of Object.entries(SHIPS)) {
  try { const d = await p.evaluate(([u]) => window.shoot(u, 0.75, 0.42), [`/models/${f}`]); fs.writeFileSync(`refs/${n}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log(n, (fs.statSync(`refs/${n}.jpg`).size / 1024).toFixed(0) + ' KB'); }
  catch (e) { console.log(n, 'FAILED', e.message.slice(0, 200)); }
}
await b.close(); srv.close();
