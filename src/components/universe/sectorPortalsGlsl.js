// Extra layers behind the map’s Rick portals: haze and falling drops.
// The face itself is shared with the ship, the Curve and the crossings.
import { RICK_PORTAL_GLSL, RICK_PORTAL_NOISE, RICK_PORTAL_OUTPUT } from '../../lib/three/rickPortal';

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The face. o: the point in portal space, the lip near length 1; the quad
// reaches uReach of those, room for what the lip flings off. Premultiplied.
export const FACE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uReach;
uniform float uBurp;
uniform float uSpin;
uniform float uSurge;
uniform float uArc;
uniform float uBolt;
varying vec2 vUv;
${RICK_PORTAL_GLSL}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uReach;
  gl_FragColor = rickPortalFace(p, uTime, uSeed, uReach, uBurp, uSpin, uSurge, uArc, uBolt);
  ${RICK_PORTAL_OUTPUT}
}`;

// The haze: wide and faint, so the portal is found from far off, with a
// slow turn of rays in it. Added light.
export const HAZE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uSurge;
varying vec2 vUv;
${RICK_PORTAL_NOISE}
void main() {
  vec2 o = vUv * 2.0 - 1.0;
  float r = length(o);
  float a = atan(o.y, o.x) + uTime * 0.02;
  float rays = rf_fbm(vec2(cos(a), sin(a)) * 3.0 + uSeed);
  float k = (exp(-r * r * 8.0) * 0.22 + exp(-r * r * 2.8) * 0.07 * (0.5 + rays)) * (0.9 + 0.1 * sin(uTime * 1.3)) * smoothstep(1.0, 0.7, r) * (1.0 + uSurge * 0.8);
  gl_FragColor = vec4(rf_paint(vec3(0.3, 0.9, 0.34)) * k, 1.0);
  #include <colorspace_fragment>
}`;

// The goo falling into it: gobs that come in on a tightening spiral, each a
// drop with its tail behind it, drawn out as it speeds up, and gone at the lip. Each is one instance of a
// ball; where it is comes from its seed and the clock, so nothing is moved
// from the script. aSeed: [its start in the cycle, its angle, how far it
// stands off the portal's plane, its size]. uGoo: its clock, quicker in a surge.
export const GOB_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uGoo;
varying vec3 vNormal;
void main() {
  float k = fract(aSeed.x + uGoo * (0.016 + 0.02 * fract(aSeed.y * 7.3)));
  float fall = pow(k, 1.6);
  float rad = mix(1.9, 0.88, fall);
  float ang = aSeed.y * 6.2832 + fall * 6.5 + uGoo * 0.03;
  float size = aSeed.w * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.9, 1.0, k));
  // drawn out along the way it goes (round, and in), more the faster it
  // falls: a drop far out, a streak at the lip. Its back half is its tail:
  // longer, and brought to a point
  float pull = fall * fall;
  float tail = smoothstep(0.1, -1.0, position.x);
  vec3 p = position * size * vec3(1.0 + pull * 2.2 + tail * (1.1 + pull * 1.6), (1.0 - pull * 0.35) * (1.0 - tail * 0.72), (1.0 - pull * 0.35) * (1.0 - tail * 0.72));
  float lean = ang + 1.5708 + 0.5 * fall;
  float c = cos(lean), s = sin(lean);
  vec3 at = vec3(cos(ang) * rad, sin(ang) * rad, (aSeed.z - 0.5) * 1.4 * (1.0 - fall));
  vec3 local = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) + at;
  vNormal = normalize(normalMatrix * vec3(c * normal.x - s * normal.y, s * normal.x + c * normal.y, normal.z));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
}`;
export const GOB_FRAG = /* glsl */ `
varying vec3 vNormal;
${RICK_PORTAL_NOISE}
void main() {
  // three flat tones by how it faces a light up and to the left, and a hot spot
  float l = dot(normalize(vNormal), normalize(vec3(-0.45, 0.6, 0.66)));
  vec3 c = mix(rf_paint(RF_ARM), rf_paint(RF_BODY), smoothstep(-0.12, -0.06, l));
  c = mix(c, rf_paint(RF_LIME), smoothstep(0.34, 0.4, l));
  c = mix(c, rf_paint(RF_CORE) * 1.3, smoothstep(0.86, 0.9, l));
  // (and its outline, where it turns away from the eye)
  c = mix(rf_paint(RF_PIT), c, smoothstep(0.2, 0.3, normalize(vNormal).z));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
