// census sheets: node shoot.mjs <specs.json> <outdir>
// spec: { name, body: url, clips: [url...], idle, walk, action, title }
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/user/tilakpatell.com/')('playwright');
const ROOT = '/home/user/tilakpatell.com', DL = '/tmp/claude-0/s/213840790994/scratchpad';
const [specFile, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const specs = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const only = process.env.ONLY?.split(',');
const page = `<!doctype html><body style="margin:0;background:#888"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { closeLoop } from '/src/lib/three/loopSeam.js';
const T = 448;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(T, T); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.appendChild(r.domElement);
const ktx = new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(r);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
window.shoot = async (s) => {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9aa3ad); scene.environment = env; scene.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight(0xfff4e8, 2.6); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.2); rim.position.set(-3, 2.5, -3); scene.add(rim);
  const gl = await loader.loadAsync(s.body); const g = gl.scene; scene.add(g);
  const tr = g.getObjectByName('AITrajectory'); if (tr) { tr.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2); }
  if (s.yaw) g.rotation.y = s.yaw;
  // a 1.8 m man beside, a plain pole
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.8, 0.04), new THREE.MeshStandardMaterial({ color: 0xff2266 })); pole.position.set(0.7, 0.9, -0.7); scene.add(pole);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ color: 0x6d7178, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const clips = {}; for (const a of gl.animations) clips[a.name] = a;
  for (const u of s.clips ?? []) { try { const c = await loader.loadAsync(u); for (const a of c.animations) { clips[a.name] = a; if (s.alias?.[u]) clips[s.alias[u]] = a; } } catch (e) {} }
  if (s.close) for (const n of [s.idle, s.walk, s.run, ...(s.loops ?? [])]) if (n && clips[n]) closeLoop(clips[n]);
  // seam strip: the last three frames of the walk and its first, side on
  const bones = {}; g.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const skinned = []; g.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); o.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(g);
  const res = { clipNames: Object.keys(clips), tiles: {}, seams: {}, notes: [] };
  const pose = (name, t) => { mixer.stopAllAction(); const c = clips[name]; if (!c) return false; const a = mixer.clipAction(c); a.reset().play(); mixer.setTime(t); g.updateMatrixWorld(true); return c; };
  const bbox = () => { const b = new THREE.Box3(); for (const m of skinned) { m.computeBoundingBox(); const bb = m.boundingBox.clone().applyMatrix4(m.matrixWorld); b.union(bb); } if (b.isEmpty()) b.setFromObject(g); return b; };
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const shot = (key, at, from, h) => { cam.position.copy(at).add(from); cam.lookAt(at); cam.fov = h; cam.updateProjectionMatrix(); r.render(scene, cam); res.tiles[key] = r.domElement.toDataURL('image/jpeg', 0.88); };
  const bonePos = (n) => (bones[n] ? bones[n].getWorldPosition(new THREE.Vector3()) : null);
  // idle frame
  const idleName = s.idle && clips[s.idle] ? s.idle : null;
  if (idleName) pose(idleName, 0); else { res.notes.push('no idle: bind pose'); g.updateMatrixWorld(true); }
  const b = bbox(); const H = b.max.y - b.min.y; res.height = +H.toFixed(2); res.minY = +b.min.y.toFixed(2);
  const mid = new THREE.Vector3(0, b.min.y + H / 2, 0); const d = Math.max(H, 1.8) * 2.0;
  shot('front', mid, new THREE.Vector3(0, 0, d), 32); shot('side', mid, new THREE.Vector3(d, 0, 0), 32); shot('back', mid, new THREE.Vector3(0, 0, -d), 32);
  const head = bonePos(s.headBone ?? 'Head') ?? new THREE.Vector3(0, b.max.y - H * 0.07, 0);
  shot('face', head.clone().add(new THREE.Vector3(0, H * 0.02, 0)), new THREE.Vector3(0.25, 0.05, 0.9).multiplyScalar(Math.max(H, 1) / 1.8), 18);
  const hand = bonePos(s.handBone ?? 'RightHand');
  if (hand) shot('hand', hand, new THREE.Vector3(0.25, 0.1, 0.6).multiplyScalar(Math.max(H, 1) / 1.8), 22);
  // arms out? (T-pose: hands at shoulder height, far apart)
  const lh = bonePos('LeftHand'), rh = bonePos('RightHand');
  if (lh && rh) { res.handSpan = +lh.distanceTo(rh).toFixed(2); res.handY = +(((lh.y + rh.y) / 2 - b.min.y) / H).toFixed(2); }
  // walk frames + action
  for (const [k, name, n] of [['walk', s.walk, s.nWalk ?? 4], ['run', s.run, 1], ['action', s.action, s.nAct ?? 4]]) {
    if (!name || !clips[name]) { if (name) res.notes.push('missing clip ' + name); continue; }
    const c = clips[name];
    for (let i = 0; i < n; i++) { pose(name, c.duration * (n === 1 ? 0.3 : i / n)); const bb = bbox(); const m2 = new THREE.Vector3(0, b.min.y + H / 2, 0); shot(k + i, m2, k === 'walk' || k === 'run' ? new THREE.Vector3(d, 0, 0) : new THREE.Vector3(d * 0.6, 0, d * 0.8), 32); }
  }
  if (s.strip && clips[s.strip]) { const c = clips[s.strip]; const fr = 1 / 30; [c.duration - 3 * fr, c.duration - 2 * fr, c.duration - fr, 0, fr].forEach((t, i) => { mixer.stopAllAction(); const a = mixer.clipAction(c); a.reset().play(); mixer.setTime(Math.max(0, t)); g.updateMatrixWorld(true); shot('seam' + i, new THREE.Vector3(0, b.min.y + H / 2, 0), new THREE.Vector3(d, 0, 0), 32); }); }
  // loop seams for each named clip: worst bone angle between first and last frame (degrees)
  for (const name of [s.idle, s.walk, s.run, ...(s.loops ?? [])]) {
    if (!name || !clips[name]) continue; const c = clips[name];
    let worst = 0, wb = '';
    for (const tk of c.tracks) { if (!tk.name.endsWith('.quaternion')) continue; const v = tk.values, n = v.length; if (n < 8) continue; qa.fromArray(v, 0); qb.fromArray(v, n - 4); const ang = qa.angleTo(qb) * 180 / Math.PI; if (ang > worst) { worst = ang; wb = tk.name.split('.')[0]; } }
    res.seams[name] = [+worst.toFixed(1), wb, +c.duration.toFixed(2)];
  }
  scene.traverse((o) => { o.geometry?.dispose?.(); }); return res;
};
window.ready = true;
</script></body>`;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const f = u.startsWith('/src/') ? path.join(ROOT, u) : u.startsWith('/node_modules/') ? path.join(ROOT, u) : u.startsWith('/dl/') ? path.join(DL, u) : path.join(ROOT, 'public', u);
  if (!fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction('window.ready');
const results = fs.existsSync(`${out}/results.json`) ? JSON.parse(fs.readFileSync(`${out}/results.json`, 'utf8')) : {};
for (const s of specs) {
  if (only && !only.includes(s.name)) continue;
  try {
    const t0 = Date.now(); const res = await p.evaluate((s) => window.shoot(s), s);
    fs.mkdirSync(`${out}/${s.name}`, { recursive: true });
    for (const [k, d] of Object.entries(res.tiles)) fs.writeFileSync(`${out}/${s.name}/${k}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
    delete res.tiles; results[s.name] = res; fs.writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1));
    console.log(s.name, `${((Date.now() - t0) / 1000).toFixed(0)}s`, JSON.stringify({ h: res.height, seams: res.seams, notes: res.notes, span: res.handSpan, hy: res.handY }));
  } catch (e) { console.log(s.name, 'FAILED', e.message.slice(0, 300)); }
}
await b.close(); srv.close();
