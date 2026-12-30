// The Shire's moving light and smoke: Gandalf's fireworks (five kinds, one
// to a colour) and the dragon Merry and Pippin let off, smoke rings, the
// chimneys' smoke, fireflies at night and butterflies by day, and the little
// bursts that say something happened. All soft billboards and simple meshes,
// pooled, nothing downloaded.
//
// On the node renderer: delegates CPU pooling/step logic to ../../shire/fxCore.js,
// with node materials line for line with the GLSL and uniforms under the GLSL's
// names on `material.uniforms`. What differs, and why:
// - Each ring has a material of its own made fresh (the GLSL cloned one,
//   and a node material's clone shares its uniform nodes).
// - The fireflies were points sized by gl_PointSize, and the node renderer
//   draws a point one pixel wide: each is a sprite instanced once a fly
//   (PointsNodeMaterial on a Sprite with a count, `position` and `aSeed`
//   instance attributes over the same arrays), its sizeNode the GLSL's
//   gl_PointSize; toneMapped off, as the GLSL had no tone-mapping chunk.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { Fn, abs, cos, dot, floor, fract, instancedBufferAttribute, length, mix, normalLocal, normalize, positionView, pow, screenDPR, sin, smoothstep, transformNormalToView, uniform, uv, varying, vec2, vec3 } from 'three/tsl';
import { hot } from '../../../../lib/three/stage3dNodes';
import { FIRE, createParticles } from '../kit';
import { R, SWATCH, createFxCore } from '../../shire/fxCore';

export { SWATCH };

// chimney smoke: warm and thin where it leaves the pot (the hearth's light in it), cooling to the sky's blue-grey and
// thinning to nothing, so the overlapping wisps build a soft plume and never a row of discs
const SMOKE = [
  [0, 0.62, 0.55, 0.47, 0],
  [0.08, 0.6, 0.55, 0.5, 0.18],
  [0.3, 0.66, 0.65, 0.64, 0.2],
  [0.65, 0.6, 0.62, 0.66, 0.1],
  [1, 0.52, 0.55, 0.62, 0],
];

// the rings' GLSL noise
const hash = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)), 'float');
const noise = Fn(([p]) => {
  const i = floor(p);
  const f0 = fract(p);
  const f = f0.mul(f0).mul(f0.mul(-2).add(3));
  return mix(mix(hash(i), hash(i.add(vec2(1, 0))), f.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), f.x), f.y);
}, 'float');

// (GLSL's smoothstep with its edges reversed, defined in WGSL)
const fall = (a, b, x) => smoothstep(b, a, x).oneMinus();

// a smoke ring's material: wisps along the torus, thinning at its edge
// as seen (the view-space normal's z), lit a little from above
function ringMaterial() {
  const uniforms = {
    uOpacity: uniform(0.8),
    uTime: uniform(0),
    uLight: uniform(new THREE.Color(0xf4f0e8)),
  };
  const u = uniforms;
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const vUv = varying(uv(), 'vUv');
  const vN = varying(normalize(transformNormalToView(normalLocal)), 'vN');
  const wisp = noise(vec2(vUv.x.mul(24).add(u.uTime.mul(0.6)), vUv.y.mul(4)))
    .mul(0.6)
    .add(noise(vec2(vUv.x.mul(60).sub(u.uTime), vUv.y.mul(9))).mul(0.4));
  const edge = pow(abs(vN.z), 0.8);
  material.colorNode = u.uLight.mul(vN.y.mul(0.35).add(0.75));
  material.opacityNode = u.uOpacity.mul(edge).mul(wisp.mul(0.55).add(0.45));
  material.uniforms = uniforms;
  return material;
}

// the fireflies' material: `position` and `seed` instance attributes, each
// fly wandering about its place and glowing on and off
function flyMaterial(position, seed) {
  const uniforms = { uTime: uniform(0), uOn: uniform(0), uSize: uniform(14) };
  const u = uniforms;
  const material = new PointsNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
    sizeAttenuation: false,
  });
  material.positionNode = position.add(vec3(sin(u.uTime.mul(0.6).add(seed.mul(12))).mul(0.9), sin(u.uTime.mul(0.9).add(seed.mul(7))).mul(0.35), cos(u.uTime.mul(0.5).add(seed.mul(9))).mul(0.9)));
  const glow = pow(
    sin(u.uTime.mul(2.2).add(seed.mul(30)))
      .mul(0.5)
      .add(0.5),
    3,
  )
    .mul(0.65)
    .add(0.35);
  const vGlow = varying(glow, 'vGlow');
  // gl_PointSize, in the drawing buffer's pixels (the sprite multiplies by the DPR again)
  material.sizeNode = u.uSize.mul(glow).div(positionView.z.negate()).mul(10).div(screenDPR);
  const a = fall(0.5, 0, length(uv().sub(0.5)));
  material.colorNode = vec3(2.4, 2.6, 0.9).mul(a).mul(vGlow).mul(u.uOn);
  material.opacityNode = a.mul(u.uOn);
  material.uniforms = uniforms;
  return material;
}

// (a wisp a call, its own size, speed and life, leaning off downwind and curling as it climbs, spreading wide)
const emitChimney = (smoke, at) => smoke.emit(at.x + R(0.12), at.y, at.z + R(0.12), 0.3 + R(0.18), 0.55 + Math.random() * 0.55, R(0.18), 5 + Math.random() * 3.5, 0.14 + Math.random() * 0.16, 1.5 + Math.random() * 1.6);

const makeFlies = (flyGeo, flyPos, flySeed, count) => {
  // (instance attributes, under the GLSL's names, held by a geometry of
  // their own: the sprite draws its own quad)
  flyGeo.setAttribute('position', new THREE.InstancedBufferAttribute(flyPos, 3));
  flyGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(flySeed, 1));
  const flyMat = flyMaterial(instancedBufferAttribute(flyGeo.attributes.position), instancedBufferAttribute(flyGeo.attributes.aSeed));
  const flies = new THREE.Sprite(flyMat);
  flies.count = count;
  return { flies, flyMat };
};

export function createFx(scene, opts = {}) {
  return createFxCore(scene, opts, {
    hot,
    FIRE,
    createParticles,
    smokeSpec: { ramp: SMOKE, additive: false, gravity: 0.18, drag: 0.32, swirl: 0.7 },
    makeRingMaterial: ringMaterial,
    makeFlies,
    emitChimney,
  });
}
