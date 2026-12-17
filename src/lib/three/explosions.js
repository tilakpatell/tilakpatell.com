// What burns: a ship shot down goes up in a blast solved ahead in Houdini
// (scripts/houdini/ships/blast_bake.py) and played here as a flipbook the
// scene lights: its gas's light from six ways (lit by the scene's sun from
// wherever it is and by the ambient round it), its fire's own light,
// coloured by the temperature the bake shows the eye (a blackbody's colours,
// ./fx/blastPlan.js), and its frames slid along their motion so its 48
// frames play smooth. In vacuum (the universe) the gas swells evenly with no
// rise and thins fast, and its sparks fly straight and never slow; in air
// the ball climbs and the sparks slow and fall. Every level plays it: the
// lower ones load smaller atlases and fling fewer sparks (the same picture,
// lighter); `pop` is the lighter one.
//
// The card faces the eye and each pixel is drawn at the depth of the ball's
// near side, so a hull through a blast cuts it along a curve, not a straight
// line. Its fire is hotter than white: the scene's bloom makes the light
// round it; nothing is drawn blurred to fake one. Pooled: a few blasts made
// once and reused, a draw a blast and one for all the sparks while they
// play, and nothing after.
//
// createExplosions({ parent, small, pool, level, family, light, kindOf, load })
//   → { burst(at, size, tint), update(dt, camera, height), setMode('full' | 'pop'),
//   active, glows(into), meshes, ready, dispose }:
//   `light` is the scene's sun and ambient ({ key, ambient }: a
//   DirectionalLight and an AmbientLight; none lights it from the eye's
//   upper left); `kindOf(size)` which size of bake a blast `size` across
//   plays (./fx/blastPlan.js's blastKind, in the universe's map units);
//   `glows` what each live blast lights round it ({ at, size, colour,
//   strength }: its fire's colour and how far past white it burns, from its
//   baked heat) for a light of its own (lib/three/light/lightPool.js);
//   `load(name, level)` → Promise<{ pos, neg, mv, meta }> (tests give their own)

import * as THREE from 'three';
import { BB, createExplosionsWith } from './fx/blastCore';

const BLAST_VERT = /* glsl */ `
uniform float uRadius;
varying vec2 vP;
varying vec3 vCentre;
void main() {
  vP = position.xy;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vCentre = mv.xyz;
  mv.xy += position.xy * uRadius;
  gl_Position = projectionMatrix * mv;
}`;
const BLAST_FRAG = /* glsl */ `
// (three declares the projection for the vertex shader only; the depth of the ball's near side needs it here)
uniform mat4 projectionMatrix;
uniform sampler2D uPos;
uniform sampler2D uNeg;
uniform sampler2D uMv;
uniform vec2 uGrid;
uniform vec2 uTileA;
uniform vec2 uTileB;
uniform float uScaleA;
uniform float uScaleB;
uniform float uK;
uniform float uMotion;
uniform float uLightTop;
uniform float uHeatTop;
uniform vec3 uSunPos;
uniform vec3 uSunNeg;
uniform vec3 uSunCol;
uniform vec3 uAmb;
uniform vec3 uAlbedo;
uniform vec3 uTint;
uniform float uFire;
uniform float uSelf;
uniform float uFade;
uniform vec2 uSpin;
uniform float uRadius;
uniform float uHalf;
uniform vec3 uBB[${BB}];
varying vec2 vP;
varying vec3 vCentre;
vec2 tileUv(vec2 tile, vec2 q) {
  return vec2((tile.x + q.x) / uGrid.x, (uGrid.y - 1.0 - tile.y + q.y) / uGrid.y);
}
// (1 inside a tile, 0 outside it: a frame's tile frames only its own gas, and is empty past it)
float inside(vec2 x) {
  return step(0.004, x.x) * step(0.004, x.y) * step(x.x, 0.996) * step(x.y, 0.996);
}
vec3 bb(float u) {
  float x = clamp(u, 0.0, 1.0) * float(${BB - 1});
  int i = int(floor(x));
  return mix(uBB[i], uBB[min(i + 1, ${BB - 1})], fract(x));
}
void main() {
  // the card's point in the bake's frame: turned back by the card's spin
  vec2 p = vec2(vP.x * uSpin.x + vP.y * uSpin.y, -vP.x * uSpin.y + vP.y * uSpin.x);
  vec2 q = p * 0.5 + 0.5;
  if (any(lessThan(q, vec2(0.004))) || any(greaterThan(q, vec2(0.996)))) discard;
  // the point in each frame's own tile (the card is as wide as the wider frame)
  vec2 qA = (q - 0.5) * uScaleA + 0.5;
  vec2 qB = (q - 0.5) * uScaleB + 0.5;
  // each frame slid along its gas's motion toward the moment between them
  vec2 vA = (texture2D(uMv, tileUv(uTileA, clamp(qA, 0.004, 0.996))).rg * 2.0 - 1.0) * uMotion;
  vec2 vB = (texture2D(uMv, tileUv(uTileB, clamp(qB, 0.004, 0.996))).rg * 2.0 - 1.0) * uMotion;
  vec2 qa = qA - vA * uK;
  vec2 qb = qB + vB * (1.0 - uK);
  float ia = inside(qa);
  float ib = inside(qb);
  qa = clamp(qa, 0.004, 0.996);
  qb = clamp(qb, 0.004, 0.996);
  vec4 P = mix(texture2D(uPos, tileUv(uTileA, qa)) * ia, texture2D(uPos, tileUv(uTileB, qb)) * ib, uK);
  vec4 N = mix(texture2D(uNeg, tileUv(uTileA, qa)) * ia, texture2D(uNeg, tileUv(uTileB, qb)) * ib, uK);
  float seenT = mix(texture2D(uMv, tileUv(uTileA, qa)).a * ia, texture2D(uMv, tileUv(uTileB, qb)).a * ib, uK);
  // the six ways it was lit (sqrt-encoded), weighed by where the sun is
  vec3 lp = P.rgb * P.rgb * uLightTop;
  vec3 ln = N.rgb * N.rgb * uLightTop;
  float sun = dot(lp, uSunPos) + dot(ln, uSunNeg);
  float around = (lp.r + lp.g + lp.b + ln.r + ln.g + ln.b) / 6.0;
  float alpha = P.a * uFade;
  vec3 col = uAlbedo * (sun * uSunCol + around * (uAmb + uSelf * bb(0.7)));
  // its fire: the heat the eye sees, the colour of the temperature it sees
  float heat = N.a * N.a * uHeatTop;
  col += bb(seenT) * uTint * heat * uFire;
  gl_FragColor = vec4(col * uFade, alpha);
  // at the depth of the ball's near side (the gas's own radius is uRadius / uHalf)
  float rg = uRadius / uHalf;
  vec2 off = vP * uRadius;
  float dz = sqrt(max(0.0, rg * rg - dot(off, off)));
  vec4 clip = projectionMatrix * vec4(vCentre.xy + off, vCentre.z + dz, 1.0);
  gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
}`;

// the sparks: each a streak from where it was a shutter ago to where it is,
// at least a pixel wide (and dimmer by as much as it was widened)
const SPARK_VERT = /* glsl */ `
attribute vec3 aHead;
attribute vec3 aTail;
attribute vec2 aHW;
uniform float uPixel;
varying float vHeat;
varying vec2 vUv;
void main() {
  vec4 h = modelViewMatrix * vec4(aHead, 1.0);
  vec4 t = modelViewMatrix * vec4(aTail, 1.0);
  vec2 d = h.xy / max(-h.z, 1e-4) - t.xy / max(-t.z, 1e-4);
  vec2 dir = length(d) > 1e-6 ? normalize(d) : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x);
  float along = position.x * 0.5 + 0.5;
  vec4 p = mix(t, h, along);
  float w = max(aHW.y, uPixel * max(-p.z, 1e-4) * 0.75);
  p.xy += n * position.y * w + dir * position.x * w;
  vHeat = aHW.x * aHW.y / w;
  vUv = vec2(along, position.y);
  gl_Position = projectionMatrix * p;
}`;
const SPARK_FRAG = /* glsl */ `
uniform vec3 uBB[${BB}];
varying float vHeat;
varying vec2 vUv;
vec3 bb(float u) {
  float x = clamp(u, 0.0, 1.0) * float(${BB - 1});
  int i = int(floor(x));
  return mix(uBB[i], uBB[min(i + 1, ${BB - 1})], fract(x));
}
void main() {
  float across = exp(-vUv.y * vUv.y * 3.0);
  float head = mix(0.2, 1.0, vUv.x);
  float k = across * head;
  gl_FragColor = vec4(bb(0.25 + 0.6 * clamp(vHeat, 0.0, 1.0)) * vHeat * (2.0 + 14.0 * vHeat) * k, 0.0);
}`;

// a blast's material and the sparks' (exported for the twins' comparison: scripts/twin-parity)
export function blastMaterial(table) {
  const u = {
    uPos: { value: null }, uNeg: { value: null }, uMv: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uTileA: { value: new THREE.Vector2() }, uTileB: { value: new THREE.Vector2() }, uScaleA: { value: 1 }, uScaleB: { value: 1 },
    uK: { value: 0 }, uMotion: { value: 0 }, uLightTop: { value: 1 }, uHeatTop: { value: 1 }, uSunPos: { value: new THREE.Vector3() }, uSunNeg: { value: new THREE.Vector3() },
    uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uAlbedo: { value: new THREE.Color() }, uTint: { value: new THREE.Color(1, 1, 1) },
    uFire: { value: 1 }, uSelf: { value: 0 }, uFade: { value: 1 }, uSpin: { value: new THREE.Vector2(1, 0) }, uRadius: { value: 0 }, uHalf: { value: 1.6 }, uBB: { value: table },
  };
  return new THREE.ShaderMaterial({ vertexShader: BLAST_VERT, fragmentShader: BLAST_FRAG, uniforms: u, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
}

export function sparkMaterial(table) {
  return new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uPixel: { value: 0.001 }, uBB: { value: table } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
}

export const createExplosions = (opts) => createExplosionsWith({ blastMaterial, sparkMaterial }, opts);
