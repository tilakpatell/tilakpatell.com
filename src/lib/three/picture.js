// The one picture every world draws through, on the classic renderer
// (docs/decisions/2026-12-14-one-picture-every-world.md; ./pictureNodes.js is
// its twin). A world joins it and is lit as every other is: it says where
// its sun is, hands over the dome it shows and the colour of its ground,
// and keeps no fill, no sky light and no exposure of its own. The numbers
// are ./pictureRules.js's; the film is ./filmTone.js's.
//
// What joining does:
//   - the film: the renderer maps tone through the map's film at the one
//     exposure (three's custom tone mapper, written once into its chunk, so
//     a composer's output pass maps the same way);
//   - the key: the world's one directional light at the level its
//     elevation and cover leave it, casting a real shadow over a square
//     round what the camera follows, held on whole texels;
//   - the sky as the light: the world's own dome drawn into a cube, turned
//     from the picture it is drawn as into the light that photographs as
//     that picture, the ground's bounce put under its horizon, and
//     prefiltered into scene.environment at an intensity of one. Nothing
//     else lights the shade;
//   - the air: on every lit material, before the tone map, distance keeps
//     e^(−σd) of what is seen and puts the horizon's light, measured off
//     that same sky, in its place. A world on the picture sets no scene.fog;
//   - a made material is a standard one.
//
//   filmOn(renderer) → whether the film went on (three's chunk as expected; else its ACES)
//   filmChunk(chunk) → three's tone mapping chunk with the film as its custom mapper, or null
//   pictureShader({ fragmentShader }) → { fragmentShader, swapped }: the air on a lit shader
//   PICTURE_LIGHT_GLSL: `vec3 pictureLight(vec3 c)`, a sky's display colour as light
//   PICTURE_AIR_GLSL: the air's uniforms and `vec3 pictureAir(vec3 dir)`, for a world's own shader
//   rampOn(m, ramp) → `m`, a standard material, its direct diffuse stepped by `ramp` as `material({ ramp })`'s
//     is (a copy made outside a join: hyperspace3d/shipCopy.js's toon parts)
//   joinPicture({ renderer, scene, tier, sun, dome, ground, visibility, cover, sunDir, shadows, span, keyOffset, space, toneMap }) → {
//     exposure, film, uniforms,
//     adopt(root) → how many lit materials took the air, material(opts) → a standard one in it
//       (`ramp`: its direct diffuse stepped as a toon gradient steps it, a gradientMap or its levels read
//       as three's toon reads them, or true for three bands: the specular, the sky's light, reflections
//       and the shadow three's own, ./pictureRamp.js),
//     cast(root), receive(root): what throws the key's shadow, and what only takes it,
//     set({ sunDir, cover, visibility, ground, dome }): the world's state, whenever it changes,
//     follow(focus, { value, now, force }): once a frame; `value` is what the sky moves by (the
//       hour, 0 … 1), baked again when it has moved (skyEnv.js's throttle),
//     info(), dispose() }
//   dome: { material, drawn: 'picture' (display colour, the default) | 'light' (radiance already) }
//   span: half the side of the key's shadow square (pictureRules.js's shadowPlan); keyOffset: { normal, depth }
//     in texels of it, for a scene whose models ask more than KEY_OFFSET (the ship stage's hulls)
//   toneMap: false for a scene whose own post pass maps tone through the film (the map's): the
//     renderer's tone mapper and exposure are left alone, and the pass takes `exposure`
//   space: true for a scene with no ground and no air (the map, a pocket universe, a battle in
//     orbit): the key is the full sun less `cover`, whatever its direction; the dome, if one is
//     given, lights from all round; nothing bounces and nothing hazes. A side the star does not
//     reach is as dark as the stars leave it.

import * as THREE from 'three';
import { FILM, FILM_GLSL } from './filmTone';
import { guardOf } from './frameGuard';
import { BACK, createKey } from './pictureKey';
import { EXPOSURE, LOBE, MEASURE, airSigma, envSize, groundLight, keyLevel, shadowPlan, skyMeasure } from './pictureRules';
import { skyEnvDue } from './skyEnv';
import { rampDiffuse, rampOf } from './pictureRamp';

// ── the film ──
const IDENTITY = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
const FILM_FN = FILM_GLSL.replace('vec3 film(', 'vec3 pictureFilm(');
export function filmChunk(chunk) {
  if (typeof chunk !== 'string') return null;
  if (chunk.includes('pictureFilm')) return chunk;
  if (!chunk.includes(IDENTITY)) return null;
  return chunk.replace(IDENTITY, `${FILM_FN}\nvec3 CustomToneMapping( vec3 color ) { return pictureFilm( color * toneMappingExposure ); }`);
}
export function filmOn(renderer, chunks = THREE.ShaderChunk) {
  const next = filmChunk(chunks.tonemapping_pars_fragment);
  if (next) chunks.tonemapping_pars_fragment = next;
  renderer.toneMapping = next ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  return Boolean(next);
}

// ── the sky as the light ──
// (filmTone.js's filmInverse, a channel at a time, over the one exposure)
export const PICTURE_LIGHT_GLSL = /* glsl */ `
vec3 pictureLight(vec3 c) {
  vec3 y = clamp(c, 0.0, 1.0);
  vec3 p = ${FILM.a} - y * ${FILM.c};
  vec3 q = ${FILM.b} - y * ${FILM.d};
  return (-q + sqrt(q * q + 4.0 * p * y * ${FILM.e})) / (2.0 * p) / ${EXPOSURE.toFixed(6)};
}`;
const SKY_AT = /* glsl */ `
uniform samplerCube uDrawn;
uniform float uPicture;
${PICTURE_LIGHT_GLSL}
vec3 skyAt(vec3 d) {
  vec3 c = max(textureCube(uDrawn, d).rgb, 0.0);
  return mix(c, pictureLight(c), uPicture);
}`;
const DEVELOP = {
  vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // (the ground under the horizon, the sky easing into it over a few degrees)
  // (in space there is no ground: the sky all the way round)
  fragmentShader: `${SKY_AT}\nuniform vec3 uGround;\nuniform float uSpace;\nvarying vec3 vDir;\nvoid main() { vec3 d = normalize(vDir); gl_FragColor = vec4(mix(mix(uGround, skyAt(vec3(d.x, max(d.y, 0.0), d.z)), smoothstep(-0.06, 0.02, d.y)), skyAt(d), uSpace), 1.0); }`,
};
const READ = {
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  // (pictureRules.js's measureDir: the bearing across, the elevation up)
  fragmentShader: `${SKY_AT}\nvarying vec2 vUv;\nvoid main() { float az = 6.283185307 * vUv.x; float el = 1.570796327 * vUv.y; gl_FragColor = vec4(skyAt(vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az))), 1.0); }`,
};

function createSky(renderer, size) {
  const cubeOf = () => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const drawn = cubeOf();
  const light = cubeOf();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const dome = new THREE.Mesh(geo);
  dome.frustumCulled = false;
  const domeScene = new THREE.Scene().add(dome);
  const domeCam = new THREE.CubeCamera(0.1, 100, drawn);
  const shared = { uDrawn: { value: drawn.texture }, uPicture: { value: 1 } };
  const develop = new THREE.ShaderMaterial({ ...DEVELOP, uniforms: { ...shared, uGround: { value: new THREE.Color(0, 0, 0) }, uSpace: { value: 0 } }, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false });
  const lightScene = new THREE.Scene().add(new THREE.Mesh(geo, develop));
  const lightCam = new THREE.CubeCamera(0.1, 100, light);
  const read = new THREE.ShaderMaterial({ ...READ, uniforms: shared, depthTest: false, depthWrite: false, toneMapped: false });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(quadGeo, read);
  quad.frustumCulled = false;
  const readScene = new THREE.Scene().add(quad);
  const readCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const readTarget = new THREE.WebGLRenderTarget(MEASURE.width, MEASURE.height, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const half = new Uint16Array(MEASURE.width * MEASURE.height * 4);
  const px = new Float32Array(half.length);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  return {
    texture: null,
    // the dome drawn, measured, developed over the ground it lights, and filtered
    bake(material, { drawnAs = 'picture', sunDir = null, groundOf = null, space = false } = {}) {
      dome.material = material;
      develop.uniforms.uSpace.value = space ? 1 : 0;
      shared.uPicture.value = drawnAs === 'light' ? 0 : 1;
      domeCam.update(renderer, domeScene);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(readTarget);
      renderer.render(readScene, readCam);
      renderer.readRenderTargetPixels(readTarget, 0, 0, MEASURE.width, MEASURE.height, half);
      renderer.setRenderTarget(was);
      for (let i = 0; i < half.length; i++) px[i] = THREE.DataUtils.fromHalfFloat(half[i]);
      const measure = skyMeasure(px, MEASURE, sunDir);
      if (groundOf) develop.uniforms.uGround.value.fromArray(groundOf(measure));
      lightCam.update(renderer, lightScene);
      target = pmrem.fromCubemap(light.texture, target);
      this.texture = target.texture;
      return measure;
    },
    dispose() {
      for (const o of [drawn, light, geo, develop, read, quadGeo, readTarget, target, pmrem]) o?.dispose();
      this.texture = null;
    },
  };
}

// ── the air ──
export const PICTURE_AIR_GLSL = /* glsl */ `
uniform float uPictureAir;
uniform vec3 uPictureHorizon;
uniform vec3 uPictureSunSide;
uniform vec3 uPictureSunDir;
// the horizon's light along a ray's bearing: toward the sun, the sun's side of it
vec3 pictureAir(vec3 d) {
  float fl = length(d.xz) * length(uPictureSunDir.xz);
  float toward = fl > 1e-5 ? pow(max(dot(d.xz, uPictureSunDir.xz) / fl, 0.0), ${LOBE.toFixed(1)}) : 0.0;
  return mix(uPictureHorizon, uPictureSunSide, toward);
}`;
// (the view ray in the world, from the view-space position every lit shader has; before the tone map)
const AIR = /* glsl */ `
{
  float pcKept = exp(-uPictureAir * length(vViewPosition));
  vec3 pcDir = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
  gl_FragColor.rgb = gl_FragColor.rgb * pcKept + pictureAir(pcDir) * (1.0 - pcKept);
}`;
export function pictureShader({ fragmentShader }) {
  if (!fragmentShader.includes('#include <opaque_fragment>') || !fragmentShader.includes('#include <common>')) return { fragmentShader, swapped: false };
  return { fragmentShader: fragmentShader.replace('#include <common>', `#include <common>\n${PICTURE_AIR_GLSL}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>${AIR}`), swapped: true };
}

const STANDARD = { roughness: 0.6, metalness: 0 };

// A standard material's direct light stepped by a ramp (./pictureRamp.js): three's physical lights chunk
// with RE_Direct_Physical's diffuse lit by ramp(n·l) × the light's colour, the specular three's own, the
// levels baked in (so the key names them)
export function rampOn(m, ramp) {
  const levels = rampOf(ramp === true ? undefined : ramp);
  const chunk = rampDiffuse(THREE.ShaderChunk.lights_physical_pars_fragment, levels);
  if (!chunk) throw new Error('picture: three’s direct diffuse line has moved; pictureRamp.js’s DIFFUSE_LINE wants its new form');
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', chunk);
  };
  const keyOf = m.customProgramCacheKey;
  const key = `|ramp:${Array.from(levels).join(',')}`;
  m.customProgramCacheKey = () => `${keyOf ? keyOf.call(m) : ''}${key}`;
  Object.defineProperty(m.userData, 'pictureRamp', { value: levels, enumerable: false, configurable: true });
  return m;
}
const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial));
const colour = (v, out) => (v?.isColor ? out.copy(v) : out.set(v));

export function joinPicture({ renderer, scene, tier = 'high', sun = null, dome = null, ground = 0x4a4438, visibility = Infinity, cover = 0, sunDir = null, shadows = true, span = null, keyOffset = undefined, space = false, toneMap = true } = {}) {
  const was = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, environment: scene.environment, intensity: scene.environmentIntensity, sun: sun?.intensity };
  // (`toneMap: false`: a scene whose own last pass maps tone through the film, the map's post; the
  // renderer is left as that pass wants it, and the pass is given `exposure`)
  const film = toneMap ? filmOn(renderer) : false;
  const uniforms = {
    uPictureAir: { value: space ? 0 : airSigma(visibility) },
    uPictureHorizon: { value: new THREE.Color(0, 0, 0) },
    uPictureSunSide: { value: new THREE.Color(0, 0, 0) },
    uPictureSunDir: { value: new THREE.Vector3(0, 1, 0) },
  };
  const state = { cover, dome, ground: colour(ground, new THREE.Color()), dir: uniforms.uPictureSunDir.value, last: null, measure: null, bakes: 0 };
  if (sunDir) state.dir.copy(sunDir).normalize();
  const sky = dome ? createSky(renderer, envSize(tier)) : null;
  const key = sun && shadows ? createKey(renderer, sun, shadowPlan(tier, span), keyOffset) : null;
  const patched = new Set();

  const patch = (m) => {
    if (!LIT(m) || m.userData.picture || m.userData.noPicture) return false;
    // (in space there is no air to put on it: marked as the picture's, its shader left as it is)
    if (space) {
      Object.defineProperty(m.userData, 'picture', { value: uniforms, enumerable: false, configurable: true });
      patched.add(m);
      return true;
    }
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r);
      Object.assign(sh.uniforms, uniforms);
      sh.fragmentShader = pictureShader(sh).fragmentShader;
    };
    const keyOf = m.customProgramCacheKey;
    m.customProgramCacheKey = () => `${keyOf ? keyOf.call(m) : ''}|picture`;
    // (the mark made one a copy doesn't take: Material.copy copies userData through JSON)
    Object.defineProperty(m.userData, 'picture', { value: uniforms, enumerable: false, configurable: true });
    patched.add(m);
    m.needsUpdate = true;
    return true;
  };
  const adopt = (root) => {
    let n = 0;
    root?.traverse?.((o) => {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (patch(m)) n += 1;
    });
    return n;
  };
  const meshes = (root, fn) => root?.traverse?.((o) => (o.isMesh || o.isInstancedMesh) && [].concat(o.material).every(LIT) && fn(o));
  const level = () => {
    if (sun) sun.intensity = keyLevel({ sinEl: state.dir.y, cover: state.cover, space });
  };
  // what the ground sends back, a channel at a time: the key on a level face, in its colour, and the sky over it
  const groundOf = ({ up }) => {
    const k = sun ? sun.intensity : 0;
    const of = sun ? sun.color.toArray() : [0, 0, 0];
    const albedo = state.ground.toArray();
    return [0, 1, 2].map((n) => groundLight({ albedo: albedo[n], key: k * of[n], sinEl: state.dir.y, skyUp: up[n] }));
  };
  const bake = () => {
    const d = state.dir;
    state.measure = sky.bake(state.dome.material, { drawnAs: state.dome.drawn, sunDir: [d.x, d.y, d.z], groundOf: space ? null : groundOf, space });
    uniforms.uPictureHorizon.value.fromArray(state.measure.horizon);
    uniforms.uPictureSunSide.value.fromArray(state.measure.sunSide);
    scene.environment = sky.texture;
    scene.environmentIntensity = 1;
    state.bakes += 1;
  };

  level();
  adopt(scene);
  const picture = {
    exposure: EXPOSURE,
    film,
    uniforms,
    adopt,
    material({ ramp = null, ...opts } = {}) {
      const m = new THREE.MeshStandardMaterial({ ...STANDARD, ...opts });
      if (ramp) rampOn(m, ramp);
      patch(m);
      return m;
    },
    cast(root) {
      meshes(root, (o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
    },
    receive(root) {
      meshes(root, (o) => {
        o.receiveShadow = true;
        o.castShadow = false;
      });
    },
    set({ sunDir: dir = null, cover: c = null, visibility: v = null, ground: g = null, dome: d = null } = {}) {
      if (dir) state.dir.copy(dir).normalize();
      if (c != null) state.cover = c;
      if (v != null && !space) uniforms.uPictureAir.value = airSigma(v);
      if (g != null) colour(g, state.ground);
      if (d) state.dome = d;
      if (c != null || g != null || d) state.last = null;
      level();
    },
    follow(focus, { value = 0, now = 0, force = false } = {}) {
      level();
      if (key && focus) key.follow(focus, state.dir, !space);
      else if (sun && !key) sun.position.copy(sun.target.position).addScaledVector(state.dir, BACK);
      if (sky && state.dome?.material && (force || skyEnvDue(state.last, value, now, { step: 0.01, period: 1, minMs: 2000, big: 0.05 }))) {
        bake();
        state.last = { value, at: now };
      }
    },
    info: () => ({ film, key: sun?.intensity ?? 0, shadow: key?.plan ?? null, sky: Boolean(sky?.texture), bakes: state.bakes, measure: state.measure, air: uniforms.uPictureAir.value, materials: patched.size }),
    dispose() {
      unguard?.();
      key?.dispose();
      sky?.dispose();
      scene.environment = was.environment ?? null;
      scene.environmentIntensity = was.intensity ?? 1;
      if (toneMap) {
        renderer.toneMapping = was.toneMapping;
        renderer.toneMappingExposure = was.exposure;
      }
      if (sun) sun.intensity = was.sun;
    },
  };
  // (what comes into the scene late, held back by the renderer's frame guard, is adopted before its shader is
  // made; through the picture itself, so a scene that wraps adopt, the map's space light, sees those too)
  const unguard = guardOf(renderer)?.adopt(scene, (object) => picture.adopt(object));
  return picture;
}
