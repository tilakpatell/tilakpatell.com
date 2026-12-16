// Heat shimmer: the hot layer over the sand bends the light, so the far
// ground and anything on it ripples. A full-screen pass, in the shape three's
// ShaderPass takes ({ uniforms, vertexShader, fragmentShader }); the scene's
// composer adds it with a depth texture. Strength comes from heat.js.
//
// The bend grows with the path through the hot layer: none on things near the
// camera, most on ground a few hundred metres to a few kilometres off, seen at
// a graze. Its pattern rises with the heat and drifts with the wind.

export const HeatShimmerShader = {
  name: 'TatooineHeatShimmer',
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 60000 },
    uStrength: { value: 0 }, // heat.js's shimmer, 0..1
    uTime: { value: 0 },
    uWind: { value: [1, 0] }, // the wind's direction on the screen, roughly
    uResolution: { value: [1920, 1080] },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,
  fragmentShader: /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform float cameraNear;
uniform float cameraFar;
uniform float uStrength;
uniform float uTime;
uniform vec2 uWind;
uniform vec2 uResolution;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float viewDistance(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  return -perspectiveDepthToViewZ(z, cameraNear, cameraFar);
}
void main() {
  float d = viewDistance(vUv);
  // the path through the hot layer: from about 40 m out, fading past 6 km and off the sky
  float w = smoothstep(40.0, 400.0, d) * (1.0 - smoothstep(3000.0, 6000.0, d));
  vec2 px = vUv * uResolution;
  vec2 p = px / vec2(9.0, 3.0) + vec2(uWind.x * uTime * 1.5, -uTime * 4.0);
  vec2 bend = vec2(noise(p) - 0.5, noise(p + 17.3) - 0.5);
  vec2 offset = bend * uStrength * w * vec2(2.5, 1.2) / uResolution;
  // never pull the sky down onto the ground: sample only where the bend lands on far ground too
  vec2 uv2 = vUv + offset;
  if (viewDistance(uv2) < 40.0) uv2 = vUv;
  gl_FragColor = texture2D(tDiffuse, uv2);
}
`,
}
