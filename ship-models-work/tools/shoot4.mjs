// shoot4.mjs <out-dir> <name=url-or-abs-path> …   four views of each GLB (front 3/4, side, top, rear 3/4), even light, grey ground
// prints one JSON line per ship: triangles, materials, map sizes per slot, true length (longest box side, file units)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const ROOT = '/home/user/tilakpatell.com';
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const [out, ...pairs] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const SIZE = +(process.env.SIZE ?? 512);
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.html': 'text/html' };
const page = `<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(${SIZE}, ${SIZE}); r.setClearColor(0x9aa0a6); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(r.domElement);
const pm = new THREE.PMREMGenerator(r); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const ktx = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(r);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
const VIEWS = [[0.75, 0.35], [Math.PI / 2, 0.02], [0.001, Math.PI / 2 - 0.001], [Math.PI + 0.75, 0.3]];
window.shoot = async (url) => {
  const scene = new THREE.Scene(); scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
  const g = (await loader.loadAsync(url)).scene; scene.add(g);
  g.updateMatrixWorld(true);
  let tris = 0; const mats = new Set(); const maps = {};
  g.traverse((o) => { if (!o.isMesh) return; const ix = o.geometry.index; tris += (ix ? ix.count : o.geometry.attributes.position.count) / 3;
    for (const m of [].concat(o.material)) { mats.add(m);
      for (const [k, s] of [['color', 'map'], ['normal', 'normalMap'], ['rough', 'roughnessMap'], ['metal', 'metalnessMap'], ['ao', 'aoMap'], ['emit', 'emissiveMap']]) { const t = m[s]; if (t?.image) maps[k] = Math.max(maps[k] ?? 0, t.image.width ?? 0); } } });
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), s = sz.length();
  const shots = [];
  for (const [az, el] of VIEWS) {
    const cam = new THREE.PerspectiveCamera(24, 1, s / 200, s * 20); const d = s * 2.25;
    cam.position.set(c.x + d * Math.cos(el) * Math.sin(az), c.y + d * Math.sin(el), c.z + d * Math.cos(el) * Math.cos(az));
    if (el > 1.5) cam.up.set(0, 0, -1); cam.lookAt(c);
    r.render(scene, cam); shots.push(r.domElement.toDataURL('image/jpeg', 0.9));
  }
  return { shots, tris: Math.round(tris), materials: mats.size, maps, size: [sz.x, sz.y, sz.z].map((v) => +v.toFixed(2)) };
};
window.ready = true;
</script></body>`;
const files = {};
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(page);
  let f = u.startsWith('/node_modules/') ? path.join(ROOT, u) : u.startsWith('/abs/') ? files[u] : path.join(ROOT, 'public', u);
  if (!f || !fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.error('page error', e.message.slice(0, 200)));
await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction('window.ready');
for (const pair of pairs) {
  const i = pair.indexOf('='); const n = pair.slice(0, i); let u = pair.slice(i + 1);
  if (u.startsWith('/') && !u.startsWith('/models/')) { files[`/abs/${n}.glb`] = u; u = `/abs/${n}.glb`; }
  try {
    const r = await p.evaluate((x) => window.shoot(x), u);
    r.shots.forEach((d, k) => fs.writeFileSync(path.join(out, `${n}-${k}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
    delete r.shots; console.log(JSON.stringify({ n, u: pair.slice(i + 1), ...r }));
  } catch (e) { console.log(JSON.stringify({ n, u, error: e.message.slice(0, 160) })); }
}
await b.close(); srv.close();
