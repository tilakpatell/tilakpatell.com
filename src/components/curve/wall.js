// The Central Finite Curve itself: the wall round every reality where Rick is
// the smartest being in it, seen from inside, always. A pale green film,
// faint where you look straight at it and brighter where you see it edge on,
// so it reads as a bubble you're inside; strung over it the walled-off
// realities (bubbles.js), each a disc with a rim of light round a slow
// two-tone swirl in its palette; as the ship nears it, rings of light ripple
// out from the point nearest the ship (rules.js's nearness), and where the
// ship meets it, a flare (rules.js's flare). Space scenery: shaders only.
//
// createWall(parent, list) → { update(t, ship, near, flareAt, flareK), dispose() }

import * as THREE from 'three';
import { BUBBLE_PALETTES } from './bubbles';
import { CURVE_EDGE } from './places';

const N = 42; // (bubbles.js's count: the shader's arrays are this long)

const VERT = `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = `
uniform float uTime;
uniform vec3 uNearAt;
uniform float uNear;
uniform vec3 uFlareAt;
uniform float uFlare;
uniform vec4 uBub[${N}];
uniform float uBubSeed[${N}];
uniform int uBubPal[${N}];
uniform vec3 uPalA[5];
uniform vec3 uPalB[5];
uniform vec3 uPalRim[5];
uniform vec3 uFilm;
uniform vec3 uFilmHi;
varying vec3 vW;

void main() {
  vec3 n = normalize(vW);
  vec3 v = normalize(vW - cameraPosition);
  float edgeOn = 1.0 - abs(dot(n, v));
  // the film: faint face on, brighter edge on
  float film = 0.05 + pow(edgeOn, 4.0) * 0.4;
  vec3 col = mix(uFilm, uFilmHi, pow(edgeOn, 4.0));
  float a = film;

  // the walled-off realities
  for (int i = 0; i < ${N}; i++) {
    vec3 at = uBub[i].xyz;
    float size = uBub[i].w;
    float ang = acos(clamp(dot(n, at), -1.0, 1.0));
    if (ang > size * 1.08) continue;
    vec3 t1 = normalize(cross(at, vec3(0.0, 1.0, 0.0) + vec3(0.0001)));
    vec3 t2 = cross(at, t1);
    vec2 q = vec2(dot(n, t1), dot(n, t2)) / size;
    float r = length(q);
    float th = atan(q.y, q.x);
    int p = uBubPal[i];
    float swirl = sin(th * 3.0 + r * 9.0 - uTime * (0.25 + uBubSeed[i] * 0.4) + uBubSeed[i] * 40.0);
    float w = fwidth(swirl);
    vec3 inside = mix(uPalB[p], uPalA[p], smoothstep(-w, w, swirl));
    float wr = fwidth(r);
    float disc = 1.0 - smoothstep(1.0 - wr, 1.0 + wr, r);
    float rim = smoothstep(0.86 - wr, 0.86 + wr, r) * disc;
    vec3 c = mix(inside, uPalRim[p], rim);
    // (a glint across its top, as a bubble has)
    float glint = (1.0 - smoothstep(0.08 - wr, 0.08 + wr, length(q - vec2(-0.38, 0.42)))) * disc;
    c = mix(c, vec3(1.0), glint * 0.85);
    col = mix(col, c, disc);
    a = max(a, disc * 0.92);
  }

  // ripples out from where the ship is nearest, and the flare where it met it
  float dn = distance(vW, uNearAt);
  float ring = sin(dn * 0.018 - uTime * 3.0);
  float wd = fwidth(ring);
  float ripple = smoothstep(0.7 - wd, 0.7 + wd, ring) * (1.0 - smoothstep(0.0, 2600.0, dn)) * uNear;
  col = mix(col, uFilmHi, ripple * 0.8);
  a = max(a, ripple * 0.7 + uNear * 0.12 * (1.0 - smoothstep(0.0, 3000.0, dn)));
  float df = distance(vW, uFlareAt);
  float fl = exp(-df * df / (700.0 * 700.0)) * uFlare;
  col = mix(col, vec3(1.0), fl);
  a = max(a, fl);

  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

export function createWall(parent, list) {
  const geo = new THREE.SphereGeometry(CURVE_EDGE, 96, 64);
  const at = (i) => list[i] ?? list[0];
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uNearAt: { value: new THREE.Vector3() },
      uNear: { value: 0 },
      uFlareAt: { value: new THREE.Vector3() },
      uFlare: { value: 0 },
      // (a bubble's size on the wall as an angle: its radius over the wall's)
      uBub: { value: Array.from({ length: N }, (_, i) => new THREE.Vector4(...at(i).dir, i < list.length ? at(i).size / CURVE_EDGE : 0)) },
      uBubSeed: { value: Array.from({ length: N }, (_, i) => at(i).seed) },
      uBubPal: { value: Array.from({ length: N }, (_, i) => at(i).palette) },
      uPalA: { value: BUBBLE_PALETTES.map((p) => new THREE.Color(p.a)) },
      uPalB: { value: BUBBLE_PALETTES.map((p) => new THREE.Color(p.b)) },
      uPalRim: { value: BUBBLE_PALETTES.map((p) => new THREE.Color(p.rim)) },
      uFilm: { value: new THREE.Color('#7dff9a') },
      uFilmHi: { value: new THREE.Color('#d8ffe4') },
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const wall = new THREE.Mesh(geo, mat);
  wall.name = 'central-finite-curve';
  wall.renderOrder = -5;
  wall.frustumCulled = false;
  parent.add(wall);
  const u = mat.uniforms;
  return {
    update(t, ship, near, flareAt, flareK) {
      u.uTime.value = t;
      const d = Math.hypot(ship.x, ship.y, ship.z) || 1;
      u.uNearAt.value.set((ship.x / d) * CURVE_EDGE, (ship.y / d) * CURVE_EDGE, (ship.z / d) * CURVE_EDGE);
      u.uNear.value = near;
      if (flareAt) u.uFlareAt.value.set(...flareAt);
      u.uFlare.value = flareK;
    },
    dispose() {
      parent.remove(wall);
      geo.dispose();
      mat.dispose();
    },
  };
}
