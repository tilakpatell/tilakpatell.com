// picture.js on the node renderer: the one picture every world draws
// through (docs/decisions/2026-12-14-one-picture-every-world.md), with the
// same names and arguments. The numbers are ./pictureRules.js's, the key's
// shadow ./pictureKey.js's, the film ./filmTone.js's numbers written as
// nodes; nothing is imported from picture.js, which would bring its GLSL
// into a 'nodes' world's closure.
//
// What differs, and why:
//   - the film is a tone mapping function the renderer's library is taught
//     (three's custom slot), so the pipeline's own output maps through it;
//   - the air is the scene's fog node, one for every material that takes
//     fog, mixed before the output: adopt() has nothing to patch and only
//     counts what it met;
//   - the sky's measure is read back without waiting (the node renderer's
//     read is a promise): the first bake lights with the sky alone, and the
//     ground's bounce and the air's colour arrive with the read, a frame or
//     two on.
//
//   filmNode(colour, exposure) → the film as nodes; filmOn(renderer) → whether the library took it
//   pictureLight(c) → a sky's display colour as light, as nodes
//   rampOn(m, ramp) → `m`, a standard node material, its direct diffuse stepped as picture.js's rampOn steps it
//   joinPicture({ renderer, scene, tier, sun, dome, ground, visibility, cover, sunDir, shadows, span, keyOffset, space, toneMap }) → {
//     exposure, film, uniforms, adopt(root), material(opts) (`ramp`, as picture.js's), cast(root), receive(root),
//     set({ sunDir, cover, visibility, ground, dome }), follow(focus, { value, now, force }), info(), dispose() }

import * as THREE from 'three';
import { CubeRenderTarget, MeshBasicNodeMaterial, MeshStandardNodeMaterial, QuadMesh } from 'three/webgpu';
import { Fn, cameraPosition, clamp, cos, cubeTexture, dot, exp, float, fog, length, max, min, mix, normalView, normalize, positionLocal, positionWorld, pow, renderGroup, select, sin, smoothstep, sqrt, uniform, uv, vec3, vec4 } from 'three/tsl';
import { FILM } from './filmTone';
import { BACK, createKey } from './pictureKey';
import { EXPOSURE, LOBE, MEASURE, airSigma, envSize, groundLight, keyLevel, shadowPlan, skyMeasure } from './pictureRules';
import { skyEnvDue } from './skyEnv';
import { onDirect } from './hookNodes';
import { EPS as RAMP_EPS, rampOf } from './pictureRamp';

// ── the film ──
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

// ── the sky as the light ──
// (filmTone.js's filmInverse, a channel at a time, over the one exposure)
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
    // (the ground under the horizon, the sky easing into it over a few degrees)
    // (in space there is no ground: the sky all the way round)
    return mix(mix(uGround, skyAt(vec3(d.x, max(d.y, 0), d.z)), smoothstep(-0.06, 0.02, d.y)), skyAt(d), uSpace);
  })();
  const lightScene = new THREE.Scene().add(new THREE.Mesh(geo, develop));
  const lightCam = new THREE.CubeCamera(0.1, 100, light);
  // (pictureRules.js's measureDir: the bearing across, the elevation up; the elevation kept in the
  // alpha, so a read that comes back top row first is told from one that comes bottom first)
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
    // the dome drawn, developed and handed over at once; its measure when the read comes back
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

// the read's rows with the horizon first, whichever way up the backend hands them
export function rowsUp(px, { width, height } = MEASURE) {
  const data = px instanceof Uint16Array ? Float32Array.from(px, (h) => THREE.DataUtils.fromHalfFloat(h)) : px;
  if (!(data[3] > data[(height - 1) * width * 4 + 3])) return data;
  const out = new Float32Array(data.length);
  for (let j = 0; j < height; j++) out.set(data.subarray(j * width * 4, (j + 1) * width * 4), (height - 1 - j) * width * 4);
  return out;
}

const STANDARD = { roughness: 0.6, metalness: 0 };
const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isMeshStandardNodeMaterial || m.isMeshLambertNodeMaterial || m.isMeshPhongNodeMaterial || m.isMeshToonNodeMaterial));
const colour = (v, out) => (v?.isColor ? out.copy(v) : out.set(v));

// picture.js's ramp, as nodes (./pictureRamp.js): three's own direct term run with its diffuse sent to a
// variable of its own, the specular to the material's as ever, and that diffuse (n·l × the light's colour
// × the rest) added back as ramp(n·l) × the colour × the rest; the levels baked into the program (its
// cache key says which), read at 0.5 + 0.5·n·l as three's toon reads a gradientMap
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

export function joinPicture({ renderer, scene, tier = 'high', sun = null, dome = null, ground = 0x4a4438, visibility = Infinity, cover = 0, sunDir = null, shadows = true, span = null, keyOffset = undefined, space = false, toneMap = true } = {}) {
  const was = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, environment: scene.environment, intensity: scene.environmentIntensity, fogNode: scene.fogNode, sun: sun?.intensity };
  // (`toneMap: false`: a scene whose own last pass maps tone through the film, the map's post; the
  // renderer is left as that pass wants it, and the pass is given `exposure`)
  const film = toneMap ? filmOn(renderer) : false;
  // (the air is the scene's fog node, shared by every material: its uniforms are the render's own
  // group, read once a render; one left in a material's own group is read at the first draw and
  // never again, three r186)
  const shared = (v) => uniform(v).setGroup(renderGroup);
  const uniforms = {
    uPictureAir: shared(space ? 0 : airSigma(visibility)),
    uPictureHorizon: shared(new THREE.Color(0, 0, 0)),
    uPictureSunSide: shared(new THREE.Color(0, 0, 0)),
    uPictureSunDir: shared(new THREE.Vector3(0, 1, 0)),
  };
  const state = { cover, dome, ground: colour(ground, new THREE.Color()), dir: uniforms.uPictureSunDir.value, last: null, measure: null, bakes: 0 };
  if (sunDir) state.dir.copy(sunDir).normalize();
  const sky = dome ? createSky(renderer, envSize(tier)) : null;
  const key = sun && shadows ? createKey(renderer, sun, shadowPlan(tier, span), keyOffset) : null;
  const met = new WeakSet();
  let materials = 0;

  // the air: e^(−σd) kept, the horizon's light along the ray's bearing in the rest, before the output
  const ray = positionWorld.sub(cameraPosition);
  const flat = length(ray.xz).mul(length(uniforms.uPictureSunDir.xz));
  const toward = select(flat.greaterThan(1e-5), pow(max(dot(ray.xz, uniforms.uPictureSunDir.xz).div(max(flat, 1e-5)), 0), LOBE), 0);
  scene.fogNode = fog(mix(uniforms.uPictureHorizon, uniforms.uPictureSunSide, toward), float(1).sub(exp(uniforms.uPictureAir.mul(length(ray)).negate())));

  const adopt = (root) => {
    let n = 0;
    root?.traverse?.((o) => {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!LIT(m) || met.has(m)) continue;
        met.add(m);
        n += 1;
      }
    });
    materials += n;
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
    sky.bake(state.dome.material, {
      drawnAs: state.dome.drawn,
      sunDir: [d.x, d.y, d.z],
      groundOf: space ? null : groundOf,
      space,
      onMeasure(measure) {
        state.measure = measure;
        uniforms.uPictureHorizon.value.fromArray(measure.horizon);
        uniforms.uPictureSunSide.value.fromArray(measure.sunSide);
      },
    });
    scene.environment = sky.texture;
    scene.environmentIntensity = 1;
    state.bakes += 1;
  };

  level();
  adopt(scene);
  return {
    exposure: EXPOSURE,
    film,
    uniforms,
    adopt,
    material({ ramp = null, ...opts } = {}) {
      const m = new MeshStandardNodeMaterial({ ...STANDARD, ...opts });
      if (ramp) rampOn(m, ramp);
      met.add(m);
      materials += 1;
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
    info: () => ({ film, key: sun?.intensity ?? 0, shadow: key?.plan ?? null, sky: Boolean(sky?.texture), bakes: state.bakes, measure: state.measure, air: uniforms.uPictureAir.value, materials }),
    dispose() {
      key?.dispose();
      sky?.dispose();
      scene.fogNode = was.fogNode ?? null;
      scene.environment = was.environment ?? null;
      scene.environmentIntensity = was.intensity ?? 1;
      if (toneMap) {
        renderer.toneMapping = was.toneMapping;
        renderer.toneMappingExposure = was.exposure;
      }
      if (sun) sun.intensity = was.sun;
    },
  };
}
