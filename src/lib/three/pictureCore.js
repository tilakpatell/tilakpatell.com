// Shared shader-free picture-join core for ./picture.js (classic GLSL) and
// ./pictureNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';
import { BACK, createKey } from './pictureKey';
import { EXPOSURE, airSigma, envSize, groundLight, keyLevel, shadowPlan } from './pictureRules';
import { skyEnvDue } from './skyEnv';

export const STANDARD = { roughness: 0.6, metalness: 0 };
const colour = (v, out) => (v?.isColor ? out.copy(v) : out.set(v));

export function joinPictureBase(
  { filmOn, createSky, isLit, makeUniform, initMaterials, makeMaterial, bakeSky, afterJoin = null, onDispose = null },
  { renderer, scene, tier = 'high', sun = null, dome = null, ground = 0x4a4438, visibility = Infinity, cover = 0, sunDir = null, shadows = true, span = null, keyOffset = undefined, space = false, toneMap = true } = {},
) {
  const was = { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, environment: scene.environment, intensity: scene.environmentIntensity, fogNode: scene.fogNode, sun: sun?.intensity };
  const film = toneMap ? filmOn(renderer) : false;
  const uniforms = {
    uPictureAir: makeUniform(space ? 0 : airSigma(visibility)),
    uPictureHorizon: makeUniform(new THREE.Color(0, 0, 0)),
    uPictureSunSide: makeUniform(new THREE.Color(0, 0, 0)),
    uPictureSunDir: makeUniform(new THREE.Vector3(0, 1, 0)),
  };
  const state = { cover, dome, ground: colour(ground, new THREE.Color()), dir: uniforms.uPictureSunDir.value, last: null, measure: null, bakes: 0 };
  if (sunDir) state.dir.copy(sunDir).normalize();
  const sky = dome ? createSky(renderer, envSize(tier)) : null;
  const key = sun && shadows ? createKey(renderer, sun, shadowPlan(tier, span), keyOffset) : null;
  const matCtl = initMaterials({ scene, uniforms, space, isLit });

  const meshes = (root, fn) => root?.traverse?.((o) => (o.isMesh || o.isInstancedMesh) && [].concat(o.material).every(isLit) && fn(o));
  const level = () => {
    if (sun) sun.intensity = keyLevel({ sinEl: state.dir.y, cover: state.cover, space });
  };
  const groundOf = ({ up }) => {
    const k = sun ? sun.intensity : 0;
    const of = sun ? sun.color.toArray() : [0, 0, 0];
    const albedo = state.ground.toArray();
    return [0, 1, 2].map((n) => groundLight({ albedo: albedo[n], key: k * of[n], sinEl: state.dir.y, skyUp: up[n] }));
  };
  const applyMeasure = (measure) => {
    state.measure = measure;
    uniforms.uPictureHorizon.value.fromArray(measure.horizon);
    uniforms.uPictureSunSide.value.fromArray(measure.sunSide);
  };
  const bake = () => {
    const d = state.dir;
    bakeSky(sky, state.dome, { sunDir: [d.x, d.y, d.z], groundOf: space ? null : groundOf, space, applyMeasure });
    scene.environment = sky.texture;
    scene.environmentIntensity = 1;
    state.bakes += 1;
  };

  level();
  matCtl.adopt(scene);
  let cleanup = null;
  const picture = {
    exposure: EXPOSURE,
    film,
    uniforms,
    adopt: matCtl.adopt,
    material: (opts = {}) => makeMaterial(opts, matCtl),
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
    info: () => ({ film, key: sun?.intensity ?? 0, shadow: key?.plan ?? null, sky: Boolean(sky?.texture), bakes: state.bakes, measure: state.measure, air: uniforms.uPictureAir.value, materials: matCtl.count() }),
    dispose() {
      cleanup?.();
      key?.dispose();
      sky?.dispose();
      onDispose?.(scene, was);
      scene.environment = was.environment ?? null;
      scene.environmentIntensity = was.intensity ?? 1;
      if (toneMap) {
        renderer.toneMapping = was.toneMapping;
        renderer.toneMappingExposure = was.exposure;
      }
      if (sun) sun.intensity = was.sun;
    },
  };
  cleanup = afterJoin?.(renderer, scene, picture) ?? null;
  return picture;
}
