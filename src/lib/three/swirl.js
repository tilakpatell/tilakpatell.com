// Shared noise for the illustrated tunnels and Citadel's fluid. Display-space
// portal canvases use portal() below, a scaled opening onto the map's own face.
import { RICK_PORTAL_GLSL } from './rickPortal';

export const SWIRL_NOISE_GLSL = /* glsl */ `
float sw_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sw_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sw_hash(i), sw_hash(i + vec2(1.0, 0.0)), f.x), mix(sw_hash(i + vec2(0.0, 1.0)), sw_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float sw_fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * sw_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
vec2 sw_rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
`;

export const SWIRL_GLSL = /* glsl */ `
${RICK_PORTAL_GLSL}
vec4 portal(vec2 o, float t, float open, float seed) {
  return rickPortalDisplay(portalLinear(o, t, open, seed));
}
`;
