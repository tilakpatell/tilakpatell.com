// A generated planet's ring, lit: the flat disc near.js lays in its orbit's
// plane, one draw as it was. It was bands cut by `floor`, the same brightness
// from every side, with the planet casting nothing on it: stairs along every
// band's edge, and a ring that read as a decal. Now its bands are smooth
// noise along the radius, each as fine as it can be before it would alias
// (the finest fade as a pixel covers more of the ring), the planet's shadow
// falls across it on the side away from its star, and it brightens towards
// the star as dust does. (Its star is edge-on to it, so neither face is the
// lit one.) Its grain is along its circles only: how far out a pixel is, is
// worked out at the pixel. Every ring's text is the same, so they share a program.
//
// RING: its numbers (the bands' counts across it, how dark the planet's shadow is, how much it brightens towards its star)
// RING_VERT, RING_FRAG: the two stages
// createRingMaterial({ colours: [bright, dark], inner, outer, radius, seed }) → THREE.ShaderMaterial; its
//   uniforms: uColor, uColor2, uInner, uOuter, uRadius (the planet's), uSeed (0 … 1), uDim (how much of
//   it is there, 1 a ring's: a belt's dust is the same bands, thinner, belt.js), uSun (the way to
//   its star from the planet, a unit vector the caller turns each frame)

import * as THREE from 'three';

export const RING = Object.freeze({ broad: 7, mid: 31, fine: 113, gaps: 19, shadow: 0.08, scatter: 0.9 });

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
  varying vec2 vAt;
  varying vec3 vW;
  varying vec3 vMid;
  float h(float x) { return fract(sin(x * 127.1 + uSeed * 311.7) * 43758.5453); }
  // noise along the radius: smooth between whole numbers, so a band has no stair
  float vn(float x) {
    float i = floor(x);
    float k = fract(x);
    k = k * k * (3.0 - 2.0 * k);
    return mix(h(i), h(i + 1.0), k);
  }
  void main() {
    float u = (length(vAt) - uInner) / (uOuter - uInner);
    float px = length(vec2(dFdx(u), dFdy(u))); // (how much of the ring's width a pixel covers)
    // broad zones, ringlets over them, and a grain of the finest: each gone before a pixel holds a whole one
    float broad = smoothstep(0.25, 0.75, vn(u * ${f(RING.broad)}));
    float mid = vn(u * ${f(RING.mid)} + 50.0) * (1.0 - smoothstep(0.04, 0.2, px * ${f(RING.mid)}));
    float fine = vn(u * ${f(RING.fine)} + 90.0) * (1.0 - smoothstep(0.04, 0.2, px * ${f(RING.fine)}));
    float b = clamp(0.5 * broad + 0.38 * mid + 0.2 * fine, 0.0, 1.0);
    // gaps swept clear, their edges a pixel soft
    float g = vn(u * ${f(RING.gaps)} + 9.0);
    float gap = smoothstep(0.16 - px * ${f(RING.gaps)}, 0.24 + px * ${f(RING.gaps)}, g);
    float edge = smoothstep(0.0, 0.05 + px, u) * (1.0 - smoothstep(0.93 - px, 1.0, u));
    float a = (0.3 + 0.68 * b) * mix(0.1, 1.0, gap) * edge;
    // the planet's shadow: behind it from its star, inside its outline
    vec3 rel = vW - vMid;
    float along = dot(rel, uSun);
    float off = length(rel - along * uSun);
    float lit = along > 0.0 ? 1.0 : smoothstep(uRadius * 0.96, uRadius * 1.05, off);
    // (no lit face and dark face: a ring lies in its planet's orbit, so its star is edge-on to it,
    // and which side the star is on is a sign taken of nothing: it flickered pixel to pixel as
    // dashes across the ring. Both faces are lit alike; dust brightens towards the star)
    vec3 v = normalize(cameraPosition - vW);
    float toward = pow(max(dot(-v, uSun), 0.0), 6.0) * ${f(RING.scatter)} * (1.0 - 0.6 * b);
    vec3 col = mix(uColor2, uColor, b) * (0.7 + 0.6 * b) * (1.0 + toward);
    gl_FragColor = vec4(col * mix(${f(RING.shadow)}, 1.0, lit), a * uDim);
    #include <colorspace_fragment>
  }
`;

export function createRingMaterial({ colours, inner, outer, radius, seed = 0, dim = 1 }) {
  return new THREE.ShaderMaterial({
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
      uSun: { value: new THREE.Vector3(1, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
