// The new side of scripts/planet-engine-proof.mjs: the new planet engine
// (src/astra/planet/) on three's node renderer (WebGPURenderer, WebGL2 where
// WebGPU is missing; the DECISION, #3001 7777557305), from the very cameras
// the old side's Astra draws from: Astra's own nav places them (`place` as
// the cover proof's), with no Astra renderer behind it.
//
// The sky here is three's TSL SkyMesh, drawn in the eye's local frame, until
// the air lane's air is in TSL; above 150 km it is left out (space). The
// ground is one plain physically based material until the ground layers'
// surface is plugged in: this page proves the geometry and its cost.
//
//   ?at=<address>&side=new&tier=ultra|low&elevate=<Astra's switches>
//   window.proof: as ./host.js's (place, settled, time, frames, ready, terrain, errors), and picture() → a PNG data URL
//     taken in the next frame, right after it is drawn; time(n) → { median (wall ms,
//     to the chip's finish), gpuMedian (the renderer's timestamp query, ms, or null), frames, calls, triangles, engine }
import { assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { astraWorld } from './src/planet/astraWorld.js';
import { createGround } from './src/planet/mesh.js';
import { DirectionalLight, HemisphereLight, Matrix3, Matrix4, NeutralToneMapping, PerspectiveCamera, Quaternion, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';

const q = new URLSearchParams(window.location.search);
const tau = q.get('tier') === 'low' ? 4 : 1;
const elevate = (q.get('elevate') ?? '').split(',').filter(Boolean);
const canvas = document.getElementById('host');
const proof = (window.proof = { ready: false, errors: [], frames: 0, timing: null, side: 'new' });
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dir = (a, b) => new Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));

try {
  const gl = new WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', trackTimestamp: true });
  gl.setPixelRatio(1);
  gl.setSize(window.innerWidth, window.innerHeight, false);
  gl.toneMapping = NeutralToneMapping;
  await gl.init();
  proof.backend = gl.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';

  const scene = new Scene();
  const camera = new PerspectiveCamera(43, 1, 0.05, 2e8);
  const sun = new DirectionalLight(0xfff4e6, 3.2);
  const skyLight = new HemisphereLight(0x9cb8e0, 0x4a4036, 0.55);
  scene.add(sun, sun.target, skyLight);
  const skyScene = new Scene(), skyCamera = new PerspectiveCamera(43, 1, 1, 1e5);
  const sky = new SkyMesh();
  sky.scale.setScalar(5e4);
  skyScene.add(sky);

  const tables = catalogs(assets);
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: false, fov: 43, speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  // nav reads two things of a renderer: whether the ground is ready, and a world's map
  const view = { terrainReady: true, texture() {} };
  const nav = makeNav({ state: s, canvas, view, all, sound: { chime() {}, update() {} } });
  await tables;
  const o = lookup(q.get('at'));
  if (!o) throw new Error(`no world at ${q.get('at')}`);
  const profile = { k: o.k, seed: o.seed, radiusKm: o.r, climate: o.eq || o.temp || 0 };
  const cores = navigator.hardwareConcurrency || 4;
  const ground = createGround({
    world: astraWorld(profile), profile, elevate, tau,
    makeWorker: () => new Worker(new URL('./src/planet/build.worker.js', import.meta.url), { type: 'module' }),
    workers: Math.max(2, Math.min(6, cores - 1)), maxInFlight: 24,
  });
  scene.add(ground.group);

  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const turn = Math.sign(wrap(starAz(startDate + 600000) - az0)) || 1;
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000;
  s.date = startDate;
  const HOUR = { noon: 0, dawn: turn * 1.46, dusk: -turn * 1.46 };
  const dateFor = (a, ha) => {
    if (Math.abs(rate) < 1e-12) return startDate;
    let d = startDate;
    for (let k = 0; k < 3; k++) d += wrap(a - ha - starAz(d)) / rate;
    if (d < startDate) d += (2 * Math.PI) / Math.abs(rate);
    return d;
  };
  proof.place = (shot) => {
    const a = (shot.site[0] * Math.PI) / 180, b = (shot.site[1] * Math.PI) / 180;
    s.date = dateFor(a, HOUR[shot.time ?? 'noon']);
    nav.reset(o);
    const at = shot.orbit ? { a, b, h: shot.orbit * o.r } : { a, b, h: shot.km, look: shot.look ?? 0, heading: shot.heading ?? 0 };
    nav.reset(o, at);
    proof.spot = { a, b, land: ground.groundAt([...dir(a, b).toArray()]) / 1000, km: at.h, date: s.date };
    return proof.spot;
  };
  proof.settled = () => ground.stats().inFlight === 0 && ground.stats().waiting === 0;
  proof.picture = () => new Promise((done) => { proof.wantPicture = done; });
  proof.time = (n) => new Promise((done) => { proof.timing = { left: n, ms: [], gpu: [], done }; });
  proof.world = { id: o.id, name: o.name, k: o.k, r: o.r };
  proof.terrain = true;

  const m3 = new Matrix3(), m4 = new Matrix4(), vx = new Vector3(), vy = new Vector3(), vz = new Vector3(), upV = new Vector3();
  const toLocal = new Quaternion(), Y = new Vector3(0, 1, 0);
  const finish = async () => {
    if (gl.backend.device) await gl.backend.device.queue.onSubmittedWorkDone();
    else { const g = gl.backend.gl; g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }
  };
  const med = (x) => { const y = x.slice().sort((p, r) => p - r); return y.length ? y[y.length >> 1] : null; };
  let prev = 0;
  const frame = async (t) => {
    try {
      const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
      prev = t;
      const v = nav.tick(dt);
      const m = o.r * 1000;
      const eye = [v.eye.x * m, v.eye.y * m, v.eye.z * m];
      // Astra's view is in space; the engine's frame is the body's (v.local takes space to body)
      m3.copy(v.local);
      m4.setFromMatrix3(v.view);
      vx.setFromMatrixColumn(m4, 0).applyMatrix3(m3).normalize();
      vy.setFromMatrixColumn(m4, 1).applyMatrix3(m3).normalize();
      vz.setFromMatrixColumn(m4, 2).applyMatrix3(m3).normalize().negate();
      camera.matrix.makeBasis(vx, vy, vz);
      camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
      camera.position.set(0, 0, 0);
      camera.aspect = v.w / v.h;
      camera.fov = (2 * Math.atan(v.scale.y) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const light = v.light.clone().applyMatrix3(m3).normalize();
      sun.position.copy(light).multiplyScalar(1e6);
      upV.set(eye[0], eye[1], eye[2]).normalize();
      skyLight.position.copy(upV);
      ground.update({ eye, camera, heightPx: v.h });
      // the sky in the eye's local frame (its up is +Y), the star turned the same way
      toLocal.setFromUnitVectors(upV, Y);
      skyCamera.quaternion.copy(toLocal).multiply(camera.quaternion);
      skyCamera.fov = camera.fov;
      skyCamera.aspect = camera.aspect;
      skyCamera.updateProjectionMatrix();
      skyCamera.updateMatrixWorld(true);
      sky.sunPosition.value.copy(light).applyQuaternion(toLocal);
      const timing = proof.timing;
      const t0 = performance.now();
      gl.autoClear = true;
      if (v.clearance * o.r < 150) gl.render(skyScene, skyCamera);
      else gl.clear();
      gl.autoClear = false;
      gl.clearDepth();
      gl.render(scene, camera);
      // a picture taken in the frame that drew it (a WebGPU canvas can read back blank afterwards)
      if (proof.wantPicture) { const want = proof.wantPicture; proof.wantPicture = null; want(canvas.toDataURL('image/png')); }
      if (timing) {
        await finish();
        timing.ms.push(performance.now() - t0);
        const gpu = await gl.resolveTimestampsAsync().catch(() => null);
        if (typeof gpu === 'number' && gpu > 0) timing.gpu.push(gpu);
        if (--timing.left <= 0) {
          proof.timing = null;
          const ms = timing.ms.slice().sort((a, b) => a - b);
          timing.done({ median: ms[ms.length >> 1], worst: ms[ms.length - 1], best: ms[0], frames: ms.length, gpuMedian: med(timing.gpu), gpuFrames: timing.gpu.length, backend: proof.backend, calls: gl.info.render.drawCalls ?? gl.info.render.calls, triangles: gl.info.render.triangles, engine: ground.stats() });
        }
      }
      proof.frames++;
      proof.ready = true;
    } catch (e) {
      proof.errors.push(String(e?.stack ?? e));
      return;
    }
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  proof.errors.push(String(e?.stack ?? e));
  console.error(e);
}
