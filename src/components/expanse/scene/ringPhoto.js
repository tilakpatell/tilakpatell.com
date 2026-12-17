// A generated planet's ring, photoreal (behind `?rings=photo`; off, near.js
// draws ringLook.js's as before). Its structure is its own from its seed
// (lib/space/ringProfile.js: optical depth, albedo, dust and tint across it,
// a strip as wide as its finest feature, mipmapped as what blocks light
// averages); its light is the radiative transfer of a sheet of particles
// (lib/space/ringLight.js): the lit face bright where it is thick, the unlit
// face lit only by what comes through, dust blazing with the sun behind, the
// planet's shadow across it (its penumbra the star's disc), the planet's day
// side lighting it, and its own shadow on the planet (a sphere over the
// planet that multiplies what is drawn there by what the ring lets through).
// Near its plane the strip's mean breaks into self-gravity wakes, clumps
// canted to the way round, finer than a pixel faded out; nearer again the
// particles themselves (ringGrains.js) take the coverage the sheet gives up,
// by the same distance, so neither pops.
//
// ringMode(search, hash) → 'photo' | 'current' (`?rings=photo`)
// ringTilt(seed) → radians: a ringed world's lean from its orbit's axis (its
//   ring round its equator), so the sun lights one face and the seasons turn
// RING_PHOTO: { segments, wake (the wakes' wavelength, map units), near (map units
//   from the eye: the ridges whole inside the first, gone past the second), cant (their
//   angle to the way round, radians), clumps (how much they gather what is
//   there), shadowLift (the overlay sphere's radius over the planet's) }
// profileTexture(profile, most) → THREE.DataTexture, half floats, its mips made
//   here as box means of α; narrower than `most` texels (the card's limit)
// ringColours(profile, swatch) → { ice, grey } (linear THREE.Color): tint 1 and 0
// hueTexture(profile, most) → a measured ring's hue (profile.hue), mipped as what scatters weighs it
// createRingPhoto({ inner, outer, radius, seed, swatch, grains, profile, shadow }) →
//   { mesh, material, geometry, profile, shadow, grains, update({ sun, colour, disc }), dispose() }
//   profile: a measured one (lib/space/ringSaturn.js) in place of the seed's, its hue drawn if it has one;
//   shadow: false for a planet that lays the ring's shadow on itself
//   mesh: the ring (its plane its own xy), its children the shadow and the grains;
//   update each frame with the way to its star (world, unit), the star's light on it
//   (the planet's own: near.js's sunColour) and its disc's angular radius

import * as THREE from 'three';
import { ringProfile } from '../../../lib/space/ringProfile';
import { RING_LIGHT_GLSL } from '../../../lib/space/ringLight';
import { createRingGrains, GRAIN_GLSL } from './ringGrains';

export const RING_PHOTO = Object.freeze({ segments: 1024, wake: 0.25, near: [1.5, 5], cant: 0.44, clumps: 0.8, shadowLift: 1.004 });

export function ringMode(search = typeof location === 'undefined' ? '' : location.search, hash = typeof location === 'undefined' ? '' : location.hash) {
  const q = new URLSearchParams(search).get('rings') ?? new URLSearchParams(String(hash).split('?')[1] ?? '').get('rings');
  return q === 'photo' ? 'photo' : 'current';
}

export function ringTilt(seed) {
  // (Saturn 27°, Uranus 98°, Neptune 28°: most lean a little, a few a lot, none over 40° here)
  let h = (seed >>> 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  const u = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  return 0.08 + 0.62 * u * u;
}

export function profileTexture(profile, most = 16384) {
  const w = profile.width;
  const data = new Float32Array(w * 4);
  for (let i = 0; i < w; i++) {
    data[i * 4] = profile.alpha[i];
    data[i * 4 + 1] = profile.bright[i];
    data[i * 4 + 2] = profile.dust[i];
    data[i * 4 + 3] = profile.tint[i];
  }
  return stripTexture(data, w, most);
}

// a measured ring's hue (ringSaturn.js's), weighted by what scatters so a gap's mean is the ring's hue beside it
export function hueTexture(profile, most = 16384) {
  const w = profile.width;
  const data = new Float32Array(w * 4);
  for (let i = 0; i < w; i++) {
    const a = Math.max(1e-3, profile.alpha[i]);
    for (let c = 0; c < 3; c++) data[i * 4 + c] = profile.hue[i * 3 + c] * a;
    data[i * 4 + 3] = a;
  }
  return stripTexture(data, w, most);
}

function stripTexture(src, width, most) {
  let w = width;
  let data = src;
  const halve = (src, n) => {
    const out = new Float32Array((n / 2) * 4);
    for (let i = 0; i < n / 2; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = 0.5 * (src[i * 8 + c] + src[i * 8 + 4 + c]);
    return out;
  };
  // (a card that holds fewer texels gets the same ring box-filtered, never a smaller one stretched)
  while (w > most) {
    data = halve(data, w);
    w /= 2;
  }
  const half = (src) => {
    const out = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = THREE.DataUtils.toHalfFloat(src[i]);
    return out;
  };
  const mipmaps = [];
  for (let n = w, d = data; n >= 1; d = n > 1 ? halve(d, n) : d, n = n > 1 ? n / 2 : 0) mipmaps.push({ data: half(d), width: n, height: 1 });
  const tex = new THREE.DataTexture(mipmaps[0].data, w, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mipmaps = mipmaps;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Saturn's rings in Cassini's natural colour: the dense rings a pale salmon tan, the thin ones grey.
// A ring of another seed leans whiter (clean ice) or redder (dirtier), and a little to its planet's swatch.
const TAN = [1.0, 0.84, 0.66];
const GREY = [0.86, 0.86, 0.88];
export function ringColours(profile, swatch = null) {
  const lean = ((profile.seed * 2654435761) >>> 0) / 4294967296 - 0.5;
  const ice = new THREE.Color().setRGB(TAN[0], TAN[1] + 0.25 * lean * 0.6, TAN[2] + 0.5 * lean * 0.6);
  const grey = new THREE.Color().setRGB(...GREY);
  if (profile.family === 'ringlets') ice.setRGB(0.8, 0.8, 0.82);
  if (swatch) {
    const s = new THREE.Color(swatch);
    const m = Math.max(s.r, s.g, s.b, 1e-3);
    ice.lerp(new THREE.Color(s.r / m, s.g / m, s.b / m), 0.1);
  }
  return { ice, grey };
}

export const RING_PHOTO_VERT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vMid;
  void main() {
    vAt = position.xy;
    vMid = modelMatrix[3].xyz;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

// the planet's shadow at a point, its penumbra the star's disc at that distance
const PLANET_SHADOW = /* glsl */ `
  float planetLit(vec3 p, vec3 centre, float radius, vec3 sun, float disc) {
    vec3 rel = p - centre;
    float along = dot(rel, sun);
    if (along >= 0.0) return 1.0;
    float off = length(rel - along * sun);
    float pen = max(radius * 0.006, disc * -along);
    return smoothstep(radius - pen, radius + pen, off);
  }
`;

export const RING_PHOTO_FRAG = /* glsl */ `
  uniform sampler2D uProfile;
  uniform float uWidth;
  uniform float uInner;
  uniform float uOuter;
  uniform float uRadius;
  uniform float uScale;
  uniform vec3 uSun;
  uniform vec3 uSunColour;
  uniform float uSunDisc;
  uniform vec3 uIce;
  uniform vec3 uGrey;
  uniform float uDim;
  uniform float uWakeN;
  uniform float uWakeM;
  uniform vec3 uCamLocal;
  #ifdef RING_HUE
  uniform sampler2D uHue;
  #endif
  varying vec2 vAt;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vMid;
  ${RING_LIGHT_GLSL}
  ${PLANET_SHADOW}
  ${GRAIN_GLSL}
  float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // value noise on a lattice that meets itself round the ring (period: lattice cells round)
  float wn(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 k = fract(p);
    k = k * k * (3.0 - 2.0 * k);
    float x0 = mod(i.x, period);
    float x1 = mod(i.x + 1.0, period);
    return mix(mix(wh(vec2(x0, i.y)), wh(vec2(x1, i.y)), k.x), mix(wh(vec2(x0, i.y + 1.0)), wh(vec2(x1, i.y + 1.0)), k.x), k.y);
  }
  void main() {
    float rho = length(vAt);
    float u = (rho - uInner) / (uOuter - uInner);
    if (u < 0.0 || u > 1.0) discard;
    // (how much of the strip a pixel covers: its mip level, so a gap finer than a pixel is its mean)
    float lod = log2(max(1.0, fwidth(u) * uWidth));
    vec4 s = textureLod(uProfile, vec2(u, 0.5), lod);
    float a0 = clamp(s.r, 0.0, 0.99999);
    float tau = -log(1.0 - a0);
    float albedo = s.g;
    float dust = clamp(s.b, 0.0, 1.0);
    #ifdef RING_HUE
    // (a measured ring's own hue: Saturn's, Cassini's colour by radius)
    vec4 hh = textureLod(uHue, vec2(u, 0.5), lod);
    vec3 pigment = hh.rgb / max(hh.a, 1e-3);
    #else
    vec3 pigment = mix(uGrey, uIce, clamp(s.a, 0.0, 1.0));
    #endif
    vec3 V = normalize(cameraPosition - vW);
    vec3 N = normalize(vN);
    float mu0 = dot(N, uSun);
    float mu = dot(N, V);
    // self-gravity wakes: in log-polar cells, square everywhere and whole round the ring (uWakeN
    // round, a multiple of six), ridges canted to the way round (uWakeM of them across the whole way
    // round, so they meet themselves), wavering and broken along their length; gone where a pixel
    // holds a wake, and only where the ring is thick enough to gather (not its dust)
    float phi = atan(vAt.y, vAt.x) / 6.2831853 + 0.5;
    vec2 q = vec2(phi * uWakeN, log(rho) * uWakeN / 6.2831853);
    float wob = wn(q / 6.0, uWakeN / 6.0);
    float ridge = q.y + phi * uWakeM + 0.6 * wob;
    float fp = fwidth(ridge);
    // (gone before a ridge is 5 pixels apart, and fading from 12: finer, they beat against the pixels
    // as a moiré, which the first frames from the game showed in the outer ring from afar. And seen
    // only near: Saturn's are some 100 m apart, which no camera in orbit has resolved, so from
    // afar they are only the brightness round the ring below (4K frames drew them as stripes))
    float eye = length(cameraPosition - vW) / uScale;
    float wakes = (1.0 - smoothstep(0.08, 0.2, fp)) * (1.0 - smoothstep(${f(RING_PHOTO.near[0])}, ${f(RING_PHOTO.near[1])}, eye))
      * smoothstep(0.15, 0.6, tau) * (1.0 - dust);
    float rw = 0.5 + 0.5 * cos(6.2831853 * ridge);
    float brk = wn(vec2(q.x / 3.0, q.y), uWakeN / 3.0);
    float clump = mix(1.0, rw * rw * (0.35 + 0.65 * brk) / 0.253125, ${f(RING_PHOTO.clumps)} * wakes);
    // and seen along them the gaps between show through: the ring thinner along its wakes' way
    vec2 look = normalize(uCamLocal.xy - vAt + 1e-6);
    vec2 way = normalize(vec2(-vAt.y, vAt.x)) * cos(${f(RING_PHOTO.cant)}) + normalize(vAt) * sin(${f(RING_PHOTO.cant)});
    float c2 = 2.0 * pow(dot(look, way), 2.0) - 1.0;
    float tauV = tau * clump * (1.0 - 0.3 * smoothstep(0.15, 0.6, tau) * (1.0 - dust) * (1.0 - abs(mu)) * c2);
    // (the particles near the eye take what they cover from the sheet: ringGrains.js)
    tauV *= grainSheet(length(cameraPosition - vW) / uScale);
    float lit = planetLit(vW, vMid, uRadius * uScale, uSun, uSunDisc);
    vec3 rel = vW - vMid;
    float IF = ringReflect(tauV, albedo, dust, mu0, mu, dot(uSun, V), mu * mu0 > 0.0) * lit;
    IF += ringShine(tauV, albedo, length(rel), uRadius * uScale, dot(normalize(rel), uSun));
    float alpha = 1.0 - ringThroughSlant(tauV, mu);
    gl_FragColor = vec4(uSunColour * pigment * IF, alpha) * uDim;
    #include <colorspace_fragment>
  }
`;

// (the ring's centre, normal and scale from its model matrix, which only the vertex stage is given)
const SHADOW_VERT = /* glsl */ `
  varying vec3 vW;
  varying vec3 vC;
  varying vec3 vRingN;
  varying float vScale;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vC = modelMatrix[3].xyz;
    vRingN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    vScale = length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

// the ring's shadow on its planet: one ray from the ground to the star against the ring's plane,
// what gets through there (e^−τ/μ0), multiplied into what was drawn on the day side
export const RING_SHADOW_FRAG = /* glsl */ `
  uniform sampler2D uProfile;
  uniform float uWidth;
  uniform float uInner;
  uniform float uOuter;
  uniform vec3 uSun;
  varying vec3 vW;
  varying vec3 vC;
  varying vec3 vRingN;
  varying float vScale;
  void main() {
    vec3 c = vC;
    vec3 N = normalize(vRingN);
    float scale = vScale;
    float day = smoothstep(-0.03, 0.08, dot(normalize(vW - c), uSun));
    float d = dot(uSun, N);
    float through = 1.0;
    if (abs(d) > 1e-4) {
      float t = dot(c - vW, N) / d;
      vec3 hit = vW + t * uSun;
      float u = (length(hit - c) / scale - uInner) / (uOuter - uInner);
      if (t > 0.0 && u >= 0.0 && u <= 1.0) {
        float lod = log2(max(1.0, fwidth(u) * uWidth));
        float a0 = clamp(textureLod(uProfile, vec2(u, 0.5), lod).r, 0.0, 0.99999);
        through = exp(log(1.0 - a0) / max(abs(d), 0.02));
      }
    }
    gl_FragColor = vec4(vec3(mix(1.0, through, day)), 1.0);
  }
`;

export function createRingPhoto({ inner, outer, radius, seed = 0, swatch = null, grains = true, most = 16384, profile: given = null, shadow: withShadow = true }) {
  const profile = given ?? ringProfile(seed >>> 0, { spread: outer / inner });
  const tex = profileTexture(profile, most);
  const hue = profile.hue ? hueTexture(profile, most) : null;
  const { ice, grey } = ringColours(profile, swatch);
  // (the wakes' cells round the ring, a multiple of six; their ridges' cant a whole number of cells round)
  const mid = 0.5 * (inner + outer);
  const wakeN = 6 * Math.max(1, Math.round((2 * Math.PI * mid) / (6 * RING_PHOTO.wake)));
  const wakeM = Math.round(wakeN * Math.tan(RING_PHOTO.cant));
  const grainSet = grains ? createRingGrains({ profile, inner, outer, radius }) : null;
  const shared = {
    uProfile: { value: tex },
    uWidth: { value: tex.image.width },
    uInner: { value: inner },
    uOuter: { value: outer },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: RING_PHOTO_VERT,
    fragmentShader: RING_PHOTO_FRAG,
    uniforms: {
      ...shared,
      uRadius: { value: radius },
      uScale: { value: 1 },
      uSunColour: { value: new THREE.Color(1, 1, 1) },
      uSunDisc: { value: 0.005 },
      uIce: { value: ice },
      uGrey: { value: grey },
      uDim: { value: 1 },
      uWakeN: { value: wakeN },
      uWakeM: { value: wakeM },
      uCamLocal: { value: new THREE.Vector3() },
      ...(hue ? { uHue: { value: hue } } : {}),
      ...(grainSet ? grainSet.sheetUniforms : { uGrainReach: { value: new THREE.Vector3(1, 1, 1) }, uGrainShare: { value: new THREE.Vector3() } }),
    },
    defines: hue ? { RING_HUE: 1 } : {},
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const geometry = new THREE.RingGeometry(inner, outer, RING_PHOTO.segments, 1);
  const mesh = new THREE.Mesh(geometry, material);
  const shadowGeo = new THREE.SphereGeometry(radius * RING_PHOTO.shadowLift, 128, 64);
  const shadowMat = new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT,
    fragmentShader: RING_SHADOW_FRAG,
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.name = 'ring-shadow';
  // (drawn before the ring: what it darkens is the planet behind, never the ring in front)
  shadow.renderOrder = -1;
  // (a planet that lays the ring's shadow itself, Saturn's lib/three/ringShadow.js, takes none)
  if (withShadow) mesh.add(shadow);
  if (grainSet) {
    mesh.add(grainSet.mesh);
    grainSet.light({ sun: shared.uSun.value, colour: material.uniforms.uSunColour.value, disc: 0.005, profileTex: tex, ice, grey });
  }
  const inv = new THREE.Matrix4();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    inv.copy(mesh.matrixWorld).invert();
    material.uniforms.uCamLocal.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv);
    material.uniforms.uScale.value = mesh.matrixWorld.getMaxScaleOnAxis();
    if (grainSet) {
      grainSet.follow(material.uniforms.uCamLocal.value);
      grainSet.light({ sun: shared.uSun.value, colour: material.uniforms.uSunColour.value, disc: material.uniforms.uSunDisc.value, scale: material.uniforms.uScale.value });
    }
  };
  let gone = false;
  const dispose = () => {
    if (gone) return;
    gone = true;
    tex.dispose();
    hue?.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    grainSet?.dispose();
  };
  material.addEventListener('dispose', dispose);
  return {
    mesh,
    material,
    geometry,
    profile,
    shadow: withShadow ? shadow : null,
    grains: grainSet,
    update({ sun, colour, disc = null }) {
      shared.uSun.value.copy(sun);
      if (colour) material.uniforms.uSunColour.value.copy(colour);
      if (disc != null) material.uniforms.uSunDisc.value = Math.max(1e-4, disc);
    },
    dispose() {
      material.dispose();
      geometry.dispose();
    },
  };
}
