// The one picture every world draws through, on the classic renderer
// (docs/decisions/2026-12-14-one-picture-every-world.md; ./pictureNodes.js is
// its twin). Shared joinPicture lifecycle lives in ./pictureCore.js so
// pictureNodes.js reaches no GLSL.

import * as THREE from 'three';
import { FILM, FILM_GLSL } from './filmTone';
import { guardOf } from './frameGuard';
import { STANDARD, joinPictureBase } from './pictureCore';
import { rampDiffuse, rampOf } from './pictureRamp';
import { EXPOSURE, LOBE, MEASURE, skyMeasure } from './pictureRules';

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
  fragmentShader: `${SKY_AT}\nuniform vec3 uGround;\nuniform float uSpace;\nvarying vec3 vDir;\nvoid main() { vec3 d = normalize(vDir); gl_FragColor = vec4(mix(mix(uGround, skyAt(vec3(d.x, max(d.y, 0.0), d.z)), smoothstep(-0.06, 0.02, d.y)), skyAt(d), uSpace), 1.0); }`,
};
const READ = {
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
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

export const PICTURE_AIR_GLSL = /* glsl */ `
uniform float uPictureAir;
uniform vec3 uPictureHorizon;
uniform vec3 uPictureSunSide;
uniform vec3 uPictureSunDir;
vec3 pictureAir(vec3 d) {
  float fl = length(d.xz) * length(uPictureSunDir.xz);
  float toward = fl > 1e-5 ? pow(max(dot(d.xz, uPictureSunDir.xz) / fl, 0.0), ${LOBE.toFixed(1)}) : 0.0;
  return mix(uPictureHorizon, uPictureSunSide, toward);
}`;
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

const DEPS = {
  filmOn,
  createSky,
  isLit: LIT,
  makeUniform: (value) => ({ value }),
  initMaterials({ uniforms, space, isLit }) {
    const patched = new Set();
    const patch = (m) => {
      if (!isLit(m) || m.userData.picture || m.userData.noPicture) return false;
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
      Object.defineProperty(m.userData, 'picture', { value: uniforms, enumerable: false, configurable: true });
      patched.add(m);
      m.needsUpdate = true;
      return true;
    };
    return {
      patch,
      adopt(root) {
        let n = 0;
        root?.traverse?.((o) => {
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (patch(m)) n += 1;
        });
        return n;
      },
      count: () => patched.size,
    };
  },
  makeMaterial({ ramp = null, ...opts }, matCtl) {
    const m = new THREE.MeshStandardMaterial({ ...STANDARD, ...opts });
    if (ramp) rampOn(m, ramp);
    matCtl.patch(m);
    return m;
  },
  bakeSky(sky, dome, { sunDir, groundOf, space, applyMeasure }) {
    applyMeasure(sky.bake(dome.material, { drawnAs: dome.drawn, sunDir, groundOf, space }));
  },
  afterJoin: (renderer, scene, picture) => guardOf(renderer)?.adopt(scene, (object) => picture.adopt(object)),
};

export const joinPicture = (opts) => joinPictureBase(DEPS, opts);
