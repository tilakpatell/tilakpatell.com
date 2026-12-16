// The air of one world for the new planet engine, on three.js: the static
// tables uploaded from ./sky.js, then each frame the sky-view pass and the
// aerial-perspective volume (./glsl.js), and the GLSL a material reads them
// with. Every level is the same air: Low draws its tables smaller and
// marches fewer steps (LEVELS), never a different sky.
//
//   createAtmosphere(air, { level }) → {
//     uniforms: shared by the passes and by every material that reads the air,
//     update(renderer, { camera, up, altKm, sun }): once a frame, before the
//       world draws; `up` the eye's direction from the world's centre and
//       `altKm` its height (camera-relative), `sun` toward the sun, both in
//       the camera's world frame (unit vectors),
//     sunLight(): the sun's colour at the eye, per unit of its light at the top of the air (the key's),
//     skyLightOn(n): the sky's light on a face with normal n (world), the same nine numbers the GPU reads,
//     dispose() }
//   ATMOSPHERE_READ_GLSL: for a material, after ATMOSPHERE_GLSL —
//     vec3 atmSky(vec3 dir): the sky's light along `dir` (the sun's disc not in it)
//     void atmAerial(vec2 uv, float km, out vec3 through, out vec3 glow): the air between the
//       eye and a thing `km` away at screen `uv`; light it as `light * through + glow`
//   LEVELS: each level's table sizes and steps
//   reachKm(altKm, air): how far the volume reaches, to the horizon and the far side of the air

import * as THREE from 'three';
import { AERIAL_FRAG, ATMOSPHERE_GLSL, SKY_VIEW_FRAG } from './glsl.js';
import { multiScatterLUT, sunTransmittance, transmittanceLUT } from './sky.js';
import { SKY_LIGHT_GLSL, irradianceSH, skyLightJob } from './skylight.js';

export const LEVELS = Object.freeze({
  ultra: Object.freeze({ sky: [192, 108], skySteps: 32, aerial: 32, slices: 32, aerialSteps: 32, skyLightRays: 64 }),
  high: Object.freeze({ sky: [192, 108], skySteps: 24, aerial: 32, slices: 32, aerialSteps: 28, skyLightRays: 48 }),
  mid: Object.freeze({ sky: [128, 72], skySteps: 20, aerial: 24, slices: 32, aerialSteps: 24, skyLightRays: 40 }),
  low: Object.freeze({ sky: [96, 54], skySteps: 16, aerial: 16, slices: 32, aerialSteps: 20, skyLightRays: 32 }),
});

export function reachKm(altKm, air) {
  const b = air.bottom, r = b + Math.max(0, altKm);
  // to the ground's horizon and on through the air beyond it
  return Math.max(32, Math.sqrt(Math.max(0, r * r - b * b)) + Math.sqrt(air.top * air.top - b * b));
}

export const ATMOSPHERE_READ_GLSL = /* glsl */ `
${SKY_LIGHT_GLSL}
uniform sampler2D uAtmSkyView, uAtmAerialGlow, uAtmAerialThrough;
uniform vec3 uAtmUp, uAtmSun;
uniform float uAtmAlt, uAtmReach;
uniform vec2 uAtmAerialGrid;        // tile size, slices
uniform vec2 uAtmFrame;             // the frame's size in pixels (applyAir's screen position)
vec3 atmSky(vec3 dir) {
  float r = uAtmRadii.x + uAtmAlt;
  if (r >= uAtmRadii.y - .001) { vec3 t; return atmMarch(uAtmUp, uAtmAlt, dir, uAtmSun, 1e9, 24, t); }
  float vz = dot(dir, uAtmUp);
  vec3 a = dir - vz * uAtmUp, s = uAtmSun - dot(uAtmSun, uAtmUp) * uAtmUp;
  float la = length(a), ls = length(s);
  float lv = la > 1e-5 && ls > 1e-5 ? dot(a, s) / (la * ls) : 1.;
  float mu = vz, disc = -uAtmAlt * (2. * uAtmRadii.x + uAtmAlt) + r * mu * r * mu;
  vec2 uv = atmSkyViewUV(r, vz, lv, mu < 0. && disc >= 0.);
  vec2 size = vec2(textureSize(uAtmSkyView, 0));
  return texture(uAtmSkyView, (uv * (size - 1.) + .5) / size).rgb;
}
// slice −1 is the eye itself (nothing added, everything through); between slices a Catmull-Rom
// spline, so the far haze's curve has no kinks to show as rings on the ground
void atmAerialTap(float i, vec2 inTile, vec2 atlas, float tile, float slices, out vec3 g, out vec3 t) {
  if (i < 0.) { g = vec3(0.); t = vec3(1.); return; }
  vec2 at = (inTile + vec2(min(slices - 1., i) * tile, 0.)) / atlas;
  g = texture(uAtmAerialGlow, at).rgb;
  t = texture(uAtmAerialThrough, at).rgb;
}
void atmAerial(vec2 uv, float km, out vec3 through, out vec3 glow) {
  float tile = uAtmAerialGrid.x, slices = uAtmAerialGrid.y;
  float s = clamp(sqrt(max(0., km) / uAtmReach) * slices - 1., -1., slices - 1.);
  float i1 = floor(s), f = s - i1;
  vec2 inTile = clamp(uv * tile, .5, tile - .5), atlas = vec2(tile * slices, tile);
  vec3 g0, g1, g2, g3, t0, t1, t2, t3;
  atmAerialTap(i1 - 1., inTile, atlas, tile, slices, g0, t0);
  atmAerialTap(i1, inTile, atlas, tile, slices, g1, t1);
  atmAerialTap(i1 + 1., inTile, atlas, tile, slices, g2, t2);
  atmAerialTap(i1 + 2., inTile, atlas, tile, slices, g3, t3);
  if (i1 < 0.) { g0 = -g2; t0 = 2. - t2; }   // mirrored through the eye: the curve leaves it straight
  float f2 = f * f, f3 = f2 * f;
  vec4 w = vec4(-.5 * f3 + f2 - .5 * f, 1.5 * f3 - 2.5 * f2 + 1., -1.5 * f3 + 2. * f2 + .5 * f, .5 * f3 - .5 * f2);
  glow = max(vec3(0.), w.x * g0 + w.y * g1 + w.z * g2 + w.w * g3);
  through = clamp(w.x * t0 + w.y * t1 + w.z * t2 + w.w * t3, 0., 1.);
}
// The engine's call (its DESIGN, #3001 7774674478): a thing of colour 'c' (scene light, before the
// film) seen along 'ray' (world, unit) 'km' away, as the air leaves it. From orbit, or past the
// volume's reach, the ray is marched itself.
vec3 applyAir(vec3 c, vec3 ray, float km) {
  vec3 through, glow;
  if (uAtmAlt > uAtmRadii.y - uAtmRadii.x || km > uAtmReach) glow = atmMarch(uAtmUp, uAtmAlt, ray, uAtmSun, km, 24, through);
  else atmAerial(gl_FragCoord.xy / uAtmFrame, km, through, glow);
  return c * through + glow;
}
`;

const VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;

function table(w, h, rgb) {
  const rgba = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) rgba.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 1], i * 4);
  const t = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const target = (w, h, count = 1) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, count });

export function createAtmosphere(air, { level = 'ultra' } = {}) {
  const L = LEVELS[level] ?? LEVELS.ultra;
  const lut = transmittanceLUT(air), ms = multiScatterLUT(air, lut);
  const sky = target(L.sky[0], L.sky[1]);
  const aerial = target(L.aerial * L.slices, L.aerial, 2);
  const uniforms = {
    uAtmTransmittance: { value: table(lut.w, lut.h, lut.data) },
    uAtmMulti: { value: table(ms.n, ms.n, ms.data) },
    uAtmRadii: { value: new THREE.Vector4(air.bottom, air.top, air.rayleighKm, air.mieKm) },
    uAtmRayleigh: { value: new THREE.Vector3(...air.rayleigh) },
    uAtmMie: { value: new THREE.Vector3(...air.mie) },
    uAtmMieAbsorb: { value: new THREE.Vector3(...air.mieAbsorb) },
    uAtmOzone: { value: new THREE.Vector3(...air.ozone) },
    uAtmPhase: { value: new THREE.Vector3(air.g, air.phase === 'hg' ? 1 : 0, air.groundAlbedo) },
    uAtmSkyView: { value: sky.texture },
    uAtmAerialGlow: { value: aerial.textures[0] },
    uAtmAerialThrough: { value: aerial.textures[1] },
    uAtmUp: { value: new THREE.Vector3(0, 1, 0) },
    uAtmSun: { value: new THREE.Vector3(0, 1, 0) },
    uAtmAlt: { value: 0.002 },
    uAtmReach: { value: 32 },
    uAtmAerialGrid: { value: new THREE.Vector2(L.aerial, L.slices) },
    uAtmFrame: { value: new THREE.Vector2(1, 1) },
    uAtmSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
    // the passes' own
    uAtmEyeR: { value: air.bottom },
    uAtmSunMu: { value: 1 },
    uAtmSize: { value: new THREE.Vector2(L.sky[0], L.sky[1]) },
    uAtmSteps: { value: L.skySteps },
    uAtmCorner: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uAtmSlices: { value: L.slices },
    uAtmTile: { value: L.aerial },
    uAtmAerialSteps: { value: L.aerialSteps },
  };
  const pass = (frag) => {
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    return { scene, m, g };
  };
  const skyPass = pass(SKY_VIEW_FRAG);
  const aerialPass = pass(AERIAL_FRAG);
  const quadCam = new THREE.Camera();
  const ndc = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const v = new THREE.Vector3();

  function update(renderer, { camera, up, altKm, sun }) {
    uniforms.uAtmUp.value.copy(up).normalize();
    uniforms.uAtmSun.value.copy(sun).normalize();
    uniforms.uAtmAlt.value = Math.max(0, altKm);
    uniforms.uAtmEyeR.value = air.bottom + Math.min(Math.max(0, altKm), air.top - air.bottom - 0.001);
    uniforms.uAtmSunMu.value = uniforms.uAtmSun.value.dot(uniforms.uAtmUp.value);
    uniforms.uAtmReach.value = reachKm(altKm, air);
    camera.updateMatrixWorld();
    renderer.getDrawingBufferSize(uniforms.uAtmFrame.value);
    ndc.forEach(([x, y], i) => {
      v.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      uniforms.uAtmCorner.value[i].copy(v);
    });
    skyLight(uniforms.uAtmUp.value, uniforms.uAtmAlt.value, uniforms.uAtmSun.value);
    const kept = renderer.getRenderTarget();
    renderer.setRenderTarget(sky);
    renderer.render(skyPass.scene, quadCam);
    renderer.setRenderTarget(aerial);
    renderer.render(aerialPass.scene, quadCam);
    renderer.setRenderTarget(kept);
  }

  // The sky's light: nine numbers, made again (L.skyLightRays rays a frame, the whole of it the same at
  // every level) when the eye's height, its up or the sun have moved enough to show; the last stand until then.
  let job = null, made = null, sh = null;
  const moved = (a, b) => !b || Math.abs(a.alt - b.alt) > Math.max(0.02, 0.03 * b.alt) || a.up.dot(b.up) < 0.99996 || a.sun.dot(b.sun) < 0.99996;
  function skyLight(up, alt, sun) {
    const now = { alt, up: up.clone(), sun: sun.clone() };
    if (!job && moved(now, made)) {
      job = skyLightJob(air, { eye: up.toArray().map((v) => v * (air.bottom + Math.min(alt, air.top - air.bottom - 0.001))), sun: sun.toArray(), lut, ms });
      job.at = now;
      if (!sh) job.step(); // the first light is made at once: nothing is lit by nothing
    }
    if (job && job.step(L.skyLightRays)) {
      sh = job.sh;
      made = job.at;
      job = null;
      for (let j = 0; j < 9; j++) uniforms.uAtmSH.value[j].set(sh[j * 3], sh[j * 3 + 1], sh[j * 3 + 2]);
    }
  }
  const skyLightOn = (n) => (sh ? irradianceSH(sh, n) : [0, 0, 0]);

  const sunLight = () => {
    const r = air.bottom + uniforms.uAtmAlt.value;
    return sunTransmittance(air, lut, r, uniforms.uAtmSunMu.value);
  };

  function dispose() {
    for (const p of [skyPass, aerialPass]) { p.m.dispose(); p.g.dispose(); }
    sky.dispose(); aerial.dispose();
    uniforms.uAtmTransmittance.value.dispose(); uniforms.uAtmMulti.value.dispose();
  }

  return { uniforms, update, sunLight, skyLightOn, dispose, level: L };
}
