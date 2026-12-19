// A generated planet's ring, lit: the flat disc near.js lays in its orbit's
// plane, one draw as it was. It was bands cut by `floor`, the same brightness
// from every side, with the planet casting nothing on it: stairs along every
// band's edge, and a ring that read as a decal. Now its bands are smooth
// noise along the radius, each as fine as it can be before it would alias
// (the finest fade as a pixel covers more of the ring), the planet's shadow
// falls across it on the side away from its star, and it brightens towards
// the star as dust does and dims with it behind you (lib/three/phase.js's
// lobe; a belt's dust too, its star at its middle). (Its star is edge-on to
// it, so neither face is the lit one.) Its grain is along its circles only: how far out a pixel is, is
// worked out at the pixel. Every ring's text is the same, so they share a program. Each ring
// is its own from its seed (uSeed): where in its band it starts and ends, its gaps, its density
// and its tint, ice or dust; all of it times uBand, so a belt's dust (0) is as it was.
//
// RING: its numbers (the bands' counts across it, how dark the planet's shadow is, how much of the phase's lobe it takes)
// RING_VERT, RING_FRAG: the two stages
// createRingMaterial({ colours: [bright, dark], inner, outer, radius, seed }) → THREE.ShaderMaterial; its
//   uniforms: uColor, uColor2, uInner, uOuter, uRadius (the planet's), uSeed (0 … 1), uDim (how much of
//   it is there, 1 a ring's) and uBand (how banded, 1 a ring's: at 0 its bands are even, its gaps gone, its
//   edges soft and it clumps along the way round, which is a belt's dust, belt.js), uSun (the way to
//   its star from the planet, a unit vector the caller turns each frame)

import * as THREE from 'three';
import { loadTexture } from '../../../lib/three/textures';
import { PHASE, PHASE_GLSL } from '../../../lib/three/phase';

const RING_ATLAS = '/astra/planets/cassini_ring_albedo_alpha_2048x4.png';

export const RING = Object.freeze({ broad: 7, mid: 31, fine: 113, gaps: 19, clumps: 9, shadow: 0.02, scatter: 0.9 });

export const RING_VERT = /* glsl */ `
  varying vec2 vAt;
  varying vec3 vW;
  varying vec3 vMid;
  void main() {
    // (where on the ring's own plane, not how far out: a distance worked out at the corners and
    // drawn across a flat face is short in the face's middle and kinks at each edge, which showed as
    // a block a segment, each with its own grain)
    vAt = position.xy;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vMid = modelMatrix[3].xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
export const RING_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform vec3 uSun;
  uniform float uInner;
  uniform float uOuter;
  uniform float uRadius;
  uniform float uSeed;
  uniform float uDim;
  uniform float uBand;
  uniform sampler2D uRingAtlas;
  uniform float uRingSurvey;
  varying vec2 vAt;
  varying vec3 vW;
  varying vec3 vMid;
  ${PHASE_GLSL}
  float h(float x) { return fract(sin(x * 127.1 + uSeed * 311.7) * 43758.5453); }
  // noise along the radius: smooth between whole numbers, so a band has no stair
  float vn(float x) {
    float i = floor(x);
    float k = fract(x);
    k = k * k * (3.0 - 2.0 * k);
    return mix(h(i), h(i + 1.0), k);
  }
  // the same round a circle: whole numbers of it meet themselves, so a belt's clumps have no seam
  float vw(float x, float n) {
    float i = floor(x);
    float k = fract(x);
    k = k * k * (3.0 - 2.0 * k);
    return mix(h(mod(i, n)), h(mod(i + 1.0, n)), k);
  }
  void main() {
    float u = (length(vAt) - uInner) / (uOuter - uInner);
    // a ring's own (uBand 1): where within its band it starts and ends, so one is a thin bright
    // band and the next a broad veil; a belt's dust (uBand 0) exactly as it was
    float t0 = h(17.0) * 0.3 * uBand;
    float t1 = h(23.0) * 0.25 * uBand;
    u = (u - t0) / (1.0 - t0 - t1);
    float px = length(vec2(dFdx(u), dFdy(u))); // (how much of the ring's width a pixel covers)
    // broad zones, ringlets over them, and a grain of the finest: each gone before a pixel holds a whole one
    float broad = smoothstep(0.25, 0.75, vn(u * ${f(RING.broad)}));
    float mid = vn(u * ${f(RING.mid)} + 50.0) * (1.0 - smoothstep(0.04, 0.2, px * ${f(RING.mid)}));
    float fine = vn(u * ${f(RING.fine)} + 90.0) * (1.0 - smoothstep(0.04, 0.2, px * ${f(RING.fine)}));
    float b = clamp(0.5 * broad + 0.38 * mid + 0.2 * fine, 0.0, 1.0);
    // (a belt is rubble, not a ring: its bands all but even, no swept gaps, and clumps along the way round)
    b = mix(0.5, b, uBand);
    // gaps swept clear, their edges a pixel soft
    // (its gaps its own: fewer and broader, or many and fine)
    float gf = ${f(RING.gaps)} * (1.0 + uBand * (h(29.0) * 1.4 - 0.5));
    float g = vn(u * gf + 9.0);
    float gap = smoothstep(0.16 - px * gf, 0.24 + px * gf, g);
    float edge = smoothstep(0.0, 0.05 + px, u) * (1.0 - smoothstep(0.93 - px, 1.0, u));
    gap = mix(1.0, gap, uBand);
    float way = atan(vAt.y, vAt.x) / 6.2831853 + 0.5;
    float clump = mix(0.45 + 0.8 * (0.6 * vw(way * ${f(RING.clumps)}, ${f(RING.clumps)}) + 0.4 * vw(way * ${f(RING.clumps * 5)} + 3.0, ${f(RING.clumps * 5)})), 1.0, uBand);
    float soft = mix(smoothstep(0.0, 0.35, u) * (1.0 - smoothstep(0.65, 1.0, u)), 1.0, uBand);
    float a = (0.3 + 0.68 * b) * mix(0.1, 1.0, gap) * edge * clump * soft;
    vec3 ringPigment = vec3(1.0);
    if(uRingSurvey > 0.0) {
      // Retain the atlas's narrow resolved gaps, with seed-specific
      // changes to their spacing and a fade to the analytic belt.
      float lane = clamp(u + (h(46.0)-0.5)*0.13*sin(3.14159265*u),0.0,1.0);
      // (the mip for the pixel's footprint across the 2048-wide strip: a far ring's fine gaps filtered, not shimmering)
      float lod = max(0.0, log2(max(1.0, px * 2048.0)));
      vec4 atlas = textureLod(uRingAtlas,vec2(lane,0.5),lod);
      float dust = atlas.a;
      ringPigment = mix(vec3(1.0), 0.6 + min(vec3(1.2),2.4*atlas.rgb), uRingSurvey);
      a = mix(a, edge*dust*(0.75+0.35*b), uRingSurvey*0.91);
      b = mix(b,smoothstep(0.02,0.81,dust),0.62*uRingSurvey);
    }
    // the planet's shadow: behind it from its star, inside its outline
    vec3 rel = vW - vMid;
    float along = dot(rel, uSun);
    float off = length(rel - along * uSun);
    float lit = along > 0.0 ? 1.0 : smoothstep(uRadius * 0.96, uRadius * 1.05, off);
    // (no lit face and dark face: a ring lies in its planet's orbit, so its star is edge-on to it,
    // and which side the star is on is a sign taken of nothing: it flickered pixel to pixel as
    // dashes across the ring. Both faces are lit alike; dust brightens towards the star and dims
    // with it behind you, the thin more than the thick: lib/three/phase.js, its mean over every
    // way it is seen from what it was. A belt's dust (uSun nothing) has its star at its middle)
    vec3 v = normalize(cameraPosition - vW);
    vec3 toSun = dot(uSun, uSun) > 0.0 ? uSun : normalize(vMid - vW + vec3(0.0, 1e-4, 0.0));
    float toward = phaseLift(dot(-v, toSun), ${f(PHASE.ring.g)}, ${f(PHASE.ring.weight)} * ${f(RING.scatter)} * (1.0 - 0.6 * b));
    vec3 col = mix(uColor2, uColor, b) * (0.7 + 0.6 * b) * toward;
    // (and its density and its tint: ice bright and a little blue, or dust thin and a little red)
    float ice = h(41.0) - 0.5;
    col *= 1.0 + uBand * ice * vec3(-0.16, 0.0, 0.18);
    a *= 1.0 - uBand * 0.45 * h(37.0) * (0.5 - ice);
    gl_FragColor = vec4(ringPigment * col * mix(${f(RING.shadow)}, 1.0, lit), a * uDim);
    #include <colorspace_fragment>
  }
`;

export function createRingMaterial({ colours, inner, outer, radius, seed = 0, dim = 1, band = 1, survey = false }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(colours[0]) },
      uColor2: { value: new THREE.Color(colours[1]) },
      uInner: { value: inner },
      uOuter: { value: outer },
      uRadius: { value: radius },
      uSeed: { value: seed },
      uDim: { value: dim },
      uBand: { value: band },
      uRingSurvey: { value: 0 },
      uRingAtlas: { value: null },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  if (survey && band > 0 && typeof document !== 'undefined') {
    let gone = false;
    mat.addEventListener('dispose', () => { gone = true; });
    let asked = false;
    mat.onBeforeRender = (renderer) => {
      if (asked || gone) return;
      asked = true;
      if (renderer.capabilities.maxTextureSize < 2048) return;
      loadTexture(RING_ATLAS, { color: true, wrap: false, aniso: 4 }).then((tex) => {
        if (!tex || gone) return;
        mat.uniforms.uRingAtlas.value = tex;
        mat.uniforms.uRingSurvey.value = 1;
      }).catch(() => {});
    };
  }
  return mat;
}
