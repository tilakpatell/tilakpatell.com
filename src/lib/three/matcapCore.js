// Shared shader-free matcap cache, key and sphere setup for ./matcap.js
// (classic) and ./matcapNodes.js (node renderer). Holds no GLSL and no three/tsl.

import * as THREE from 'three';

const DEG = Math.PI / 180;
const hex = (c) => (c?.isColor ? c.getHexString() : '-');
const n = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : '-');

function sunElevation(sun) {
  if (!sun) return 45 * DEG;
  const d = new THREE.Vector3().subVectors(sun.position, sun.target?.position ?? new THREE.Vector3());
  if (d.lengthSq() < 1e-9) return 45 * DEG;
  d.normalize();
  return Math.asin(Math.min(1, Math.max(-1, d.y)));
}

export function matcapKey({ roughness = 1, metalness = 0, size = 128 } = {}, { sun, hemi, env } = {}) {
  return [n(roughness, 2), n(metalness, 2), size, hex(sun?.color), n(sun?.intensity), n(sunElevation(sun), 2), hex(hemi?.color), hex(hemi?.groundColor), n(hemi?.intensity), env ? env.uuid : '-'].join('|');
}

const caches = new WeakMap();
const cacheOf = (renderer) => {
  let c = caches.get(renderer);
  if (!c) caches.set(renderer, (c = new Map()));
  return c;
};

export function bakeMatcapWith({ makeTarget, makeSphereMaterial, renderTo }, renderer, { roughness = 1, metalness = 0, size = 128 } = {}, lights = {}) {
  const key = matcapKey({ roughness, metalness, size }, lights);
  const cache = cacheOf(renderer);
  const hit = cache.get(key);
  if (hit) return hit.texture;
  const target = makeTarget(size);
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(1, 64, 48);
  const material = makeSphereMaterial({ color: 0xffffff, roughness, metalness });
  scene.add(new THREE.Mesh(geometry, material));
  if (lights.hemi) scene.add(new THREE.HemisphereLight(lights.hemi.color, lights.hemi.groundColor, lights.hemi.intensity));
  if (lights.sun) {
    const e = Math.min(75 * DEG, Math.max(15 * DEG, sunElevation(lights.sun)));
    const keyLight = new THREE.DirectionalLight(lights.sun.color, lights.sun.intensity);
    keyLight.position.set(-Math.cos(e) * Math.SQRT1_2, Math.sin(e), Math.cos(e) * Math.SQRT1_2);
    scene.add(keyLight);
  }
  if (lights.env) scene.environment = lights.env;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.set(0, 0, 5);
  const kept = renderer.getRenderTarget?.() ?? null;
  renderTo(renderer, target, scene, camera, size);
  renderer.setRenderTarget(kept);
  geometry.dispose();
  material.dispose();
  cache.set(key, target);
  return target.texture;
}

const LIT = (m) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);
const glows = (m) => m.emissive && m.emissive.getHex() !== 0 && (m.emissiveIntensity ?? 1) > 0;

export function matcapForWith({ bakeMatcap, makeMatcapMaterial, copyHooks }, material, renderer, lights) {
  if (!LIT(material) || glows(material)) return material;
  const matcap = bakeMatcap(renderer, { roughness: material.roughness ?? 0.8, metalness: material.metalness ?? 0 }, lights);
  const out = makeMatcapMaterial({
    matcap,
    color: material.color.clone(),
    map: material.map ?? null,
    normalMap: material.normalMap ?? null,
    vertexColors: material.vertexColors,
    side: material.side,
    alphaTest: material.alphaTest,
    transparent: material.transparent,
    opacity: material.opacity,
    flatShading: material.flatShading,
    fog: material.fog,
  });
  out.name = material.name;
  out.userData = { ...material.userData, matcapOf: material.uuid };
  copyHooks(material, out);
  return out;
}

export function disposeMatcaps(renderer) {
  const c = caches.get(renderer);
  if (!c) return;
  for (const t of c.values()) t.dispose();
  c.clear();
}
