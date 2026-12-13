// The Central Finite Curve itself: the wall round every reality where Rick is
// the smartest being in it, seen from inside, always. A pale green film,
// faint where you look straight at it and brighter where you see it edge on,
// so it reads as a bubble you're inside; strung over it the walled-off
// realities (bubbles.js), painted by windows.js on small patches of the shell.
// As the ship nears it, rings of light ripple out from the point nearest the ship (rules.js's nearness), and where the
// ship meets it, a flare (rules.js's flare). Space scenery: shaders only.
//
// createWall(parent, list) → { update(t, ship, near, flareAt, flareK), dispose() }

import * as THREE from 'three';
import { createWindows } from './windows';
import { CURVE_EDGE } from './places';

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
uniform vec3 uFilm;
uniform vec3 uFilmHi;
varying vec3 vW;

void main() {
  vec3 n = normalize(vW);
  vec3 v = normalize(vW - cameraPosition);
  float edgeOn = 1.0 - abs(dot(n, v));
  // the film: faint face on, brighter edge on
  float film = 0.012 + pow(edgeOn, 3.0) * 0.32;
  vec3 col = mix(uFilm, uFilmHi, pow(edgeOn, 3.0));
  float a = film;

  // ripples out from where the ship is nearest, and the flare where it met it
  float dn = distance(vW, uNearAt);
  float ring = sin(dn * 0.006 - uTime * 3.0);
  float wd = fwidth(ring);
  float ripple = smoothstep(0.7 - wd, 0.7 + wd, ring) * (1.0 - smoothstep(0.0, 4200.0, dn)) * uNear;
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
  const windows = createWindows(parent, list);
  const geo = new THREE.SphereGeometry(CURVE_EDGE, 96, 48);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uNearAt: { value: new THREE.Vector3() },
      uNear: { value: 0 },
      uFlareAt: { value: new THREE.Vector3() },
      uFlare: { value: 0 },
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
      windows.update(t);
      u.uTime.value = t;
      const d = Math.hypot(ship.x, ship.y, ship.z) || 1;
      u.uNearAt.value.set((ship.x / d) * CURVE_EDGE, (ship.y / d) * CURVE_EDGE, (ship.z / d) * CURVE_EDGE);
      u.uNear.value = near;
      if (flareAt) u.uFlareAt.value.set(...flareAt);
      u.uFlare.value = flareK;
    },
    dispose() {
      windows.dispose();
      parent.remove(wall);
      geo.dispose();
      mat.dispose();
    },
  };
}
