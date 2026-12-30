// picture.js on the node renderer: custom tone map node, fogNode air, async
// sky readback and direct diffuse ramp hook. Shared joinPicture lifecycle
// lives in ./pictureCore.js (free of GLSL).

import * as THREE from 'three';
import { CubeRenderTarget, MeshBasicNodeMaterial, MeshStandardNodeMaterial, QuadMesh } from 'three/webgpu';
import { Fn, cameraPosition, clamp, cos, cubeTexture, dot, exp, float, fog, length, max, min, mix, normalView, normalize, positionLocal, positionWorld, pow, renderGroup, select, sin, smoothstep, sqrt, uniform, uv, vec3, vec4 } from 'three/tsl';
import { FILM } from './filmTone';
import { onDirect } from './hookNodes';
import { STANDARD, joinPictureBase } from './pictureCore';
import { EPS as RAMP_EPS, rampOf } from './pictureRamp';
import { EXPOSURE, LOBE, MEASURE, skyMeasure } from './pictureRules';

export const filmNode = /*@__PURE__*/ Fn(([colour, exposure]) => {
  const x = max(colour.mul(exposure), 0);
  return min(x.mul(x.mul(FILM.a).add(FILM.b)).div(x.mul(x.mul(FILM.c).add(FILM.d)).add(FILM.e)), 1);
});
export function filmOn(renderer) {
  const library = renderer.library;
  const taught = Boolean(library?.addToneMapping);
  if (taught && library.getToneMappingFunction(THREE.CustomToneMapping) !== filmNode) library.addToneMapping(filmNode, THREE.CustomToneMapping);
  renderer.toneMapping = taught ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  return taught;
}

export const pictureLight = (c) => {
  const y = clamp(c, 0, 1);
  const p = float(FILM.a).sub(y.mul(FILM.c));
  const q = float(FILM.b).sub(y.mul(FILM.d));
  return q
    .negate()
    .add(sqrt(q.mul(q).add(p.mul(y).mul(4 * FILM.e))))
    .div(p.mul(2))
    .div(EXPOSURE);
};

function createSky(renderer, size) {
  const cubeOf = () => new CubeRenderTarget(size, { type: THREE.HalfFloatType });
  const drawn = cubeOf();
  const light = cubeOf();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const dome = new THREE.Mesh(geo);
  dome.frustumCulled = false;
  const domeScene = new THREE.Scene().add(dome);
  const domeCam = new THREE.CubeCamera(0.1, 100, drawn);
  const uPicture = uniform(1);
  const uGround = uniform(new THREE.Color(0, 0, 0));
  const uSpace = uniform(0);
  const skyAt = (d) => {
    const c = max(cubeTexture(drawn.texture, d).rgb, 0);
    return mix(c, pictureLight(c), uPicture);
  };
  const develop = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
  develop.colorNode = Fn(() => {
    const d = normalize(positionLocal);
    return mix(mix(uGround, skyAt(vec3(d.x, max(d.y, 0), d.z)), smoothstep(-0.06, 0.02, d.y)), skyAt(d), uSpace);
  })();
  const lightScene = new THREE.Scene().add(new THREE.Mesh(geo, develop));
  const lightCam = new THREE.CubeCamera(0.1, 100, light);
  const read = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, fog: false });
  read.outputNode = Fn(() => {
    const az = uv().x.mul(2 * Math.PI);
    const el = uv().y.mul(Math.PI / 2);
    return vec4(skyAt(vec3(cos(el).mul(cos(az)), sin(el), cos(el).mul(sin(az)))), uv().y);
  })();
  const quad = new QuadMesh(read);
  const readTarget = new THREE.RenderTarget(MEASURE.width, MEASURE.height, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false });
  let gone = false;
  let turn = 0;
  const api = {
    texture: null,
    bake(material, { drawnAs = 'picture', sunDir = null, groundOf = null, onMeasure = null, space = false } = {}) {
      dome.material = material;
      uSpace.value = space ? 1 : 0;
      uPicture.value = drawnAs === 'light' ? 0 : 1;
      domeCam.update(renderer, domeScene);
      lightCam.update(renderer, lightScene);
      light.texture.needsPMREMUpdate = true;
      api.texture = light.texture;
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(readTarget);
      quad.render(renderer);
      renderer.setRenderTarget(was);
      const mine = ++turn;
      Promise.resolve(renderer.readRenderTargetPixelsAsync?.(readTarget, 0, 0, MEASURE.width, MEASURE.height))
        .then((px) => {
          if (gone || mine !== turn || !px) return;
          const measure = skyMeasure(rowsUp(px), MEASURE, sunDir);
          if (groundOf) uGround.value.fromArray(groundOf(measure));
          lightCam.update(renderer, lightScene);
          light.texture.needsPMREMUpdate = true;
          onMeasure?.(measure);
        })
        .catch(() => {});
    },
    dispose() {
      gone = true;
      for (const o of [drawn, light, geo, develop, read, readTarget]) o.dispose();
      api.texture = null;
    },
  };
  return api;
}

export function rowsUp(px, { width, height } = MEASURE) {
  const data = px instanceof Uint16Array ? Float32Array.from(px, (h) => THREE.DataUtils.fromHalfFloat(h)) : px;
  if (!(data[3] > data[(height - 1) * width * 4 + 3])) return data;
  const out = new Float32Array(data.length);
  for (let j = 0; j < height; j++) out.set(data.subarray(j * width * 4, (j + 1) * width * 4), (height - 1 - j) * width * 4);
  return out;
}

const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isMeshStandardNodeMaterial || m.isMeshLambertNodeMaterial || m.isMeshPhongNodeMaterial || m.isMeshToonNodeMaterial));

const rampStep = (levels) => (nl) => {
  const n = levels.length;
  const i = min(nl, 1).mul(0.5).add(0.5).mul(n).floor().min(n - 1);
  let level = float(levels[0]);
  for (let k = 1; k < n; k++) level = select(i.greaterThanEqual(k), float(levels[k]), level);
  return select(nl.lessThanEqual(0), float(0), level);
};
export function rampOn(m, ramp) {
  const levels = Array.from(rampOf(ramp === true ? undefined : ramp));
  const step = rampStep(levels);
  onDirect(
    m,
    (input, call) => {
      const nl = normalView.dot(input.lightDirection);
      const diffuse = vec3(0).toVar();
      const out = call({ ...input, reflectedLight: { ...input.reflectedLight, directDiffuse: diffuse } });
      input.reflectedLight.directDiffuse.addAssign(diffuse.mul(step(nl).div(max(nl, RAMP_EPS))));
      return out;
    },
    `ramp:${levels.join(',')}`,
  );
  return m;
}

const DEPS = {
  filmOn,
  createSky,
  isLit: LIT,
  makeUniform: (v) => uniform(v).setGroup(renderGroup),
  initMaterials({ scene, uniforms, isLit }) {
    const met = new WeakSet();
    let materials = 0;
    const ray = positionWorld.sub(cameraPosition);
    const flat = length(ray.xz).mul(length(uniforms.uPictureSunDir.xz));
    const toward = select(flat.greaterThan(1e-5), pow(max(dot(ray.xz, uniforms.uPictureSunDir.xz).div(max(flat, 1e-5)), 0), LOBE), 0);
    scene.fogNode = fog(mix(uniforms.uPictureHorizon, uniforms.uPictureSunSide, toward), float(1).sub(exp(uniforms.uPictureAir.mul(length(ray)).negate())));
    return {
      track(m) {
        met.add(m);
        materials += 1;
      },
      adopt(root) {
        let n = 0;
        root?.traverse?.((o) => {
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (!isLit(m) || met.has(m)) continue;
            met.add(m);
            n += 1;
          }
        });
        materials += n;
        return n;
      },
      count: () => materials,
    };
  },
  makeMaterial({ ramp = null, ...opts }, matCtl) {
    const m = new MeshStandardNodeMaterial({ ...STANDARD, ...opts });
    if (ramp) rampOn(m, ramp);
    matCtl.track(m);
    return m;
  },
  bakeSky(sky, dome, { sunDir, groundOf, space, applyMeasure }) {
    sky.bake(dome.material, { drawnAs: dome.drawn, sunDir, groundOf, space, onMeasure: applyMeasure });
  },
  onDispose(scene, was) {
    scene.fogNode = was.fogNode ?? null;
  },
};

export const joinPicture = (opts) => joinPictureBase(DEPS, opts);
