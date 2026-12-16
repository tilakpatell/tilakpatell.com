// The host page of scripts/planet-engine-proof.mjs: Astra's own frame, from
// the cover proof's very cameras (scripts/astra-cover-proof/host.js's
// `place`: a site, a height, a look and a heading, noon over the site), and
// on the new side the new planet engine's ground (src/astra/planet/) drawn
// into that frame before Astra's resolve, from the same eye
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md, slice 2).
//
// The engine's ground replaces Astra's marched ground wherever it stands;
// above the horizon Astra's sky stays. Until the air lane's air is plugged in
// (design, section 7) the engine's ground has no aerial perspective, and its
// material is one plain physically based one: this page proves the
// geometry, from orbit to the eye.
//
//   ?at=<address>&side=old|new&tier=ultra|low&elevate=<Astra's switches, comma list>
//   window.proof.place({ site: [lon, lat], km | orbit, look, heading, time })
//   window.proof.time(n) → { median, worst, best (wall ms to a one-pixel read), gpuMedian (a timer query's ms, or
//     null), frames, calls, triangles, engine: { drawn, resident, … } }
//   window.proof.settled() → whether the engine's stream has nothing left in flight or waiting to upload
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';
import { terrainHeight } from './src/terrain.js';
import { astraWorld } from './src/planet/astraWorld.js';
import { createGround } from './src/planet/mesh.js';
import * as T from 'three';

const q = new URLSearchParams(window.location.search);
const side = q.get('side') ?? 'new';
// the engine's level: Low lets its levels coarsen at 4 pixels of error, Ultra at 1 (the same lattice either way)
const tau = q.get('tier') === 'low' ? 4 : 1;
const elevate = (q.get('elevate') ?? '').split(',').filter(Boolean);
const canvas = document.getElementById('host');
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.toneMapping = T.NeutralToneMapping;
gl.info.autoReset = false;
const proof = (window.proof = { ready: false, errors: [], frames: 0, timing: null, side });
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dir = (a, b) => new T.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));

// the engine's scene: its ground, the star and the sky's light; the camera at the origin
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(43, 1, 0.05, 2e8);
const sun = new T.DirectionalLight(0xfff4e6, 3.2);
const skyLight = new T.HemisphereLight(0x9cb8e0, 0x4a4036, 0.55);
scene.add(sun, sun.target, skyLight);
let ground = null;

const m3 = new T.Matrix3(), m4 = new T.Matrix4(), vx = new T.Vector3(), vy = new T.Vector3(), vz = new T.Vector3();
// the engine's ground drawn from Astra's eye: Astra's frame is in space, the
// engine's in the body's own frame (v.local takes space to body)
function drawGround(r, v) {
  if (!ground) return;
  const o = v.obj, m = o.r * 1000;
  const eye = [v.eye.x * m, v.eye.y * m, v.eye.z * m];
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
  sun.position.copy(v.light).applyMatrix3(m3).normalize().multiplyScalar(1e6);
  sun.target.position.set(0, 0, 0);
  skyLight.position.set(eye[0], eye[1], eye[2]).normalize();
  ground.update({ eye, camera, heightPx: v.h });
  const auto = r.autoClear;
  r.autoClear = false;
  r.clearDepth();
  r.render(scene, camera);
  r.autoClear = auto;
}

try {
  const tables = catalogs(assets);
  const view = await renderer(canvas, { gl, noEarth: true, beforeResolve: side === 'new' ? drawGround : undefined });
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: q.get('clouds') !== '0', fov: 43, speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = lookup(q.get('at'));
  if (!o) throw new Error(`no world at ${q.get('at')}`);
  if (side === 'new') {
    const profile = { k: o.k, seed: o.seed, radiusKm: o.r, climate: o.eq || o.temp || 0 };
    const cores = navigator.hardwareConcurrency || 4;
    ground = createGround({
      world: astraWorld(profile), profile, elevate,
      makeWorker: () => new Worker(new URL('./src/planet/build.worker.js', import.meta.url), { type: 'module' }),
      workers: Math.max(2, Math.min(6, cores - 1)), maxInFlight: 24, tau,
    });
    scene.add(ground.group);
  }
  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const turn = Math.sign(wrap(starAz(startDate + 600000) - az0)) || 1;
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000;
  s.date = startDate;
  await view.prepareGround((t) => (proof.stage = t));
  const height = (a, b) => terrainHeight(dir(a, b), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r;
  const HOUR = { noon: 0, dawn: turn * 1.46, dusk: -turn * 1.46 };
  const dateFor = (a, ha) => {
    if (Math.abs(rate) < 1e-12) return startDate;
    let d = startDate;
    for (let k = 0; k < 3; k++) d += wrap(a - ha - starAz(d)) / rate;
    if (d < startDate) d += (2 * Math.PI) / Math.abs(rate);
    return d;
  };
  proof.place = (shot) => {
    s.quality = shot.quality ?? 1;
    s.graphics = s.quality < 0.6 ? 'Eco' : 'Ultra';
    const a = (shot.site[0] * Math.PI) / 180, b = (shot.site[1] * Math.PI) / 180;
    s.date = dateFor(a, HOUR[shot.time ?? 'noon']);
    nav.reset(o);
    const at = shot.orbit ? { a, b, h: shot.orbit * o.r } : { a, b, h: shot.km, look: shot.look ?? 0, heading: shot.heading ?? 0 };
    nav.reset(o, at);
    proof.spot = { a, b, land: height(a, b), km: at.h, date: s.date };
    return proof.spot;
  };
  proof.settled = () => !ground || (ground.stats().inFlight === 0 && ground.stats().waiting === 0);
  proof.time = (n) => new Promise((done) => { proof.timing = { left: n, ms: [], gpu: [], done }; });
  Object.assign(proof, { world: { id: o.id, name: o.name, k: o.k, r: o.r } });
  const raw = gl.getContext();
  // a frame's cost on the chip: a timer query round Astra's draw (the engine's ground included on the new
  // side), where the browser gives one; and the wall time to a one-pixel read, which cannot return before
  // the chip has finished the frame (gl.finish() on ANGLE's D3D11 returns at once: the cover proof's
  // 0.1 to 0.4 ms for a whole 4K frame on the 5090 is the CPU's submit, not the frame)
  const timer = raw.getExtension('EXT_disjoint_timer_query_webgl2');
  const queries = [];
  const pixel = new Uint8Array(4);
  const drain = (timing) => {
    while (queries.length && raw.getQueryParameter(queries[0], raw.QUERY_RESULT_AVAILABLE)) {
      const qy = queries.shift();
      if (!raw.getParameter(timer.GPU_DISJOINT_EXT)) timing.gpu.push(raw.getQueryParameter(qy, raw.QUERY_RESULT) / 1e6);
      raw.deleteQuery(qy);
    }
  };
  const med = (a) => { const x = a.slice().sort((p, r) => p - r); return x.length ? x[x.length >> 1] : null; };
  let prev = 0;
  const frame = (t) => {
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    weatherClock(s, f);
    flightCamera(f, s);
    gl.info.reset();
    const timing = proof.timing;
    let qy = null;
    if (timing) { raw.readPixels(0, 0, 1, 1, raw.RGBA, raw.UNSIGNED_BYTE, pixel); if (timer) { qy = raw.createQuery(); raw.beginQuery(timer.TIME_ELAPSED_EXT, qy); } }
    const t0 = performance.now();
    view.draw(f);
    if (timing) {
      if (qy) { raw.endQuery(timer.TIME_ELAPSED_EXT); queries.push(qy); }
      raw.readPixels(0, 0, 1, 1, raw.RGBA, raw.UNSIGNED_BYTE, pixel);
      timing.ms.push(performance.now() - t0);
      drain(timing);
      if (--timing.left <= 0) {
        proof.timing = null;
        const ms = timing.ms.slice().sort((x, y) => x - y);
        // the last queries are read a few frames on
        const finish = () => {
          drain(timing);
          if (queries.length && timing.waits-- > 0) { window.requestAnimationFrame(finish); return; }
          timing.done({ median: ms[ms.length >> 1], worst: ms[ms.length - 1], best: ms[0], frames: ms.length, gpuMedian: med(timing.gpu), gpuFrames: timing.gpu.length, timer: !!timer, calls: gl.info.render.calls, triangles: gl.info.render.triangles, engine: ground?.stats() ?? null });
        };
        timing.waits = 30;
        finish();
      }
    }
    proof.frames++;
    proof.terrain = view.terrainReady;
    proof.ready = true;
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  proof.errors.push(String(e?.stack ?? e));
  console.error(e);
}
