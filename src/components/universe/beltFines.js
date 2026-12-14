// What a belt is mostly made of, and what the eye sees of one from far off.
//
// belt.js's rocks are the ones the ship meets: a couple of thousand, each a
// mesh and a collider. A real belt has a hundred small bodies for every one
// that size, and from across the system it is those, and the dust they grind
// each other into, that make it a band at all. This file draws both, beside
// the rocks and turning with them, and neither is met by the ship: the
// largest is under a ship's length.
//
// The fines: bodies whose sizes follow the law a belt that has ground
// itself down settles to (a body count over a size D that goes as D^-2.5:
// Dohnanyi's), sown across the band as the rocks are. Each is one point.
// Under a pixel it is a speck whose light is the sunlit share of the disc
// it would show (the H–G law of real small bodies: whole with the sun behind
// the eye, a fifth at 45°, all but nothing from its night side), so the arc of the belt beyond the sun
// is lit and the arc on the eye's side is dark, and its light is spread
// over its own share of the pixel. Over a few pixels it is drawn as the
// lumpy thing it is: an uneven outline, faces turned by a seeded relief,
// lit from where the sun is and black away from it. Nearer than a point
// can be drawn (uMax pixels) it fades as it passes.
//
// The dust: a sheet in the belt's plane, light added, thickest where the
// rocks are. It throws the sun's light mostly forward (lib/three/phase), so
// it glows where the eye looks through it toward the sun and is all but
// gone with the sun behind. It is a trace on purpose, and goes as the eye
// comes down into the belt, where flightDust's specks are the dust.
//
// A far speck is given a least size, FINES.floor of a pixel (of a picture
// 720 high) for the biggest and less by their size for the rest, out to FINES.ref of the
// band's radius, past which that floor shrinks as the distance grows: a
// body 0.1 across seen from 1,800 off is a twentieth of a pixel, and a
// picture of the map with nothing in the belt but its 2,000 rocks is what
// read as scattered pebbles.
//
// fineSize(u, { least, most, q }) → a size by the law, for u in [0, 1) (pure)
// lambertPhase(cos) → the lit share of a ball's disc, 0…1 (pure; what a speck was lit by till the H–G law)
// hgPhase(cos, G) → a real small body's brightness by phase, 1 at opposition (pure; what a speck is lit by)
// fineBodies({ band, seed, count, scale, tones }) → { position, size, tone, seed } typed arrays (pure)
// finesFor({ tier, small }) → how many
// createFines({ band, seed, scale, tones, tier, small, light }) → THREE.Points
// createBeltDust({ band, tint, strength }) → THREE.Mesh
// farSmaller(material, band): the band's rocks drawn smaller far off (FAR)

import * as THREE from 'three';
import { rng } from '../../lib/three/rock';
import { PHASE, PHASE_GLSL } from '../../lib/three/phase';

export const FINES = Object.freeze({
  least: 0.02, // the smallest drawn, in the map's units (the ship is 0.26 long)
  most: 0.2, // the largest: under the ship's length, so nothing flown through is bigger than the ship
  q: 2.5, // the count over a size D goes as D^-q
  floor: 0.9, // the least a far speck is drawn, for the largest: in pixels of a picture `tall` high
  tall: 720,
  pow: 0.85, // …and for the rest, their share of the largest's size to this power
  ref: 4.5, // …held out to this many of the band's mean radius
  max: 56, // a point is drawn no bigger than this many pixels, and fades toward it
  light: 2.4, // a sunlit face at the middle of the band, before its colour
  ambient: 0, // its night side keeps nothing: one sun, no fill (the owner, 2026-12-14)
  decay: 1.4, // the sun's fall across the band (the map's sun light's)
});

export const finesFor = ({ tier = 'high', small = false } = {}) => Math.round(({ low: 12000, mid: 36000 }[tier] ?? 96000) * (small ? 0.4 : 1));

// The inverse of the law's share: N(> D) ∝ D^-q between `least` and `most`.
export function fineSize(u, { least = FINES.least, most = FINES.most, q = FINES.q } = {}) {
  const k = 1 - (least / most) ** q;
  return least * (1 - Math.min(Math.max(u, 0), 1) * k) ** (-1 / q);
}

// A Lambert ball's phase: (sin α + (π − α) cos α) / π, α the angle at the body between the sun and the eye.
export function lambertPhase(cos) {
  const c = Math.min(1, Math.max(-1, cos));
  const a = Math.acos(c);
  return Math.max(0, (Math.sin(a) + (Math.PI - a) * c) / Math.PI);
}

// What a real small body does instead: the H–G law the Minor Planet Center reduces every asteroid's brightness by
// (Bowell et al. 1989). q(α) = (1 − G) Φ1 + G Φ2, Φi = exp(−Ai tan(α/2)^Bi). It falls far faster than a Lambert
// ball's: a fifth of full at 45°, a twentieth side on. G is the slope, 0.15 for a mean asteroid.
export const HG = Object.freeze({ G: 0.15, A1: 3.332, B1: 0.631, A2: 1.862, B2: 1.218 });
export function hgPhase(cos, G = HG.G) {
  const a = Math.acos(Math.min(1, Math.max(-1, cos)));
  const t = Math.tan(Math.min(a, Math.PI - 1e-3) / 2);
  return (1 - G) * Math.exp(-HG.A1 * t ** HG.B1) + G * Math.exp(-HG.A2 * t ** HG.B2);
}

export function fineBodies({ band, seed = 1977, count = 96000, scale = 1, tones = ['#8b857c'] } = {}) {
  const rand = rng(seed ^ 0xf17e5);
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const tone = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const colours = tones.map((t) => new THREE.Color(t));
  const mid = (band.inner + band.outer) / 2;
  const width = band.outer - band.inner;
  for (let i = 0; i < count; i++) {
    // across the band as the rocks are (most in the middle), a little past its edges, where a belt thins out and does not stop
    const across = ((rand() + rand() + rand()) / 3 - 0.5) * 1.25;
    const r = mid + across * width;
    const a = rand() * Math.PI * 2;
    const y = (rand() + rand() - 1) * 0.5 * band.height * Math.max(0.15, 1 - Math.abs(across) * 1.4);
    position.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    size[i] = fineSize(rand()) * scale;
    const c = colours[Math.floor(rand() * colours.length)];
    const tint = 0.7 + rand() * 0.5;
    tone.set([c.r * tint, c.g * tint, c.b * tint], i * 3);
    seeds[i] = rand();
  }
  return { position, size, tone, seed: seeds };
}

const eyeIn = (() => {
  const inverse = new THREE.Matrix4();
  return (object, camera, into) => into.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(object.matrixWorld).invert());
})();

const FINE_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aTone;
attribute float aSeed;
uniform vec3 uEye;
uniform float uFocal, uFloor, uBig, uRef, uMax, uMid, uPow;
varying vec3 vTone;
varying vec3 vSun;
varying float vPx, vCover, vLit, vFall, vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = max(length(mv.xyz), 1e-3);
  float px = max(aSize * uFocal / dist, uFloor * pow(aSize / uBig, uPow) * min(1.0, uRef / dist));
  vPx = px;
  // under a pixel: its light over its share of the one it is drawn in; and gone as it comes past the eye
  vCover = min(1.0, px * px) * (1.0 - smoothstep(uMax * 0.6, uMax, px));
  gl_PointSize = clamp(px + 1.0, 1.0, uMax + 1.0);
  vec3 toSun = normalize(-position);
  float c = clamp(dot(toSun, normalize(uEye - position)), -1.0, 1.0);
  // (the H–G law, hgPhase: a ball's mean over its lit disc at opposition is two thirds of a face square on to the sun)
  float tanHalf = tan(min(acos(c), 3.1406) * 0.5);
  vLit = ((1.0 - ${HG.G.toFixed(2)}) * exp(-${HG.A1} * pow(tanHalf, ${HG.B1})) + ${HG.G.toFixed(2)} * exp(-${HG.A2} * pow(tanHalf, ${HG.B2}))) * 0.6667;
  vFall = pow(uMid / max(length(position), 1.0), ${FINES.decay.toFixed(1)});
  vSun = normalize(mat3(modelViewMatrix) * toSun);
  vTone = aTone;
  vSeed = aSeed;
  gl_Position = projectionMatrix * mv;
}`;

const FINE_FRAG = /* glsl */ `
uniform float uLight, uAmbient;
varying vec3 vTone;
varying vec3 vSun;
varying float vPx, vCover, vLit, vFall, vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float relief(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float shown = smoothstep(1.5, 4.0, vPx);
  float lit = vLit;
  float edge = 1.0;
  if (shown > 0.0) {
    // (the point is drawn a pixel bigger than the body, for its edge)
    vec2 q = (gl_PointCoord * 2.0 - 1.0) * vec2(1.0, -1.0) * (vPx + 1.0) / vPx;
    float s = vSeed * 6.2831853;
    float ang = atan(q.y, q.x) + s;
    // an uneven outline: three seeded waves round it, never under half its size
    float rim = 0.76 + 0.12 * sin(ang * 2.0 + s * 3.0) + 0.07 * sin(ang * 3.0 + s * 7.0) + 0.05 * sin(ang * 5.0 + s * 11.0);
    float d = length(q) / rim;
    edge = 1.0 - smoothstep(1.0 - 2.0 / vPx, 1.0, d);
    if (edge <= 0.0) discard;
    // its faces: a ball's, turned by a relief finer the bigger it is drawn
    vec2 at = q * (1.6 + 2.4 * smoothstep(6.0, 30.0, vPx)) + vSeed * 37.0;
    float e = 0.35;
    vec2 slope = vec2(relief(at + vec2(e, 0.0)) - relief(at - vec2(e, 0.0)), relief(at + vec2(0.0, e)) - relief(at - vec2(0.0, e)));
    vec3 n = normalize(vec3(q / rim - slope * 0.9, sqrt(max(0.0, 1.0 - d * d)) + 0.05));
    lit = mix(lit, max(0.0, dot(n, vSun)), shown);
  }
  vec3 col = vTone * (lit * uLight * vFall + uAmbient);
  float alpha = vCover * edge;
  gl_FragColor = vec4(col * alpha, alpha);
  #include <colorspace_fragment>
}`;

export function createFines({ band, seed = 1977, scale = 1, tones, tier = 'high', small = false, light = FINES.light } = {}) {
  const bodies = fineBodies({ band, seed, count: finesFor({ tier, small }), scale, tones });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(bodies.position, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(bodies.size, 1));
  geometry.setAttribute('aTone', new THREE.BufferAttribute(bodies.tone, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(bodies.seed, 1));
  const mid = (band.inner + band.outer) / 2;
  const material = new THREE.ShaderMaterial({
    vertexShader: FINE_VERT,
    fragmentShader: FINE_FRAG,
    uniforms: {
      uEye: { value: new THREE.Vector3() }, uFocal: { value: 800 }, uFloor: { value: FINES.floor }, uBig: { value: FINES.most * scale },
      uRef: { value: FINES.ref * mid }, uMax: { value: FINES.max }, uMid: { value: mid }, uPow: { value: FINES.pow }, uLight: { value: light }, uAmbient: { value: FINES.ambient },
    },
    transparent: true,
    depthWrite: false,
    // (its colour already times its cover)
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'belt fines';
  const viewport = new THREE.Vector2();
  points.onBeforeRender = (renderer, scene, camera) => {
    eyeIn(points, camera, material.uniforms.uEye.value);
    // (the picture's own height: the map is drawn into a target of its own size)
    const height = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(viewport).y;
    material.uniforms.uFocal.value = (height * camera.projectionMatrix.elements[5]) / 2;
    // (the floor is a share of the picture, FINES.floor of a pixel of one FINES.tall high: a sharper picture's
    // speck covers more of its smaller pixels and a softer one's fewer, the same light on the screen either way)
    material.uniforms.uFloor.value = (FINES.floor * height) / FINES.tall;
  };
  return points;
}

export const BELT_DUST = Object.freeze({ strength: 0.0012, tint: '#d8c4a6', slab: 0.14 });

const DUST_VERT = /* glsl */ `
varying vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DUST_FRAG = /* glsl */ `
uniform vec3 uEye, uTint;
uniform float uMid, uWidth, uHeight, uStrength;
varying vec3 vAt;
${PHASE_GLSL}
void main() {
  float r = length(vAt.xz);
  float across = (r - uMid) / uWidth;
  float thick = pow(max(0.0, 1.0 - 2.6 * across * across), 2.0);
  // lanes round it and thin places along it, slight: a belt is not a turned ring
  float ang = atan(vAt.z, vAt.x);
  thick *= 0.82 + 0.18 * sin(across * 23.0 + 1.7 * sin(ang * 3.0 + 0.6)) * sin(ang * 5.0 + across * 4.0);
  vec3 toEye = uEye - vAt;
  vec3 v = toEye / max(length(toEye), 1e-3);
  // a slab seen aslant is looked through for longer, to a bound
  float through = 1.0 / max(abs(v.y), ${BELT_DUST.slab.toFixed(2)});
  float c = dot(normalize(vAt), v);
  float glow = thick * through * phaseLift(c, ${PHASE.ring.g.toFixed(2)}, 0.85) * pow(uMid / max(r, 1.0), ${FINES.decay.toFixed(1)});
  // down in the belt the sheet has no depth to show: the specks round the ship are its dust there
  glow *= smoothstep(0.5 * uHeight, 2.5 * uHeight, abs(uEye.y));
  gl_FragColor = vec4(uTint * uStrength * glow, 1.0);
  #include <colorspace_fragment>
}`;

export function createBeltDust({ band, tint = BELT_DUST.tint, strength = BELT_DUST.strength } = {}) {
  const width = band.outer - band.inner;
  const geometry = new THREE.RingGeometry(band.inner - width * 0.15, band.outer + width * 0.15, 192, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    uniforms: {
      uEye: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(tint) }, uMid: { value: (band.inner + band.outer) / 2 },
      uWidth: { value: width }, uHeight: { value: band.height }, uStrength: { value: strength },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'belt dust';
  mesh.onBeforeRender = (renderer, scene, camera) => eyeIn(mesh, camera, material.uniforms.uEye.value);
  return mesh;
}

// The rocks are sized against the ship that meets them, the biggest a seventh of the sun's radius, and seen whole
// from across the system that is a ring of pebbles. A rock is drawn its own size as far as FAR.near, where the ship
// is among them, and from there down to FAR.least of it at FAR.far, about its own middle: what is met is never
// smaller than what is hit (rockHits.js reads `rocks`, not the picture), and the belt far off is fine-grained.
export const FAR = Object.freeze({ near: 0.5, far: 2.6, least: 0.3 }); // (near and far: of the band's mean radius)

export function farSmaller(mat, band) {
  const mid = (band.inner + band.outer) / 2;
  const prev = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const prevKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#ifdef USE_INSTANCING
      {
        float beltAway = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
        transformed *= mix(1.0, ${FAR.least.toFixed(2)}, smoothstep(${(FAR.near * mid).toFixed(1)}, ${(FAR.far * mid).toFixed(1)}, beltAway));
      }
      #endif
      #include <project_vertex>`,
    );
  };
  mat.customProgramCacheKey = () => `${prevKey?.call(mat) ?? ''}|far-smaller`;
}
