// aobake.mjs <in.glb> <out.glb> [--size 2048] [--dirs 160] [--rough 0.25]
// Bakes ambient occlusion into the model's own UV layout and adds it as the occlusion map (glTF: R of occlusionTexture).
// How: the mesh is rasterised in UV space to a world-position and normal texture; then for each of `dirs` directions over the
// sphere an orthographic depth map of the whole model is drawn, and each texel adds cos(n,d) if nothing stands between it and
// the outside along d. The sum, normalised, is the occlusion; seams are dilated. With --rough k, the metal-rough map's roughness
// (G) is raised by k*(1-ao) in crevices (grime collects where it is occluded), so roughness varies with the form, not uniformly.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const ROOT = '/home/user/tilakpatell.com';
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const { io } = await import(`${ROOT}/scripts/gen3d/web.mjs`);
const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : Number(argv[i + 1]); };
const [inp, outp] = argv;
const SIZE = flag('size', 2048), DIRS = flag('dirs', 160), ROUGH = flag('rough', 0);
const TMP = '/tmp/claude-0/s/460169544939/scratchpad/ao';
fs.mkdirSync(TMP, { recursive: true });
const page = `<!doctype html><body><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(new KTX2Loader().setTranscoderPath('/node_modules/three/examples/jsm/libs/basis/').detectSupport(r));
window.bake = async (url, S, D) => {
  const g = (await loader.loadAsync(url)).scene; g.updateMatrixWorld(true);
  const meshes = []; g.traverse((o) => { if (o.isMesh && o.geometry.attributes.uv) meshes.push(o); });
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), rad = box.getSize(new THREE.Vector3()).length() / 2;
  const rt = (fmt) => new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const posRT = rt(), nrmRT = rt(), accA = rt(), accB = rt();
  const uvVert = 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = vec4(uv*2.-1., 0., 1.); }';
  const uvScene = new THREE.Scene();
  const posMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: 'varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(vW, 1.); }', side: THREE.DoubleSide });
  const nrmMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: 'varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = vec4(normalize(vN), 1.); }', side: THREE.DoubleSide });
  for (const m of meshes) { const u = new THREE.Mesh(m.geometry, posMat); u.matrixAutoUpdate = false; u.matrix.copy(m.matrixWorld); u.matrixWorld.copy(m.matrixWorld); u.frustumCulled = false; uvScene.add(u); }
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  r.setClearColor(0x000000, 0);
  uvScene.overrideMaterial = posMat; r.setRenderTarget(posRT); r.clear(); r.render(uvScene, flat);
  uvScene.overrideMaterial = nrmMat; r.setRenderTarget(nrmRT); r.clear(); r.render(uvScene, flat);
  // depth from each direction
  const DS = 2048;
  const depthRT = new THREE.WebGLRenderTarget(DS, DS, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const depthScene = new THREE.Scene(); const depthMat = new THREE.ShaderMaterial({ vertexShader: 'varying float vZ; void main(){ vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); vZ = p.z*.5+.5; gl_Position = p; }', fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(vZ,0.,0.,1.); }', side: THREE.DoubleSide });
  for (const m of meshes) { const u = new THREE.Mesh(m.geometry, depthMat); u.matrixAutoUpdate = false; u.matrix.copy(m.matrixWorld); u.matrixWorld.copy(m.matrixWorld); u.frustumCulled = false; depthScene.add(u); }
  const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0.01, rad * 4);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { pos: { value: posRT.texture }, nrm: { value: nrmRT.texture }, depth: { value: depthRT.texture }, prev: { value: null }, vp: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, bias: { value: rad * 0.004 }, texel: { value: 1 / DS } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: \`uniform sampler2D pos, nrm, depth, prev; uniform mat4 vp; uniform vec3 dir; uniform float bias, texel; varying vec2 vUv;
      void main(){ vec4 P = texture2D(pos, vUv); vec4 acc = texture2D(prev, vUv); if (P.a < .5) { gl_FragColor = acc; return; }
        vec3 n = texture2D(nrm, vUv).xyz; float w = dot(n, dir); vec3 p = P.xyz + n*bias + dir*bias;
        vec4 q = vp*vec4(p,1.); vec3 s = q.xyz/q.w*.5+.5; float vis = 0.; float tot = 0.;
        for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) { float d = texture2D(depth, s.xy+vec2(i,j)*texel).r; vis += (s.z <= d + 1e-5) ? 1. : 0.; tot += 1.; }
        vis /= tot; float wn = max(w, 0.); gl_FragColor = acc + vec4(wn*vis, wn, 0., 0.); }\` }));
  const qScene = new THREE.Scene(); qScene.add(quad);
  let a = accA, b = accB; r.setRenderTarget(a); r.clear(); r.setRenderTarget(b); r.clear();
  for (let i = 0; i < D; i++) {
    const y = 1 - (2 * (i + 0.5)) / D, rr = Math.sqrt(1 - y * y), th = i * 2.39996323;
    const d = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
    cam.position.copy(c).addScaledVector(d, rad * 2); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    r.setClearColor(0xffffff, 1); r.setRenderTarget(depthRT); r.clear(); r.render(depthScene, cam); r.setClearColor(0x000000, 0);
    quad.material.uniforms.vp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); quad.material.uniforms.dir.value.copy(d); quad.material.uniforms.prev.value = a.texture;
    r.setRenderTarget(b); r.render(qScene, flat); [a, b] = [b, a];
  }
  const px = new Float32Array(S * S * 4); r.readRenderTargetPixels(a, 0, 0, S, S, px);
  const cov = new Float32Array(S * S * 4); r.readRenderTargetPixels(posRT, 0, 0, S, S, cov);
  const out = new Uint8Array(S * S); const has = new Uint8Array(S * S);
  for (let k = 0; k < S * S; k++) if (cov[k * 4 + 3] > 0.5 && px[k * 4 + 1] > 0) { out[k] = Math.round(255 * Math.min(1, Math.pow(px[k * 4] / px[k * 4 + 1], 0.8))); has[k] = 1; }
  // dilate 8 texels so the seams don't sample black
  for (let pass = 0; pass < 8; pass++) { const nh = has.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; if (has[k]) continue; let s = 0, n = 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue; const kk = yy * S + xx; if (has[kk]) { s += out[kk]; n++; } } if (n) { out[k] = s / n; nh[k] = 1; } } has.set(nh); }
  for (let k = 0; k < S * S; k++) if (!has[k]) out[k] = 255;
  let mean = 0; for (let k = 0; k < S * S; k++) mean += out[k]; mean /= S * S;
  return { ao: Array.from(out), mean, meshes: meshes.length };
};
window.ready = true;
</script></body>`;
const files = {};
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') return s.writeHead(200, { 'content-type': 'text/html' }).end(page);
  const f = u.startsWith('/node_modules/') ? path.join(ROOT, u) : files[u];
  if (!f || !fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
files['/in.glb'] = path.resolve(inp);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.error('page error', e.message.slice(0, 300)));
await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction('window.ready');
const t0 = Date.now();
const res = await p.evaluate(([S, D]) => window.bake('/in.glb', S, D), [SIZE, DIRS]);
await b.close(); srv.close();
// the readback's first row is uv.y = 0, which is a glTF image's first (top) row: written as read, no flip
const raw = Buffer.from(res.ao);
fs.writeFileSync(`${TMP}/ao.gray`, raw);
execFileSync('convert', ['-size', `${SIZE}x${SIZE}`, '-depth', '8', `gray:${TMP}/ao.gray`, `${TMP}/ao.png`]);
console.log(`ao: ${res.meshes} meshes, ${DIRS} directions, ${SIZE}px, mean ${(res.mean / 255).toFixed(3)}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
// into the file: occlusion on every material, UV 0; optional roughness breakup from the occlusion
const nio = await io(); const doc = await nio.read(inp);
execFileSync('convert', [`${TMP}/ao.png`, '-quality', '90', `${TMP}/ao.webp`]);
const aoTex = doc.createTexture('occlusion').setImage(fs.readFileSync(`${TMP}/ao.webp`)).setMimeType('image/webp');
const done = new Set();
for (const m of doc.getRoot().listMaterials()) {
  m.setOcclusionTexture(aoTex).setOcclusionStrength(1);
  const mr = m.getMetallicRoughnessTexture();
  if (ROUGH && mr && !done.has(mr)) {
    done.add(mr);
    const ext = mr.getMimeType().split('/')[1]; fs.writeFileSync(`${TMP}/mr.${ext}`, mr.getImage());
    const [w] = execFileSync('identify', ['-format', '%w', `${TMP}/mr.${ext}`]).toString().split(' ');
    // G' = G + k*(1-ao): the green channel only, the occlusion resized to the map
    execFileSync('convert', [`${TMP}/mr.${ext}`, '(', `${TMP}/ao.png`, '-resize', `${w}x${w}!`, '-negate', '-evaluate', 'multiply', String(ROUGH), ')', '-channel', 'G', '-compose', 'plus', '-composite', '+channel', '-quality', '92', `${TMP}/mr2.webp`]);
    mr.setImage(fs.readFileSync(`${TMP}/mr2.webp`)).setMimeType('image/webp');
  }
}
await nio.write(outp, doc);
console.log('wrote', outp);
