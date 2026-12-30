// A world's floor masks, made in the browser through the world's own scene
// (lib/three/grounding reads them), two ways: bakeFloorMask (offline) and
// bakeFloorTexture (on arrival). Pure helpers live in ./groundingBakeCore.js
// so groundingBakeNodes.js reaches no GLSL.

import * as THREE from 'three';
import {
  BAKE_LIFT,
  BAKE_TIERS,
  DEG,
  bakeJobs,
  bakeable,
  bytesToDataUrl,
  castersTop,
  coneDirections,
  fitShadowCamera,
  floorRange,
  heightFromPixels,
  holdForBake,
  liftSun,
  nextFrame,
  packHeight,
  runChunkedBake,
  skyDirections,
  unpackHeight,
} from './groundingBakeCore';

export { BAKE_LIFT, BAKE_TIERS, bakeable, bytesToDataUrl, castersTop, coneDirections, heightFromPixels, holdForBake, liftSun, packHeight, skyDirections, unpackHeight };

const POS_VERT = /* glsl */ `
varying vec3 vP;
void main() {
  vec4 wp = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  vP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const POS_FRAG = /* glsl */ `
varying vec3 vP;
void main() { gl_FragColor = vec4(vP, 1.0); }`;

const ADD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const ADD_FRAG = /* glsl */ `
uniform sampler2D uPos;
uniform sampler2D uDepth;
uniform mat4 uShadowMatrix;
uniform vec4 uWeight;
uniform float uBias;
varying vec2 vUv;
void main() {
  vec4 p = texture2D(uPos, vUv);
  float lit = 1.0;
  if (p.w > 0.5) {
    vec4 sc = uShadowMatrix * vec4(p.xyz, 1.0);
    vec3 s = sc.xyz / sc.w;
    if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) lit = step(s.z - uBias, texture2D(uDepth, s.xy).r);
  }
  gl_FragColor = uWeight * lit;
}`;

const RESOLVE_FRAG = /* glsl */ `
uniform sampler2D uAcc;
uniform sampler2D uPos;
uniform vec2 uTexel;
uniform vec2 uRange;
varying vec2 vUv;
void main() {
  vec2 q = vec2(vUv.x, 1.0 - vUv.y);
  vec4 s = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    float k = (2.0 - abs(float(i))) * (2.0 - abs(float(j)));
    s += k * texture2D(uAcc, q + vec2(float(i), float(j)) * uTexel);
  }
  s /= 16.0;
  vec4 p = texture2D(uPos, q);
  if (p.w < 0.5) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  float t = clamp((p.y - uRange.x) / max(uRange.y - uRange.x, 1e-4), 0.0, 1.0);
  float v = 1.0 + floor(t * 65534.0 + 0.5);
  float hi = floor(v / 256.0);
  float lo = v - hi * 256.0;
  gl_FragColor = vec4(clamp(s.r, 0.0, 1.0), hi / 255.0, lo / 255.0, clamp(s.a, 0.0, 1.0));
}`;

function makeBaker(renderer, scene, { area, size, floor, casters, skip = [], filter = null, top = 90, bottom = -1, shadowSize = 4096, accType = THREE.FloatType }) {
  const { x0, z0, w, d } = area;
  const cx = x0 + w / 2;
  const cz = z0 + d / 2;
  const radius = Math.hypot(w, d);
  const LAYER = 31;
  const owned = [];
  const own = (x) => (owned.push(x), x);
  const floorMeshes = [];
  for (const root of floor) root.traverse((o) => (o.isMesh ? floorMeshes.push(o) : null));

  let kept = null;
  let restore = null;
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(shadowSize, shadowSize);
  light.shadow.bias = 0;
  light.shadow.normalBias = 0;
  const centre = new THREE.Vector3(cx, 0, cz);
  light.target.position.copy(centre);
  light.target.updateMatrixWorld(true);

  const begin = () => {
    kept = {
      target: renderer.getRenderTarget(),
      autoClear: renderer.autoClear,
      shadows: renderer.shadowMap.enabled,
      type: renderer.shadowMap.type,
      autoUpdate: renderer.shadowMap.autoUpdate,
      override: scene.overrideMaterial,
      background: scene.background,
      fog: scene.fog,
      clear: renderer.getClearColor(new THREE.Color()),
      alpha: renderer.getClearAlpha(),
    };
    restore = holdForBake(scene, { floor, casters, skip, radius: 2 * radius, filter });
    scene.updateMatrixWorld(true);
  };
  const end = () => {
    if (light.parent) scene.remove(light, light.target);
    restore?.();
    restore = null;
    if (!kept) return;
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    scene.fog = kept.fog;
    renderer.shadowMap.enabled = kept.shadows;
    renderer.shadowMap.type = kept.type;
    renderer.shadowMap.autoUpdate = kept.autoUpdate;
    renderer.autoClear = kept.autoClear;
    renderer.setClearColor(kept.clear, kept.alpha);
    renderer.setRenderTarget(kept.target);
    kept = null;
  };

  const pos = own(new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }));
  const posMat = own(new THREE.ShaderMaterial({ vertexShader: POS_VERT, fragmentShader: POS_FRAG, side: THREE.DoubleSide }));
  const drawPositions = () => {
    const above = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 1, 2000);
    above.up.set(0, 0, -1);
    above.position.set(cx, 1000, cz);
    above.lookAt(cx, 0, cz);
    above.updateMatrixWorld(true);
    above.layers.set(LAYER);
    for (const m of floorMeshes) m.layers.enable(LAYER);
    renderer.shadowMap.enabled = false;
    scene.background = null;
    scene.overrideMaterial = posMat;
    renderer.setRenderTarget(pos);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(scene, above);
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    for (const m of floorMeshes) m.layers.disable(LAYER);
  };

  const acc = own(new THREE.WebGLRenderTarget(size, size, { type: accType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }));
  const add = own(
    new THREE.ShaderMaterial({
      vertexShader: ADD_VERT,
      fragmentShader: ADD_FRAG,
      uniforms: { uPos: { value: pos.texture }, uDepth: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uWeight: { value: new THREE.Vector4() }, uBias: { value: 0 } },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquation: THREE.AddEquation,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const quadGeo = own(new THREE.PlaneGeometry(2, 2));
  const quad = new THREE.Mesh(quadGeo, add);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const clearAcc = () => {
    renderer.setRenderTarget(acc);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  };
  const pixel = own(new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  const nowhere = new THREE.OrthographicCamera(-0.001, 0.001, 0.001, -0.001, 0.1, 0.2);
  nowhere.position.set(0, -1e5, 0);
  nowhere.lookAt(0, -2e5, 0);
  nowhere.updateMatrixWorld(true);
  const cheap = own(new THREE.MeshBasicMaterial({ colorWrite: false }));

  const cam = light.shadow.camera;
  const v = new THREE.Vector3();
  const pass = (dir, weight) => {
    if (!light.parent) scene.add(light, light.target);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    light.position.copy(centre).addScaledVector(dir, 1500);
    light.updateMatrixWorld(true);
    fitShadowCamera(cam, centre, dir, area, bottom, top, v);
    cam.updateProjectionMatrix();
    scene.overrideMaterial = cheap;
    scene.background = null;
    scene.fog = null;
    renderer.setRenderTarget(pixel);
    renderer.autoClear = true;
    renderer.render(scene, nowhere);
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    scene.fog = kept.fog;
    add.uniforms.uDepth.value = light.shadow.map.depthTexture;
    add.uniforms.uShadowMatrix.value.copy(light.shadow.matrix);
    add.uniforms.uWeight.value.copy(weight);
    add.uniforms.uBias.value = 0.05 / (cam.far - cam.near);
    renderer.setRenderTarget(acc);
    renderer.autoClear = false;
    renderer.render(quadScene, quadCam);
  };

  return {
    pos,
    acc,
    begin,
    end,
    drawPositions,
    clearAcc,
    pass,
    dispose() {
      if (light.parent) scene.remove(light, light.target);
      light.shadow.map?.depthTexture?.dispose();
      light.shadow.map?.dispose();
      light.dispose();
      for (const o of owned) o.dispose?.();
    },
  };
}

export async function bakeFloorMask(renderer, scene, { area, size = 1024, floor, casters, times, sunAt, sunSamples = 48, skySamples = 64, cone = 4 * DEG, top = 90, shadowSize = 4096, onProgress = null } = {}) {
  const baker = makeBaker(renderer, scene, { area, size, floor, casters, top, shadowSize, filter: (o) => o.isMesh && o.visible });
  baker.begin();
  try {
    baker.drawPositions();
    baker.clearAcc();
    const { jobs, named } = bakeJobs({ times, sunAt, sunSamples, skySamples, cone });
    const t0 = performance.now();
    for (let i = 0; i < jobs.length; i++) {
      baker.pass(jobs[i][0], jobs[i][1]);
      if (i % 4 === 3) {
        renderer.getContext().finish();
        onProgress?.({ done: i + 1, of: jobs.length, ms: performance.now() - t0 });
        await nextFrame();
      }
    }
    const raw = new Float32Array(size * size * 4);
    renderer.readRenderTargetPixels(baker.acc, 0, 0, size, size, raw);
    const data = new Uint8Array(size * size * 4);
    const has = [0, 1, 2].map((c) => named.some((x) => x.channel === c));
    for (let i = 0; i < size * size; i++) {
      for (let c = 0; c < 3; c++) data[i * 4 + c] = has[c] ? Math.round(Math.min(1, Math.max(0, raw[i * 4 + c])) * 255) : 255;
      data[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, raw[i * 4 + 3])) * 255);
    }
    return { width: size, height: size, data, ms: performance.now() - t0, passes: jobs.length };
  } finally {
    baker.end();
    baker.dispose();
  }
}

export async function bakeFloorTexture(renderer, scene, { area, floor = [], casters = [], skip = [], sun, size = BAKE_TIERS.mid.size, sunSamples = BAKE_TIERS.mid.sun, skySamples = BAKE_TIERS.mid.sky, shadowSize = BAKE_TIERS.mid.shadow, cone = 4 * DEG, lift = BAKE_LIFT, top = null, range = null, chunk = 6, signal = null } = {}) {
  if (!renderer?.extensions?.has?.('EXT_color_buffer_float') || !area || !floor.length) return null;
  let baker = null;
  let out = null;
  const owned = [];
  try {
    scene.updateMatrixWorld(true);
    const span = range ?? floorRange(floor);
    const reach = top ?? castersTop(casters, 2 * Math.hypot(area.w, area.d), span[0]);
    baker = makeBaker(renderer, scene, { area, size, floor, casters, skip, top: span[0] + reach, bottom: Math.min(-1, span[0]), shadowSize, accType: THREE.HalfFloatType });
    const { jobs } = bakeJobs({ times: sun ? [{ tod: 0, channel: 0, lift }] : [], sunAt: () => sun.clone().normalize(), sunSamples, skySamples, cone });
    const t0 = performance.now();
    if (!(await runChunkedBake(baker, jobs, chunk, signal))) return null;

    out = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    out.texture.colorSpace = THREE.NoColorSpace;
    const resolve = new THREE.ShaderMaterial({
      vertexShader: ADD_VERT,
      fragmentShader: RESOLVE_FRAG,
      uniforms: { uAcc: { value: baker.acc.texture }, uPos: { value: baker.pos.texture }, uTexel: { value: new THREE.Vector2(1 / size, 1 / size) }, uRange: { value: new THREE.Vector2(span[0], span[1]) } },
      depthTest: false,
      depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(2, 2);
    owned.push(resolve, geo);
    const quad = new THREE.Mesh(geo, resolve);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const kept = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear };
    renderer.setRenderTarget(out);
    renderer.autoClear = true;
    renderer.render(quadScene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    renderer.setRenderTarget(kept.target);
    renderer.autoClear = kept.autoClear;
    const pixels = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(out, 0, 0, size, size, pixels);
    const result = out;
    out = null;
    return { texture: result.texture, pixels, size, range: span, area: { ...area }, ms: performance.now() - t0, passes: jobs.length, dispose: () => result.dispose() };
  } catch (err) {
    if (typeof console !== 'undefined') console.warn('[grounding] the floor bake failed; the world stands without it', err);
    return null;
  } finally {
    out?.dispose();
    baker?.dispose();
    for (const o of owned) o.dispose();
  }
}
