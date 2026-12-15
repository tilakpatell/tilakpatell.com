// Renderer, lighting, post-processing, camera, HUD.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as TX from './tex.js';
import { Zone, Planar, PLANAR_U, DETAIL_U, makeLib, clamp, lerp, smooth } from './kit.js';
import { SUN } from './world.js';
import { lazyTextures } from './texreg.js';
import { STATIONS, pickStation, openStation } from './stations/index.js';

// The station being shown. Everything that is particular to one station comes from this object.
let ST, STOPS = [], ROLES = [], PROFILE = { links: [] }, WALK = [];

const $ = s => document.querySelector(s);
const tick = () => new Promise(r => setTimeout(r, 0));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const PRESETS = {
  ultra: { label: 'Ultra', dpr: 2, sun: 4096, spot: 2048, msaa: 4, gtao: true, planar: .75, tex: 1024, deck: 2048 },
  high: { label: 'High', dpr: 1.5, sun: 4096, spot: 1024, msaa: 4, gtao: true, planar: .5, tex: 1024, deck: 1024 },
  medium: { label: 'Medium', dpr: 1.25, sun: 2048, spot: 1024, msaa: 2, gtao: false, planar: .5, tex: 1024, deck: 1024 },
  low: { label: 'Low', dpr: 1, sun: 2048, spot: 512, msaa: 0, gtao: false, planar: 0, tex: 512, deck: 512 },
};
const ORDER = ['low', 'medium', 'high', 'ultra'];
let qName = (window.__Q) || (coarse ? 'medium' : 'high'), Q = PRESETS[qName];
try { const s = localStorage.getItem('tp01-quality'); if (s && PRESETS[s] && !window.__Q) { qName = s; Q = PRESETS[s]; } } catch (e) { /* storage unavailable */ }

// ------------------------------------------------------------------ loader UI
const loadEl = $('#loader'), loadBar = $('#loader-bar'), loadStep = $('#loader-step');
async function step(p, txt) { loadBar.style.transform = `scaleX(${p})`; loadStep.textContent = txt; await tick(); await new Promise(r => requestAnimationFrame(() => r())); }
function fail(msg) { loadStep.textContent = msg; loadEl.classList.add('failed'); }

// ------------------------------------------------------------------ boot
let renderer, scene, camera, composer, gtao, bloom, grade, planar, pmrem;
const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], act: {}, zones: {} };
const pool = { spots: [], points: [], sun: null, k: 1, target: null, applied: null };
const view = { pos: new THREE.Vector3(13.5, 2.3, 24.5), yaw: 0, pitch: 0, fov: 58 };
let flight = null, activeStop = null, activeRole = null, lastInput = -99, clock = new THREE.Clock(), time = 0, exposure = 1;

async function init() {
  const canvas = $('#stage');
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); }
  catch (e) { return fail('This browser could not create a WebGL 2 context. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on.'); }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = true;
  TX.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  camera = new THREE.PerspectiveCamera(view.fov, 1, 0.1, 3000); camera.rotation.order = 'YXZ';
  ctx.scene = scene; ctx.camera = camera;

  await step(.05, 'Loading typefaces');
  await Promise.race([Promise.all(['700 40px "Chakra Petch"', '600 40px "Chakra Petch"', '500 40px "Chakra Petch"', '500 30px "IBM Plex Mono"', '600 30px "IBM Plex Mono"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });

  ST = (await import(`./stations/${pickStation()}.js`)).default;
  STOPS = ST.STOPS; ROLES = ST.ROLES || []; PROFILE = ST.PROFILE; WALK = ST.walk; setupRoutes();
  document.title = ST.title; const sub = $('#brand .what'); if (sub) sub.textContent = ST.code; const lk = $('#loader .k'); if (lk) lk.textContent = ST.code;

  await step(.1, 'Rolling steel: generating surface textures');
  const S = Q.tex, T = lazyTextures(S, Q); DETAIL_U.tDetail.value = T.detail;
  for (let k = 0; k < ST.preload.length; k++) { const [txt, names] = ST.preload[k]; await step(.1 + .28 * (k + 1) / ST.preload.length, txt); for (const n of names) void T[n]; }
  ctx.T = T; ctx.L = makeLib(T); ctx.Q = Q; ctx.station = ST;

  await step(.38, 'Assembling the hangar');
  const Z = ctx.zones; Object.assign(Z, ST.zones(Zone));
  for (const z of Object.values(Z)) scene.add(z.group);
  ctx.act.role = id => goTo(roleStop(ROLES.find(r => r.id === id))); ctx.act.stop = id => goTo(STOPS.find(s => s.id === id)); ctx.act.fly = flyTo;
  ctx.loadShip = loadShip; ctx.loadModel = loadModel; ctx.act.open = openStation; ctx.stations = STATIONS; ctx.act.stations = o => ctx.act.card(stationCard(o));
  ctx.act.card = info => { renderCard(activeStop, null, info); const c = $('#card'); if (c.classList.contains('collapsed')) { c.classList.remove('collapsed'); $('#card-toggle').setAttribute('aria-expanded', 'true'); } };
  ctx.act.toast = toast;
  await ST.build(ctx, step);

  await step(.66, 'Rigging lights');
  for (const z of Object.values(Z)) z.localize();
  setupLights();
  planar = new Planar(256, 256); planar.hide = ctx.floors;
  pmrem = new THREE.PMREMGenerator(renderer);
  resize();
  await captureProbes(p => step(.68 + p * .24, 'Baking reflection probes'));
  await step(.94, 'Compiling shaders');
  buildComposer(); resize();
  applyRig(Z[ST.hub]); pool.applied = pool.target = Z[ST.hub]; pool.k = 1;
  buildHUD(); bindInput();
  const h0 = (location.hash || '').slice(1), start = STOPS.find(s => s.id === h0 || `${ST.id}-${s.id}` === h0) || STOPS[0];
  goTo(start, true);
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* older drivers: compile lazily */ }
  await step(1, 'Docking complete');
  window.addEventListener('resize', resize);
  renderer.setAnimationLoop(frame);
  requestAnimationFrame(() => { loadEl.classList.add('done'); document.body.classList.add('ready'); });
  window.__station = { ready: true, id: ST.id, walkable, floorY: ST.floorY, stops: STOPS, orbit, hots: ctx.hots, use: i => useHot(ctx.hots[i]), goTo: (id, inst) => goTo(STOPS.find(s => s.id === id) || roleStop(ROLES.find(r => r.id === id)), inst), setQuality, view, renderer, get frames() { return frames; } };
}

// ------------------------------------------------------------------ models
// The published page serves models as uploaded assets; a local copy sits beside the scripts.
const ASSETS = { ship: 'aff869ecd5bc9f3965244f52e40fd838', statue: '5b02bce323db6ca320bf9f9a9348e740', radar: 'e5378c86bdda87db37211f12a6957dfc', phones: '0e36d6e86d0eb49069e9505e7c5b5793', turbine: '41e8589c12818cf6e71a076a89851cc8',
  globe: '46e73c1991dd8db1ea2d23e43671138a', owl: 'dbee24183d6b780f751226a710913a41', press: 'd8107b51bcf684d6c627f1bbd24ad160', telescope: 'f470eaf7753ff4084a3a5fadbaf9297b', drone: '7b615b5bd084d51c4d981dc43ddd20f0', chiller: '5523d5cd75542e192ae3e380b94ef8be', crt: 'b5fb1344949f63a3151f07fd3a827fee' };
function loadGLB(name) {
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('timeout')), 45000), local = new URL(`../assets/${name}.glb`, import.meta.url).href, urls = ASSETS[name] ? ['/_blob/' + ASSETS[name], local] : [local], loader = new GLTFLoader();
    const ok = g => { clearTimeout(to); res(g); };
    loader.load(urls[0], ok, undefined, () => urls[1] ? loader.load(urls[1], ok, undefined, e => { clearTimeout(to); rej(e); }) : (clearTimeout(to), rej(new Error('no model ' + name))));
  });
}
/** Load a model, stand it on y = 0 at `pos`, scaled so its largest side is `size` (or its height is `h`). */
async function loadModel(name, o = {}) {
  const g = await loadGLB(name), m = g.scene, box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = o.h ? o.h / sz.y : (o.size || 1) / Math.max(sz.x, sz.y, sz.z), holder = new THREE.Group(), P = o.pos || [0, 0, 0];
  m.position.set(-c.x, -box.min.y, -c.z); holder.add(m); holder.scale.setScalar(s); holder.position.set(P[0], P[1], P[2]); holder.rotation.y = o.ry || 0;
  m.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; q.material.side = THREE.FrontSide; q.material.userData.envI = o.envI ?? 1.1; if (q.material.map) q.material.map.anisotropy = 8; } });
  (o.parent || ctx.zones[o.zone || ST.hub].group).add(holder); return holder;
}
function loadShip(o = {}) {
  const zone = ctx.zones[o.zone || ST.hub], P = o.pos || [-2, 0, -3], RY = o.ry ?? SHIP_RY, LEN = o.len || 19;
  return loadGLB('ship').then(g => {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const s = LEN / Math.max(sz.x, sz.z), holder = new THREE.Group();
    m.position.set(-c.x, -box.min.y, -c.z); holder.add(m); holder.scale.setScalar(s); holder.position.set(P[0], P[1], P[2]); holder.rotation.y = RY;
    m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.side = THREE.FrontSide; o.material.envMapIntensity = 1; o.material.userData.envI = 1.15; if (o.material.map) o.material.map.anisotropy = 8; } });
    zone.group.add(holder); ctx.noProbe.push(holder); ctx.ship = holder;
    const dir = new THREE.Vector3(Math.sin(RY), 0, Math.cos(RY)), q = LEN / 19;
    for (const k of [-7, -3.5, 0, 3.5, 7]) ctx.blocks.push([P[0] + dir.x * k * q, 0, P[2] + dir.z * k * q, 4.2 * q]);
  });
}
const SHIP_RY = 2.5;

// ------------------------------------------------------------------ lights
function setupLights() {
  const sun = new THREE.DirectionalLight(0xfff3e4, 11); pool.sun = sun;
  const c = new THREE.Vector3(...ST.sun.center), SB = ST.sun.bounds; sun.position.copy(c).addScaledVector(SUN, 160); sun.target.position.copy(c); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(Q.sun, Q.sun); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.07; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  const cam = sun.shadow.camera; cam.position.copy(sun.position); cam.lookAt(c); cam.updateMatrixWorld();
  const inv = cam.matrixWorld.clone().invert(), b = new THREE.Box3(), v = new THREE.Vector3();
  for (const x of SB[0]) for (const y of SB[1]) for (const z of SB[2]) b.expandByPoint(v.set(x, y, z).applyMatrix4(inv));
  cam.left = b.min.x; cam.right = b.max.x; cam.bottom = b.min.y; cam.top = b.max.y; cam.near = Math.max(1, -b.max.z - 5); cam.far = -b.min.z + 5; cam.updateProjectionMatrix();
  for (let i = 0; i < 4; i++) {
    const s = new THREE.SpotLight(0xffffff, 0, 30, .8, .6, 2); s.castShadow = true; s.shadow.mapSize.set(Q.spot, Q.spot); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; s.shadow.camera.near = .6;
    s.shadow.autoUpdate = false; scene.add(s, s.target); pool.spots.push(s);
    const p = new THREE.PointLight(0xffffff, 0, 12, 2); scene.add(p); pool.points.push(p);
  }
}
function applyRig(z, rig = z.rigAt ? z.rigAt(camera.position) : z.rig) {
  pool.rig = rig;
  pool.spots.forEach((s, i) => {
    const r = rig.spots[i]; s.userData.i = r ? r.i : 0;
    if (r) { s.position.set(...r.p); s.target.position.set(...r.t); s.color.set(r.c); s.angle = r.a; s.penumbra = r.pen; s.distance = r.d; s.shadow.camera.far = r.d; s.shadow.camera.updateProjectionMatrix(); s.target.updateMatrixWorld(); }
    s.shadow.needsUpdate = true;
  });
  pool.points.forEach((p, i) => { const r = rig.points[i]; p.userData.i = r ? r.i : 0; if (r) { p.position.set(...r.p); p.color.set(r.c); p.distance = r.d; } });
  setPoolK(pool.k);
}
function setPoolK(k) { pool.k = k; const d = k * ((pool.applied && pool.applied.dim) ?? 1); pool.spots.forEach(s => { s.intensity = s.userData.i * d; }); pool.points.forEach(p => { p.intensity = p.userData.i * d; }); }

async function captureProbes(progress) {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 3000, rt), zs = Object.values(ctx.zones);
  const vis = ctx.noProbe.map(o => o.visible); ctx.noProbe.forEach(o => { o.visible = false; });
  const ps = PLANAR_U.uPlanarStrength.value; PLANAR_U.uPlanarStrength.value = 0;
  const passes = 2; let n = 0;
  for (let pass = 0; pass < passes; pass++) {
    const out = [];
    for (const z of zs) {
      pool.k = 1; applyRig(z, z.rig); renderer.shadowMap.needsUpdate = true; pool.sun.shadow.needsUpdate = pass === 0 && z === zs[0];
      const sky = z.name === 'ext'; if (sky) zs.forEach(o => { o.group.visible = false; });
      cc.position.copy(z.probe); cc.update(renderer, scene);
      if (sky) zs.forEach(o => { o.group.visible = true; });
      out.push([z, pmrem.fromCubemap(rt.texture)]);
      await progress(++n / (zs.length * passes));
    }
    for (const [z, t] of out) { const old = z._envRT; z.setEnv(t.texture); z._envRT = t; if (old) old.dispose(); }
  }
  ctx.noProbe.forEach((o, i) => { o.visible = vis[i]; });
  PLANAR_U.uPlanarStrength.value = ps; rt.dispose(); renderer.setRenderTarget(null);
  pool.sun.shadow.needsUpdate = true;
}

// ------------------------------------------------------------------ post
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5; float r2 = dot( d, d );
      vec2 off = d * r2 * 0.010;
      vec3 c = vec3( texture2D( tDiffuse, vUv + off ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv - off ).b );
      c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.16 );
      c *= mix( 1.0, smoothstep( 0.95, 0.25, sqrt( r2 ) ), 0.42 );
      float n = fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      c += ( n - 0.5 ) * 0.018;
      gl_FragColor = vec4( c, 1.0 );
    }` };
const ClampShader = { uniforms: { tDiffuse: { value: null } }, vertexShader: GradeShader.vertexShader, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D( tDiffuse, vUv ); gl_FragColor = vec4( min( c.rgb, vec3( 14.0 ) ), c.a ); }' };
function buildComposer() {
  if (composer) { composer.dispose(); composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(ClampShader));
  gtao = null;
  if (Q.gtao) {
    gtao = new GTAOPass(scene, camera, s.x, s.y);
    gtao.updateGtaoMaterial({ radius: .7, distanceExponent: 1.3, thickness: 1.4, scale: 1.2, samples: 12, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    gtao.blendIntensity = .95;
    const ov = gtao.overrideVisibility;
    gtao.overrideVisibility = function () { ov.call(this); for (const o of ctx.noAO) o.visible = false; };
    composer.addPass(gtao);
  }
  bloom = new UnrealBloomPass(new THREE.Vector2(s.x, s.y), .22, .6, 1.25); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
}
function resize() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), dpr = Math.min(window.devicePixelRatio || 1, Q.dpr);
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = view.fov * (w < h ? 1.32 : 1); camera.updateProjectionMatrix();
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (composer) composer.setSize(s.x, s.y);
  if (planar) planar.setSize(s.x * (Q.planar || .25), s.y * (Q.planar || .25));
  ctx.px = s.y / 900; if (ctx.dust) ctx.dust.material.uniforms.uPx.value = s.y / 900;
}
function setQuality(name, silent) {
  if (!PRESETS[name]) return; qName = name; Q = PRESETS[name];
  try { localStorage.setItem('tp01-quality', name); } catch (e) { /* ignore */ }
  const set = (l, n) => { l.shadow.mapSize.set(n, n); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } l.shadow.needsUpdate = true; };
  set(pool.sun, Q.sun); pool.spots.forEach(s => set(s, Q.spot));
  resize(); buildComposer(); resize();
  const b = $('#q-btn'); if (b) b.querySelector('b').textContent = Q.label;
  if (!silent) toast(`Graphics quality: ${Q.label}`);
}

// ------------------------------------------------------------------ camera, tour, walking
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
function zoneAt(p) { for (const k of ST.zoneOrder) if (ctx.zones[k].contains(p)) return ctx.zones[k]; return null; }
const ZVIA = {}; let DOOR = [], HVIA = [];
function setupRoutes() {
  STOPS.forEach(s => { if (!(s.zone in ZVIA)) ZVIA[s.zone] = s.via; }); DOOR = ST.door; HVIA = ZVIA[ST.hub] || [];
  const o = ST.orbit; orbit.tgt.set(...o.tgt); orbit.az = o.az; orbit.el = o.el; orbit.r = o.r;
}
function roleStop(r) { return r && ST.roleStop ? ST.roleStop(r, ZVIA) : null; }
function lookAngles(from, to) { const d = new THREE.Vector3().subVectors(to, from); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; }
const angLerp = (a, b, t) => a + (((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI) * t;
const orbit = { on: false, az: -.62, el: .26, r: 125, tgt: new THREE.Vector3(34, 5, 0) };
const orbitPos = out => out.set(orbit.tgt.x + orbit.r * Math.cos(orbit.el) * Math.sin(orbit.az), orbit.tgt.y + orbit.r * Math.sin(orbit.el), orbit.tgt.z - orbit.r * Math.cos(orbit.el) * Math.cos(orbit.az));
function route(a, b) {
  const rev = l => (l || []).slice().reverse();
  if (a === 'ext') return b === ST.hub ? rev(DOOR) : [...rev(DOOR), ...HVIA, ...rev(ZVIA[b])];
  if (b === 'ext') return a === ST.hub ? DOOR : [...(ZVIA[a] || []), ...rev(HVIA), ...DOOR];
  const A = (ZVIA[a] || []).slice(), B = (ZVIA[b] || []).slice(); let j = null;   // both lists run back toward the hub: drop the stretch they share, keep where they part
  while (A.length && B.length && A[A.length - 1].join() === B[B.length - 1].join()) { j = A.pop(); B.pop(); }
  return [...A, ...(j && A.length && B.length ? [j] : []), ...rev(B)];
}
function setOrbit(on) { orbit.on = on; document.body.classList.toggle('orbit', on); }
function goTo(stop, instant) {
  if (!stop) return;
  if (stop.redirect) { const r = stop.redirect(); if (r) { if (r.msg) toast(r.msg); stop = r; } }   // a room that is shut sends you to the view of its door
  const wasOut = orbit.on || (activeStop && activeStop.id === 'ext' && !zoneAt(view.pos)), ext = stop.id === 'ext'; setOrbit(false);
  setActive(stop);
  const to = v3(stop.p);
  if (ext) { orbit.az = ST.orbit.az; orbit.el = ST.orbit.el; orbit.r = camera.aspect < 1 ? ST.orbit.r * 1.6 : ST.orbit.r; orbitPos(to); if (locked) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } } }
  if (instant || reduceMotion) { view.pos.copy(to);[view.yaw, view.pitch] = lookAngles(to, v3(stop.look)); flight = null; idleBase(); setOrbit(ext); return; }
  const from = view.pos.clone(), zf = wasOut ? 'ext' : ((zoneAt(from) || ctx.zones[ST.hub]).name), pts = [from];
  if (zf !== stop.zone) for (const p of route(zf, stop.zone)) pts.push(v3(p));
  pts.push(to);
  const clean = [pts[0]]; for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(clean[clean.length - 1]) > 1.2 || i === pts.length - 1) clean.push(pts[i]);
  if (clean.length === 2 && clean[0].distanceTo(clean[1]) < .05) { [view.yaw, view.pitch] = lookAngles(to, v3(stop.look)); setOrbit(ext); return; }
  const curve = new THREE.CatmullRomCurve3(clean, false, 'centripetal'), len = curve.getLength(), far = ext || zf === 'ext';
  flight = { curve, t: 0, dur: clamp(len / (far ? 17 : 10), 1.8, far ? 10 : 8), yaw0: view.yaw, pitch0: view.pitch, look: v3(stop.look), free: false, end: ext ? () => setOrbit(true) : null };
}
/** Short camera move to a viewpoint inside the current room; the stop card stays as it is. */
function flyTo(p, look) {
  const to = v3(p), from = view.pos.clone(); if (from.distanceTo(to) < .1) return;
  const mid = from.clone().lerp(to, .5); mid.y = Math.max(from.y, to.y) + Math.min(2.5, from.distanceTo(to) * .12);
  const curve = new THREE.CatmullRomCurve3([from, mid, to], false, 'centripetal');
  flight = { curve, t: 0, dur: clamp(curve.getLength() / 9, 1.4, 4), yaw0: view.yaw, pitch0: view.pitch, look: v3(look), free: false, end: null };
}
let idleT0 = 0; function idleBase() { idleT0 = time; }
// feet: the height of the floor being stood on there; a block stands on a floor (its [1]) and stops only a walker on that floor
function walkable(x, z, feet = view.pos.y - 1.75) {
  let ok = false; for (const r of WALK) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) { ok = true; break; }
  if (!ok || (ST.walkMask && !ST.walkMask(x, z))) return false;   // a station may cut shapes out of its rooms: a round wall, a well
  for (const b of ctx.blocks) { const dx = x - b[0], dz = z - b[2]; if (dx * dx + dz * dz < b[3] * b[3] && Math.abs(feet - b[1]) < 1.5) return false; }
  return true;
}
const keys = new Set(); let hintOut = false, locked = false;
function updateCamera(dt) {
  if (flight) {
    flight.t += dt / flight.dur; const u = clamp(flight.t, 0, 1), e = u * u * (3 - 2 * u);
    flight.curve.getPointAt(e, view.pos);
    if (!flight.free) {
      const ahead = flight.curve.getPointAt(Math.min(1, e + .06)), k = smooth(.45, .96, e), tgt = ahead.lerp(flight.look, k);
      if (tgt.distanceTo(view.pos) > .05) { const [y, p] = lookAngles(view.pos, tgt), s = smooth(0, .3, e); view.yaw = angLerp(flight.yaw0, y, s); view.pitch = lerp(flight.pitch0, p * (0.35 + .65 * k), s); }
    }
    if (u >= 1) { const f = flight; flight = null; idleBase(); if (f.end) f.end(); }
  }
  if (orbit.on && !flight) {
    let da = joy.x, dr = joy.y;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) da -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) da += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dr -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) dr += 1;
    if (da || dr) { orbit.az += da * dt * .7; orbit.r = clamp(orbit.r * (1 + dr * dt * .8), ST.orbit.min, ST.orbit.max); lastInput = time; }
    else if (!reduceMotion && time - lastInput > 3) orbit.az += dt * .022 * smooth(3, 6, time - lastInput);
    orbit.el = clamp(orbit.el, -.42, 1.3);
    { const ce = Math.cos(orbit.el), ox = ce * Math.sin(orbit.az), oy = Math.sin(orbit.el), oz = ce * Math.cos(orbit.az); orbit.r = Math.max(orbit.r, 1 / Math.hypot(ox / ST.orbit.ell[0], oy / ST.orbit.ell[1], oz / ST.orbit.ell[2])); } // stay outside the hull, which is long in x
    orbitPos(view.pos);[view.yaw, view.pitch] = lookAngles(view.pos, orbit.tgt);
    camera.position.copy(view.pos); camera.rotation.set(view.pitch, view.yaw, 0); return;
  }
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (keys.has('KeyA')) mx -= 1; if (keys.has('KeyD')) mx += 1;
  if (keys.has('ArrowLeft')) view.yaw += dt * 1.5; if (keys.has('ArrowRight')) view.yaw -= dt * 1.5;
  mz += joy.y; mx += joy.x;
  if (mx || mz) {
    if (flight) flight = null; lastInput = time;
    const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.5 : 4.4) * dt, sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
    const dx = (mx * cy + mz * sy) * sp, dz = (-mx * sy + mz * cy) * sp;
    // a station with more than one deck gives floorY(x, z, feet): you cannot step across a drop, and stairs are ramps
    const FY = ST.floorY, feet = view.pos.y - 1.75, f0 = FY ? FY(view.pos.x, view.pos.z, feet) : 0, can = (x, z) => { const f = FY ? FY(x, z, feet) : 0; return walkable(x, z, f) && Math.abs(f - f0) < 1.2; };
    if (can(view.pos.x + dx, view.pos.z + dz)) { view.pos.x += dx; view.pos.z += dz; } else if (can(view.pos.x + dx, view.pos.z)) view.pos.x += dx; else if (can(view.pos.x, view.pos.z + dz)) view.pos.z += dz;
    view.pos.y = lerp(view.pos.y, (FY ? FY(view.pos.x, view.pos.z, feet) : 0) + 1.75, Math.min(1, dt * (FY ? 9 : 4)));
    const z = zoneAt(view.pos), st = z && STOPS.find(s => s.zone === z.name); if (st && (!activeStop || activeStop.zone !== st.zone)) setActive(st);
    if (view.pos.z < -30.4 && !hintOut) { hintOut = true; toast('You are standing outside the field. Use the EVA console to see the whole hull.'); }
  }
  view.pitch = clamp(view.pitch, -1.25, 1.25);
  camera.position.copy(view.pos); camera.rotation.set(view.pitch, view.yaw, 0);
  if (!flight && !reduceMotion && !locked && time - lastInput > 2.5) {
    const k = smooth(0, 3, time - Math.max(lastInput + 2.5, idleT0)), t = time - idleT0;
    camera.position.x += Math.cos(view.yaw) * Math.sin(t * .23) * .28 * k; camera.position.z -= Math.sin(view.yaw) * Math.sin(t * .23) * .28 * k;
    camera.position.y += Math.sin(t * .17) * .06 * k; camera.rotation.y += Math.sin(t * .23 + .4) * -.012 * k;
  }
}

// ------------------------------------------------------------------ frame
let frames = 0, slowAcc = 0, slowN = 0, warm = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), .1); time += dt; frames++;
  updateCamera(dt);
  // which zone is live
  const cp = camera.position, out = activeStop && activeStop.id === 'ext' && ST.outside(cp);
  const z = zoneAt(cp) || (out ? ctx.zones.ext : pool.applied === ctx.zones.ext ? ctx.zones[ST.hub] : pool.applied);
  if (z !== pool.target) pool.target = z;
  if (pool.target !== pool.applied) { setPoolK(Math.max(0, pool.k - dt / .28)); if (pool.k <= 0) { pool.applied = pool.target; applyRig(pool.applied); } }
  else if (pool.applied.rigAt && pool.applied.rigAt(cp) !== pool.rig) { setPoolK(Math.max(0, pool.k - dt / .22)); if (pool.k <= 0) applyRig(pool.applied); }   // a room that lights what you stand by
  else setPoolK(Math.min(1, pool.k + dt / .55));
  exposure = lerp(exposure, pool.applied.exposure, Math.min(1, dt * 1.6)); renderer.toneMappingExposure = exposure;
  const outside = pool.applied === ctx.zones.ext;
  for (const zn of Object.values(ctx.zones)) {
    const far = outside && ST.farZones.includes(zn.name); zn.slow = far && zn.name !== ST.hub ? 4 : 1;
    if (zn === pool.applied || far || zn.contains(camera.position, 13)) for (const f of zn.tick) f(time, dt);
  }
  updateFocus();
  ctx.skyU.uTime.value = time; grade.uniforms.uTime.value = time;
  // shadows: spots every frame (or every third on lower presets), sun when something sunlit moves
  if (Q.spot >= 1024 || frames % 3 === 0) pool.spots.forEach(s => { if (s.intensity > 0) s.shadow.needsUpdate = true; });
  if ((pool.applied.sunDyn && (Q.sun >= 4096 || frames % 2 === 0)) || frames % 240 === 0) pool.sun.shadow.needsUpdate = true;
  renderer.shadowMap.needsUpdate = true;
  PLANAR_U.uPlanarStrength.value = Q.planar ? 1 : 0;
  if (Q.planar) planar.render(renderer, scene, camera);
  composer.render(dt);
  // adaptive quality: step down once if the first seconds are slow
  if (!window.__Q && warm < 400) { warm++; if (warm > 90) { slowAcc += dt; slowN++; if (slowN === 150) { const avg = slowAcc / slowN; if (avg > .045 && qName !== 'low') { setQuality(ORDER[Math.max(0, ORDER.indexOf(qName) - 1)], true); toast(`Graphics quality lowered to ${Q.label} to keep motion smooth`); warm = 60; slowAcc = 0; slowN = 0; } } } }
}

// ------------------------------------------------------------------ HUD
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function buildHUD() {
  const dock = $('#dock-list');
  STOPS.forEach((s, i) => {
    const b = el('button', 'stop'); b.type = 'button'; b.dataset.id = s.id; b.style.setProperty('--acc', s.accent);
    b.append(el('span', 'n', String(i + 1).padStart(2, '0')), el('span', 'l', s.label)); b.addEventListener('click', () => goTo(s)); dock.append(b);
  });
  $('#prev').addEventListener('click', () => stepStop(-1)); $('#next').addEventListener('click', () => stepStop(1));
  $('#st-btn').addEventListener('click', () => ctx.act.card(stationCard()));
  const qb = $('#q-btn'); qb.querySelector('b').textContent = Q.label; qb.addEventListener('click', () => setQuality(ORDER[(ORDER.indexOf(qName) + 1) % ORDER.length]));
  $('#fs-btn').addEventListener('click', () => { try { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('Fullscreen is not available in this view')); } catch (e) { toast('Fullscreen is not available in this view'); } });
  const wb = $('#walk-btn'), cv = $('#stage');
  wb.addEventListener('click', () => {
    if (locked) { try { document.exitPointerLock(); } catch (e) { /* ignore */ } return; }
    if (orbit.on || (activeStop && activeStop.id === 'ext')) goTo(STOPS[0]);
    try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => toast('Mouse capture is not available in this view. Drag to look instead.')); } catch (e) { toast('Mouse capture is not available in this view. Drag to look instead.'); }
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === cv; document.body.classList.toggle('locked', locked); wb.setAttribute('aria-pressed', String(locked));
    if (locked) toast('Walk mode: mouse looks, W A S D moves, E or click uses. Esc releases the mouse.');
  });
  document.addEventListener('pointerlockerror', () => toast('Mouse capture is not available in this view. Drag to look instead.'));
  document.addEventListener('mousemove', e => { if (!locked) return; const k = (camera.fov / 58) * .0021; view.yaw -= e.movementX * k; view.pitch -= e.movementY * k; lastInput = time; if (flight) flight.free = true; });
  $('#prompt').addEventListener('click', () => { if (focus) useHot(focus); });
  $('#card-toggle').addEventListener('click', () => { const c = $('#card'); const open = c.classList.toggle('collapsed'); $('#card-toggle').setAttribute('aria-expanded', String(!open)); });
}
/** The list of stations as a card: the open ones are buttons that leave for them. */
function stationCard(o = {}) { return { accent: '#ffd27a', kicker: 'The home system', title: 'Stations', sub: 'Six stations, one for each page of the site', stack: [], lines: ['Pick a station to dock at. The page loads again inside it.'], ...o, go: STATIONS.map(s => [s.name, s.what, s.id, s.accent, s.built]) }; }
function stepStop(d) { const i = STOPS.findIndex(s => s.id === (activeStop ? activeStop.id : STOPS[0].id)); goTo(STOPS[(i + d + STOPS.length) % STOPS.length]); }
function setActive(stop) {
  const isRole = !!stop.role, main = isRole ? STOPS.find(s => s.id === stop.parent) : stop;
  activeStop = main; activeRole = isRole ? stop.role : null;
  document.querySelectorAll('#dock-list .stop').forEach(b => b.setAttribute('aria-current', b.dataset.id === main.id ? 'true' : 'false'));
  const cur = document.querySelector('#dock-list .stop[aria-current="true"]'); if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) { /* ignore */ } }
  try { const h = ST.id === 'projects' ? main.id : `${ST.id}-${main.id}`; if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h); } catch (e) { /* hash is optional */ }
  renderCard(main, activeRole);
}
function renderCard(s, role, extra) {
  const c = $('#card-body'), info = extra || (role ? { kicker: `${role.when} · ${role.where}`, title: role.org, sub: role.role, stack: role.stack, lines: role.lines, accent: role.accent } : s);
  $('#card').style.setProperty('--acc', info.accent); c.replaceChildren();
  if (role || extra) { const back = el('button', 'back', '← ' + s.title); back.type = 'button'; back.addEventListener('click', () => extra ? renderCard(s, activeRole) : goTo(s)); c.append(back); }
  role = role || extra;
  c.append(el('p', 'kicker', info.kicker), el('h1', null, info.title));
  if (info.sub) c.append(el('p', 'sub', info.sub));
  const chips = el('ul', 'chips'); info.stack.forEach(t => chips.append(el('li', null, t))); c.append(chips);
  if (info.lines.length > 1 || role) { const ul = el('ul', 'lines'); info.lines.forEach(t => ul.append(el('li', null, t))); c.append(ul); } else c.append(el('p', 'lead', info.lines[0]));
  if (!role && s.here) c.append(el('p', 'here', s.here));
  if (!role && s.roles) {
    const ol = el('ol', 'roles');
    ROLES.forEach(r => { const li = el('li'), b = el('button'); b.type = 'button'; b.style.setProperty('--acc', r.accent); b.append(el('span', 'org', r.org), el('span', 'when', r.when), el('span', 'role', r.role)); b.addEventListener('click', () => goTo(roleStop(r))); li.append(b); ol.append(li); });
    c.append(ol);
  }
  if (extra && extra.go) { const ol = el('ol', 'roles'); extra.go.forEach(([t, sub, id, acc, on]) => { const li = el('li'), b = el('button'); b.type = 'button'; b.style.setProperty('--acc', acc); b.append(el('span', 'org', t), el('span', 'when', on ? 'Open' : id === ST.id ? 'You are here' : 'Being built'), el('span', 'role', sub)); if (on && id !== ST.id) b.addEventListener('click', () => openStation(id)); else b.disabled = true; li.append(b); ol.append(li); }); c.append(ol); }
  if (extra && extra.pick) { const ol = el('ol', 'roles'); extra.pick.forEach(([t, sub, fn, acc, tag]) => { const li = el('li'), b = el('button'); b.type = 'button'; b.style.setProperty('--acc', acc || info.accent); b.append(el('span', 'org', t), el('span', 'when', tag || ''), el('span', 'role', sub || '')); if (fn) b.addEventListener('click', fn); else b.disabled = true; li.append(b); ol.append(li); }); c.append(ol); }
  if (extra && extra.links) { const p = el('p', 'links'); extra.links.forEach(([t, h]) => { const a = el('a', null, t); a.href = h; a.target = '_blank'; a.rel = 'noopener'; p.append(a); }); c.append(p); }
  if (!role && s === STOPS[0]) { const p = el('p', 'links'); PROFILE.links.forEach(([t, h]) => { const a = el('a', null, t); a.href = h; a.target = '_blank'; a.rel = 'noopener'; p.append(a); }); c.append(p); }
  $('#card-toggle .t').textContent = info.title;
}
// ------------------------------------------------------------------ interactions
const ray = new THREE.Raycaster(), ptr = { x: 0, y: 0, has: false }, ndc = new THREE.Vector2();
let focus = null, focusPtr = false;
function pickHot(nx, ny) {
  ray.setFromCamera(ndc.set(nx, ny), camera);
  const zn = (zoneAt(view.pos) || ctx.zones[ST.hub]).name; let best = null, bd = 1e9;
  for (const h of ctx.hots) { const H = h.userData.hot; if (H.zone !== zn) continue; const hit = ray.intersectObject(h, false)[0]; if (hit && hit.distance < H.range && hit.distance < bd) { bd = hit.distance; best = h; } }
  return best;
}
function updateFocus() {
  let f = null; focusPtr = false;
  if (!flight && !orbit.on) {
    if (!locked && !coarse && ptr.has) { f = pickHot(ptr.x, ptr.y); focusPtr = !!f; }
    if (!f) f = pickHot(0, 0);
  }
  const zn = (zoneAt(view.pos) || ctx.zones[ST.hub]).name, show = !orbit.on && pool.applied !== ctx.zones.ext;
  for (const h of ctx.hots) {
    const H = h.userData.hot, m = H.marker; if (!m) continue; m.visible = show && H.zone === zn; if (!m.visible) continue;
    const on = h === f, used = Math.max(0, 1 - (time - (H.usedAt ?? -9)) / .5);
    m.material.opacity = on ? .95 : .34 + .14 * Math.sin(time * 3 + m.position.x); m.scale.setScalar((on ? .3 : .19) * (1 + used * .9)); m.material.color.setHex(on ? 0xffffff : 0x9fdcff);
  }
  const pe = $('#prompt');
  if (f !== focus || (f && pe._l !== labelOf(f))) {
    focus = f; pe.classList.toggle('on', !!f); $('#cross').classList.toggle('hit', !!f);
    if (f) { pe._l = labelOf(f); pe.querySelector('span').textContent = pe._l; }
  }
  $('#stage').classList.toggle('hot', focusPtr);
}
const labelOf = h => { const l = h.userData.hot.label; return typeof l === 'function' ? l() : l; };
function useHot(h) { const H = h.userData.hot; H.usedAt = time; lastInput = time; const msg = H.fn(time); if (typeof msg === 'string') toast(msg); }
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

// ------------------------------------------------------------------ input
const joy = { x: 0, y: 0 };
function bindInput() {
  const cv = $('#stage'); let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now() }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } cv.classList.add('grab'); });
  cv.addEventListener('pointermove', e => {
    ptr.x = e.clientX / window.innerWidth * 2 - 1; ptr.y = -(e.clientY / window.innerHeight) * 2 + 1; ptr.has = e.pointerType === 'mouse';
    if (locked || !drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    const k = (camera.fov / 58) * (coarse ? .0042 : .0026); lastInput = time;
    if (orbit.on) { orbit.az -= dx * k * 1.5; orbit.el += dy * k * 1.5; return; }
    view.yaw += dx * k; view.pitch += dy * k; if (flight) flight.free = true;
  });
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 7 && performance.now() - drag.t0 < 450; drag = null; cv.classList.remove('grab');
    if (tap && !flight && !orbit.on) { const h = locked ? pickHot(0, 0) : pickHot(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); if (h) useHot(h); }
  };
  cv.addEventListener('pointerleave', () => { ptr.has = false; });
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); lastInput = time; if (orbit.on) { orbit.r = clamp(orbit.r * (1 + Math.sign(e.deltaY) * .08), ST.orbit.min, ST.orbit.max); return; } view.fov = clamp(view.fov + Math.sign(e.deltaY) * 3, 30, 75); resize(); }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (/^Digit[1-9]$/.test(e.code)) { const st = STOPS[+e.code.slice(5) - 1]; if (st) goTo(st); return; }
    const onCtl = e.target && /BUTTON|A/.test(e.target.tagName);
    if ((e.code === 'KeyE' || (e.code === 'Enter' && !onCtl)) && !e.repeat) { if (focus) { e.preventDefault(); useHot(focus); } return; }
    if (e.code === 'Space') { if (onCtl) return; e.preventDefault(); stepStop(e.shiftKey ? -1 : 1); return; }
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  // touch walk pad
  const pad = $('#pad'); let pid = null;
  const setJoy = e => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.hypot(x, y) || 1, m = Math.min(1, l); joy.x = x / l * m; joy.y = y / l * m; pad.style.setProperty('--jx', joy.x); pad.style.setProperty('--jy', joy.y); };
  pad.addEventListener('pointerdown', e => { pid = e.pointerId; try { pad.setPointerCapture(pid); } catch (err) { /* ignore */ } setJoy(e); e.preventDefault(); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === pid) setJoy(e); });
  const end = e => { if (e.pointerId === pid) { pid = null; joy.x = joy.y = 0; pad.style.setProperty('--jx', 0); pad.style.setProperty('--jy', 0); } };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
}

init().catch(e => { console.error(e); fail('Could not start the 3D scene: ' + (e && e.message ? e.message : e)); });
