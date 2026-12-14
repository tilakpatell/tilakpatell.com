// The Central Finite Curve itself: the wall round every reality where Rick is
// the smartest being in it, seen from inside, always. It is a film, as a
// soap bubble's is, and it is drawn as one: it gives no light of its own.
// What it sends the eye is what a thin film sends:
//   - a mirror of what is across the Curve from it, the sky (sky.js's baked
//     band) and the sun's own image, by Fresnel's law for a film in a
//     vacuum: a few parts in a hundred looked at square on, nearly all of
//     it at a glance. So from the Curve's middle it is all but clear, and
//     flown up to, it fills with the sky behind you;
//   - in the colours a film that thin interferes in: its thickness drifts
//     over it, a few hundred nanometres, and each wavelength comes back or
//     cancels by it, so it runs green to magenta, the Curve's own pair;
//   - and a breath of the sun's light scattered by the film itself, in those
//     colours, so it is found from anywhere inside as a bubble you are in.
// Strung over it are the walled-off realities (bubbles.js), drawn by
// windows.js on small patches of the shell. As the ship nears it, waves run
// out through the film from the point nearest the ship (rules.js's
// nearness): its thickness, so its colours, move in rings. Where the ship
// meets it, a flare (rules.js's flare): the one light here that is made.
//
// createWall(parent, list, { small }) → { setSky(cube), update(t, ship, near, flareAt, flareK), dispose() }

import * as THREE from 'three';
import { createWindows } from './windows';
import { CURVE_EDGE, SUN } from './places';
import { HEAT, SUN_COLOUR } from './sun';

const VERT = `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const INDEX = 1.33; // the film's index: water's
const FRAG = `
uniform float uTime;
uniform vec3 uNearAt;
uniform float uNear;
uniform vec3 uFlareAt;
uniform float uFlare;
uniform samplerCube uSky;
uniform float uHasSky;
uniform vec3 uSunAt;
uniform vec3 uSunCol;
uniform float uSunR;
varying vec3 vW;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

void main() {
  vec3 n = normalize(vW); // (out of the Curve)
  vec3 v = normalize(vW - cameraPosition); // (from the eye to the film)
  float c = clamp(dot(n, v), 0.0, 1.0);

  // the waves out from where the ship is nearest: rings through the film's thickness
  float dn = distance(vW, uNearAt);
  float wave = sin(dn * 0.006 - uTime * 3.0) * (1.0 - smoothstep(0.0, 4200.0, dn)) * uNear;

  // how thick the film is here, in nanometres: slow swirls drifting over it, and the waves
  vec3 p = n * 5.0 + vec3(0.0, uTime * 0.012, uTime * 0.007);
  float swirl = vnoise(p) * 0.55 + vnoise(p * 2.3 + 4.0) * 0.3 + vnoise(p * 5.1 + 9.0) * 0.15;
  float thick = 250.0 + 330.0 * swirl + 90.0 * wave;

  // Fresnel, for a film with a face either side. Square on, a face sends back six parts in a thousand: the film
  // is a weak one, so the sky seen through it from the Curve's middle keeps its black (a soap film's 2 % a
  // face laid a haze of the far sky over everything)
  float f = 0.006 + 0.994 * pow(1.0 - c, 5.0);
  float mirror = 2.0 * f / (1.0 + f);
  // interference: the light off its far face against the light off its near one, a wavelength at a time
  float inside = sqrt(1.0 - (1.0 - c * c) / ${(INDEX * INDEX).toFixed(4)});
  vec3 turns = 2.0 * ${INDEX.toFixed(2)} * thick * inside / vec3(650.0, 532.0, 450.0);
  vec3 film = 0.5 - 0.5 * cos(6.2831853 * turns);
  // (a film is never one thickness across a pixel's worth of it, nor the light one wavelength: its colours are
  // pastel, not a spectrum's)
  film = mix(vec3(dot(film, vec3(1.0 / 3.0))), film, 0.55);

  // what it mirrors: the sky across the Curve, and the sun where its image falls
  vec3 r = v - 2.0 * dot(v, n) * n;
  vec3 seen = uHasSky > 0.5 ? textureCube(uSky, r).rgb : vec3(0.0);
  vec3 toSun = uSunAt - vW;
  float far = length(toSun);
  float on = dot(r, toSun / far);
  float size = uSunR / far; // (the sun's angular radius from here, radians)
  float disc = smoothstep(cos(size * 1.15), cos(size * 0.85), on);
  // (the film is not still: the image is drawn out a little along its waves)
  float sheen = pow(max(on, 0.0), 1.0 / (size * size * 6.0));
  vec3 col = mirror * film * (seen + uSunCol * (disc + 0.03 * sheen));

  // what the film itself scatters of the sun's light, in its colours: faint, everywhere the sun reaches
  float lit = max(dot(n, toSun / far), 0.0) * 0.6 + 0.4;
  col += film * uSunCol * lit * (0.0005 + 0.012 * abs(wave));

  // the flare where the ship met it: made light, the film torn for a moment
  float df = distance(vW, uFlareAt);
  col += vec3(0.62, 1.0, 0.74) * 6.0 * exp(-df * df / (700.0 * 700.0)) * uFlare;

  gl_FragColor = vec4(col, 1.0);
}`;

export function createWall(parent, list, { small = false } = {}) {
  const windows = createWindows(parent, list, { small });
  const geo = new THREE.SphereGeometry(CURVE_EDGE, 96, 48);
  const mat = new THREE.ShaderMaterial({
    name: 'curve.wall',
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uNearAt: { value: new THREE.Vector3() },
      uNear: { value: 0 },
      uFlareAt: { value: new THREE.Vector3() },
      uFlare: { value: 0 },
      uSky: { value: null },
      uHasSky: { value: 0 },
      uSunAt: { value: new THREE.Vector3(...SUN.at) },
      // (the sun's disc as the film mirrors it: the photosphere's light, sun.js's)
      uSunCol: { value: new THREE.Vector3(...SUN_COLOUR).multiplyScalar(2 * HEAT) },
      uSunR: { value: SUN.r },
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const wall = new THREE.Mesh(geo, mat);
  wall.name = 'central-finite-curve';
  wall.renderOrder = -5;
  wall.frustumCulled = false;
  parent.add(wall);
  const u = mat.uniforms;
  return {
    // the sky's baked band, for the film to mirror (sky.js's cube)
    setSky(cube) {
      u.uSky.value = cube ?? null;
      u.uHasSky.value = cube ? 1 : 0;
    },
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
