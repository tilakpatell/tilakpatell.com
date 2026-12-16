// The new side of scripts/planet-engine-proof.mjs: the new planet engine
// (src/astra/planet/) on three's node renderer (WebGPURenderer, WebGL2 where
// WebGPU is missing; the DECISION, #3001 7777557305), from the very cameras
// the old side's Astra draws from: Astra's own nav places them (`place` as
// the cover proof's), with no Astra renderer behind it.
//
// The ground's shadow on itself is the air lane's too (shadownodes.js: a heightfield 64 km round the eye,
// marched toward the sun), dimming the sun alone.
// The air is the air lane's (src/astra/atmosphere/nodes.js, a march per
// pixel in TSL): the sky on a dome round the eye, the air between the eye
// and the ground (applyAir, before the film), the sky's light as the
// ground's only fill, and the sun's colour where it reaches the eye. The
// ground is one plain physically based material until the ground layers'
// surface is plugged in.
//
//   ?at=<address>&side=new&tier=ultra|low&elevate=<Astra's switches>
//   window.proof: as ./host.js's (place, settled, time, frames, ready, terrain, errors), highest(n) → { site, metres }
//     (the world's highest ground over n directions), and picture() → a PNG data URL
//     taken in the next frame, right after it is drawn; time(n) → { median (wall ms,
//     to the chip's finish), gpuMedian (the renderer's timestamp query, ms, or null), frames, calls, triangles, engine }
import { assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { astraWorld } from './src/planet/astraWorld.js';
import { createGround } from './src/planet/mesh.js';
import { airOf } from './src/atmosphere/medium.js';
import { createAirNodes } from './src/atmosphere/nodes.js';
import { createShadowNodes } from './src/atmosphere/shadownodes.js';
import { groundLook } from './surface.js';
import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';

const { BackSide, DirectionalLight, Matrix3, Matrix4, Mesh, MeshBasicNodeMaterial, NeutralToneMapping, PerspectiveCamera, Scene, SphereGeometry, Vector3, WebGPURenderer } = THREE;
const { float, length, normalize, normalWorld, output, positionWorld, vec4 } = tsl;
// the sun's light at the top of the air, in the scene's units (the grey card's exposure is the film's)
const SUN = 3.2;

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
  const sun = new DirectionalLight(0xffffff, SUN);
  scene.add(sun, sun.target);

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
  const level = tau > 1 ? 'low' : 'ultra';
  const air = createAirNodes({ THREE, tsl }, airOf({ radiusKm: o.r }), { level });
  // the sky on a dome round the eye (the camera at the origin: a dome vertex's world place is its direction)
  const dome = new Mesh(new SphereGeometry(1e5, 64, 32), new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false }));
  // (the air's light is per unit of the sun's at the top of the air: the scene's sun is SUN of those)
  dome.material.colorNode = air.sky(normalize(positionWorld)).mul(float(SUN));
  dome.frustumCulled = false;
  const skyScene = new Scene();
  const heightScene = new Scene();
  skyScene.add(dome);
  let look = null, heightMaterial = null;
  const shadow = createShadowNodes({ THREE, tsl }, { level, spanM: 64000 });
  const m = o.r * 1000;
  const ground = createGround({
    world: astraWorld(profile), profile, elevate, tau,
    // the ground's only fill is the sky's light on it; the air lies between it and the eye, before the film
    extend: (material, nodes) => {
      // the ground in layers (./surface.js: a first TSL port of the ground layers' rules and scans)
      look = groundLook({ THREE, tsl, nodes, R: m });
      material.colorNode = look.colorNode;
      material.roughnessNode = look.roughnessNode;
      material.normalNode = look.normalNode;
      const sky = air.skyLight(normalWorld).mul(material.colorNode ?? tsl.materialColor).mul(float(SUN / Math.PI));
      material.emissiveNode = sky;
      // the ground's shadow on itself dims the sun alone (what is lit less the sky's light), never the sky's
      const sunSeen = q.get('shadow') === '0' ? float(1) : shadow.terrainSun(positionWorld);
      const lit = output.rgb.sub(sky).mul(sunSeen).add(sky);
      material.outputNode = vec4(air.applyAir(lit.div(float(SUN)), normalize(positionWorld), length(positionWorld).div(1000)).mul(float(SUN)), output.a);
      // the field of heights: the chunks as they are drawn (their morph), each texel the ground's height there
      heightMaterial = new MeshBasicNodeMaterial();
      heightMaterial.positionNode = nodes.position;
      heightMaterial.toneMapped = false;
    },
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
  // the world's highest ground, by its collision ground over a Fibonacci set of n directions: [lon, lat] in degrees
  proof.highest = (n = 20000) => {
    let best = -Infinity, at = null;
    for (let k = 0; k < n; k++) {
      const y = 1 - (2 * k + 1) / n, r = Math.sqrt(1 - y * y), phi = k * 2.399963229728653;
      const d = [r * Math.cos(phi), y, r * Math.sin(phi)];
      const h = ground.groundAt(d);
      if (h > best) { best = h; at = d; }
    }
    return { site: [(Math.atan2(at[2], at[0]) * 180) / Math.PI, (Math.asin(at[1]) * 180) / Math.PI], metres: best };
  };
  proof.settled = () => ground.stats().inFlight === 0 && ground.stats().waiting === 0;
  proof.picture = () => new Promise((done) => { proof.wantPicture = done; });
  proof.time = (n) => new Promise((done) => { proof.timing = { left: n, ms: [], gpu: [], done }; });
  proof.world = { id: o.id, name: o.name, k: o.k, r: o.r };
  proof.terrain = true;

  const m3 = new Matrix3(), m4 = new Matrix4(), vx = new Vector3(), vy = new Vector3(), vz = new Vector3(), upV = new Vector3();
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
      const eye = [v.eye.x * m, v.eye.y * m, v.eye.z * m];
      look.update(eye);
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
      // the eye's height over the datum from float64, in km, as the air asks
      air.update({ up: upV, altKm: (Math.hypot(eye[0], eye[1], eye[2]) - m) / 1000, sun: light });
      sun.color.copy(air.sunColour.value);
      ground.update({ eye, camera, heightPx: v.h });
      // the ground's shadow on itself: its field round the eye, made again as the eye or the sun moves
      // (drawn from the chunks this view chose: a peak outside the view casts nothing yet)
      const d = [eye[0] / Math.hypot(...eye), eye[1] / Math.hypot(...eye), eye[2] / Math.hypot(...eye)];
      const under = m + ground.groundAt(d);
      const east = new Vector3(0, 1, 0).cross(upV).normalize();
      shadow.update(gl, {
        centre: new Vector3(d[0] * under - eye[0], d[1] * under - eye[1], d[2] * under - eye[2]), up: upV, north: upV.clone().cross(east), sun: light,
        drawHeights: (r, cam, target, heightNode) => {
          heightMaterial.colorNode = vec4(heightNode(positionWorld), 0, 0, 1);
          heightScene.overrideMaterial = heightMaterial;
          heightScene.add(ground.group);
          r.setRenderTarget(target);
          r.render(heightScene, cam);
          r.setRenderTarget(null);
          scene.add(ground.group);
        },
      });
      const timing = proof.timing;
      const t0 = performance.now();
      gl.autoClear = true;
      gl.render(skyScene, camera);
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
