// The cloud a way down comes through, drawn as the volume it is, not puffs on cards nor a sheet over
// the lens: a deck of cloud in a shell round the planet's middle, marched through from the eye, each
// step's light the sun's through the cloud toward it, scattered on toward the eye, and the sky's in its
// shade. The murk of a dive held in its cloud and the white-out at its thickest are the same medium,
// thicker: what was a veil is the cloud itself, close round the ship.
//
// The light, at each step (Hillaire's energy-conserving step: what a step scatters, over its own
// extinction, so a long step never gives more light than its medium can):
//   - the sun's, let through by the cloud toward it (two samples on its way, near and far) as e^(−τ),
//     scattered by Cornette–Shanks' phase, leaning forward (the silver edge toward the sun) with a
//     little back-scatter, and the light scattered many times (Wrenninge's octaves: the path's
//     extinction and the phase's lean halved, the light a half, three times);
//   - the key's colour and strength, the hull's own light (CLOUD_LIGHT: in the picture's unit, so the cloud
//     sits under the one exposure with the ship and follows the star, the hour and the distance);
//   - the sky's, the deck's colour from the air's own scattering (the landing sky's horizon, or the
//     cover a generated planet wears from orbit) undone through the film as the domes' is, let down through
//     the cloud above;
//   - none of either past the terminator: the planet's shadow (TWILIGHT), so a dive on the night side
//     comes down through dark cloud lit only by its own plasma;
//   - the plasma's, while it burns: the ship's glow lighting the cloud round it, falling off as the
//     square of the distance.
// Cornette–Shanks and e^(−τ) are the proved ones (proofs/Proofs/AirScatter.lean); the step and the
// octaves are proved in proofs/Proofs/EntryShow.lean.
//
// Two draws, so the ship is seen in the cloud and not under it: the far pass marches from just past
// the ship outward, on a sphere round the eye just behind the ship, depth-tested (the ship is nearer, so
// it is drawn clear); the near pass marches the air between the eye and the ship over everything, the
// ship too (in murk, a little veil; in the white-out, all of it). Neither is a card: each pixel is the
// medium along its own ray.
//
// Cheaper levels march fewer steps (MARCH), dithered so the steps don't band; the same medium, the same
// light.
//
//   MARCH → { far: steps by level, near: steps by level }
//   cloudGrainTexture() → the baked grain (./cloudNoise.js) as a tiling 3D texture
//   createEntryCloud({ level, small, grain }) → { far, near, start({ colour, sky }), update(o), hide(), dispose() }
//     update({ ship, size, cam, fx: { cloud, white, murk }, sun, light, burn, glow, t }), all in the planet's frame, the
//     light the key's colour times its strength (the cloud's sun; SUN's white if not given),
//     frame of the group the two passes are put in

import * as THREE from 'three';
import { SUN, skyLight } from '../../lib/three/pictureRules';
import { CLOUD_GRAIN, bakeCloudNoise } from './cloudNoise';

export const MARCH = Object.freeze({
  far: Object.freeze({ low: 20, mid: 28, high: 40, ultra: 56 }),
  near: Object.freeze({ low: 6, mid: 8, high: 10, ultra: 12 }),
});
// the deck, in the planet frame's units (the map's): its floor and top from where the ship met it,
// how far the far pass looks at most, the grain's size there (a cell about three units across), and the
// murk's grain in ship lengths (the grain's cube across five of them)
export const DECK = Object.freeze({ low: -0.5, high: 0.9, far: 14, freq: 0.34, belowShip: 0.25, wisp: 5 });
// extinction per unit at the deck's densest; the murk's reach past the ship and the white-out's span, in
// ship lengths, so a held dive sees as far into the cloud whatever its scale
export const THICK = Object.freeze({ deck: 3.5, murkLengths: 12, whiteLengths: 0.6 });
// between the eye and the ship: the share of the murk let veil the ship, and of the deck's density
export const NEAR = Object.freeze({ murk: 0.12, deck: 0.3 });
// the light, in the picture's unit (pictureRules.js: a white face square-on to the key is SUN / π): the key's
// share that a thick deck lit from above shows as a white diffuse face times a cloud's reflectance (0.75), its
// three octaves summing to 1.75 at their most; and the share of the sky's light, from half the sphere round
export const CLOUD_LIGHT = Object.freeze({ key: 0.75 / (Math.PI * 1.75), sky: 0.5 });
// the twilight, by the cosine of the sun's height over a point's horizon: where the sun's light goes (the
// planet's shadow, softened by the air's own scattering round the terminator) and, a little later, the sky's
export const TWILIGHT = Object.freeze({ sun: Object.freeze([-0.15, 0.1]), sky: Object.freeze([-0.25, 0.15]) });

// a share of light let through (1 − the share) over a span, as an extinction per unit (proved: the
// span's transmittance is then exactly that share)
export const extinctionFor = (share, span) => (share <= 0 || span <= 0 ? 0 : -Math.log(Math.max(1e-4, 1 - Math.min(share, 0.9999))) / span);

let bytes = null; // (baked once a page: every show shares the grain)
export function cloudGrainTexture() {
  bytes ??= bakeCloudNoise(CLOUD_GRAIN);
  const tex = new THREE.Data3DTexture(bytes, CLOUD_GRAIN, CLOUD_GRAIN, CLOUD_GRAIN);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// (a sphere round the eye, made in the planet's frame itself: the eye and the radius are the planet frame's,
// so the march needs no turn from the world's frame into it, and none can be got wrong)
const VERT = `
uniform vec3 uEye;
uniform float uR;
varying vec3 vL;
void main() {
  vL = uEye + position * uR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vL, 1.0);
}`;

const FRAG = `
precision highp sampler3D;
uniform sampler3D uGrain;
uniform vec3 uEye;      // the eye, in the planet's frame
uniform float uLo;
uniform float uHi;
uniform float uCover;
uniform float uDensity;
uniform float uMurk;
uniform float uWhite;
uniform float uFrom;    // the march's span along the ray, planet-frame units
uniform float uTo;
uniform float uSteps;
uniform vec3 uSun;      // toward the sun, planet frame
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform vec3 uAlbedo;
uniform vec3 uShip;     // the ship's middle, planet frame
uniform float uSize;
uniform vec3 uPlasma;
uniform float uTime;
uniform float uFreq;
uniform float uDeckK;   // the share of the deck's density this pass draws
uniform float uWispFreq; // the murk's grain: a billow a few ship lengths across
uniform float uEvenTo;   // how far along the ray the murk and the white-out reach
varying vec3 vL;

const float PI = 3.14159265;
// Cornette–Shanks' phase (proofs/Proofs/AirScatter.lean: cs_pos)
float cs(float mu, float g) {
  float g2 = g * g;
  return 3.0 * (1.0 - g2) * (1.0 + mu * mu) / (8.0 * PI * (2.0 + g2) * pow(1.0 + g2 - 2.0 * g * mu, 1.5));
}
vec2 ball(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  float h = b * b - (dot(o, o) - r * r);
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
// the deck's own density at p: the grain against the cover, rounded heads, a flat-ish floor
float deck(vec3 p) {
  float h = (length(p) - uLo) / (uHi - uLo);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  float shape = smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.5, 1.0, h));
  vec3 q = p * uFreq + vec3(0.013, 0.0, 0.007) * uTime;
  float cov = uCover * shape;
  float base = texture(uGrain, q).r;
  float d = clamp((base - (1.0 - cov)) / max(cov, 0.06), 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  float wisp = texture(uGrain, q * 3.3 + 0.17).r;
  d = clamp(d - (1.0 - wisp) * 0.4 * (1.0 - d), 0.0, 1.0);
  return d * uDensity;
}
void main() {
  vec3 o = uEye;
  vec3 d = normalize(vL - uEye);
  // the span the deck is in along this ray, cut to the pass's own
  vec2 hi = ball(o, d, uHi);
  vec2 lo = ball(o, d, uLo);
  float t0 = max(hi.x, 0.0);
  float t1 = hi.y;
  if (dot(o, o) < uLo * uLo) t0 = max(t0, lo.y);
  else if (lo.x > 0.0) t1 = min(t1, lo.x);
  // (the murk and the white-out are everywhere round the ship, deck or not)
  float even = uMurk + uWhite;
  if (even > 0.0) {
    t0 = 0.0;
    t1 = max(t1, min(uTo, uEvenTo));
  }
  t0 = max(t0, uFrom);
  t1 = min(t1, uTo);
  if (t1 <= t0) discard;
  float dt = (t1 - t0) / uSteps;
  // (dithered by the pixel, so few steps don't band)
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float mu = dot(d, uSun);
  float phase = mix(cs(mu, 0.62), cs(mu, -0.25), 0.18) * 4.0 * PI;
  float iso = 1.0;
  float tr = 1.0;
  vec3 light = vec3(0.0);
  float ls = (uHi - uLo) * 0.12;
  for (int i = 0; i < 96; i++) {
    if (float(i) >= uSteps || tr < 0.01) break;
    float t = t0 + (float(i) + jitter) * dt;
    vec3 p = o + d * t;
    float dk = deck(p) * uDeckK;
    // (the murk and the white-out billow too: thicker and thinner a few ship lengths at a time, the same mean)
    float wisp = even > 0.0 ? texture(uGrain, p * uWispFreq + vec3(0.0, 0.0, 0.021) * uTime).r : 0.5;
    // (gaps and thick parts, not a ripple: the grain's middle stretched to nothing and twice the mean)
    float evenHere = t < uEvenTo ? even * (0.15 + 1.7 * smoothstep(0.3, 0.7, wisp)) : 0.0;
    float sigma = dk + evenHere;
    if (sigma < 1e-4) continue;
    float hgt = clamp((length(p) - uLo) / (uHi - uLo), 0.0, 1.0);
    // the sun's light through the cloud toward it, and many times scattered (three octaves)
    float tau = deck(p + uSun * ls) * ls + deck(p + uSun * ls * 3.0) * ls * 2.0 + evenHere * ls * 3.0;
    // (the planet's own shadow: past the terminator the sun is behind it, and the sky's light goes with it,
    // softly over the twilight; a night-side deck is lit by nothing but the plasma)
    float day = dot(normalize(p), uSun);
    float lit = smoothstep(${TWILIGHT.sun[0].toFixed(2)}, ${TWILIGHT.sun[1].toFixed(2)}, day);
    float dusk = smoothstep(${TWILIGHT.sky[0].toFixed(2)}, ${TWILIGHT.sky[1].toFixed(2)}, day);
    // (the light scattered more than once is only as much as the medium here is thick: a thin wisp or edge
    // takes the single scattering alone, a deck's inside all three octaves)
    float thick = 1.0 - exp(-sigma * ls);
    vec3 sun = vec3(0.0);
    float a = 1.0;
    float b = 1.0;
    float c = 1.0;
    for (int k = 0; k < 3; k++) {
      sun += a * exp(-b * tau) * mix(iso, phase, c) * (k == 0 ? 1.0 : thick);
      a *= 0.5;
      b *= 0.5;
      c *= 0.5;
    }
    sun *= uSunCol * lit;
    // (the sky's light, let down through the cloud above: one tap of the deck straight up, as the sun's are)
    vec3 up = normalize(p);
    float over = deck(p + up * ls * 2.0) * ls * 2.0 + evenHere * ls;
    vec3 sky = uSky * exp(-over) * dusk;
    float r2 = dot(p - uShip, p - uShip) / (uSize * uSize);
    vec3 glow = uPlasma / (1.0 + r2 * 4.0);
    vec3 S = uAlbedo * (sun + sky + glow) * sigma;
    float keep = exp(-sigma * dt);
    light += tr * (S - S * keep) / sigma;
    tr *= keep;
  }
  gl_FragColor = vec4(light, 1.0 - tr);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createEntryCloud({ level = 'mid', small = false, grain = null } = {}) {
  const lv = small && level !== 'low' ? 'mid' : level;
  const steps = { far: MARCH.far[lv] ?? MARCH.far.mid, near: MARCH.near[lv] ?? MARCH.near.mid };
  const shared = {
    uGrain: { value: grain },
    uEye: { value: new THREE.Vector3() },
    uLo: { value: 1 },
    uHi: { value: 2 },
    uCover: { value: 0 },
    uDensity: { value: THICK.deck },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 1, 1).multiplyScalar(SUN * CLOUD_LIGHT.key) },
    uSky: { value: new THREE.Color(0.55, 0.62, 0.72) },
    uAlbedo: { value: new THREE.Color(1, 1, 1) },
    uShip: { value: new THREE.Vector3() },
    uSize: { value: 0.26 },
    uPlasma: { value: new THREE.Color(0, 0, 0) },
    uTime: { value: 0 },
    uFreq: { value: DECK.freq },
    uWispFreq: { value: 1 },
  };
  // (each pass its own span, steps and share of the medium: the near one, between the eye and the ship,
  // draws the white-out whole but only a trace of the murk and a thinned deck, so the ship is still seen)
  const pass = (n) => ({ ...shared, uFrom: { value: 0 }, uTo: { value: 1 }, uSteps: { value: n }, uMurk: { value: 0 }, uWhite: { value: 0 }, uDeckK: { value: 1 }, uEvenTo: { value: 1 }, uR: { value: 1 } });
  // (premultiplied: the light it scatters, over what it lets through of what's behind)
  const material = (u, depthTest) =>
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: u,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest,
      fog: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      forceSinglePass: true,
    });
  const ball = new THREE.SphereGeometry(1, 24, 16);
  const farU = pass(steps.far);
  const nearU = pass(steps.near);
  const far = new THREE.Mesh(ball, material(farU, true));
  const near = new THREE.Mesh(ball, material(nearU, false));
  far.name = 'entry:cloud:far';
  near.name = 'entry:cloud:near';
  // the far pass under the plasma (it is further off), the near pass over everything the show draws
  far.renderOrder = 4;
  near.renderOrder = 8;
  const sizeAt = { far: 1 };
  for (const [m, u, which] of [
    [far, farU, 'far'],
    [near, nearU, 'near'],
  ]) {
    m.frustumCulled = false;
    m.visible = false;
    // (round the eye as it's drawn, shaken and all, in the frame of the group it is in (the planet's): the far
    // one just behind the ship, the near one inside the near plane's reach, so neither is ever cut by it nor
    // crosses the ship)
    m.onBeforeRender = (renderer, scene, camera) => {
      const frame = m.parent;
      shared.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      if (frame) frame.worldToLocal(shared.uEye.value);
      const k = frame ? frame.matrixWorld.getMaxScaleOnAxis() : 1;
      u.uR.value = which === 'near' ? (camera.near * 4) / k : Math.max((camera.near * 8) / k, sizeAt.far);
    };
  }

  let deckAt = 0;
  let seeded = false;

  return {
    far,
    near,
    steps,
    // colour: the deck's (the air's own, from its scattering); sky: the light in its shade
    start({ colour = '#e9eef4', sky = null } = {}) {
      shared.uAlbedo.value.set(colour);
      // (the sky's display colour as light, as the picture's domes are: the film undone at the one exposure)
      const c = shared.uSky.value.set(sky ?? colour);
      c.setRGB(skyLight(c.r), skyLight(c.g), skyLight(c.b)).multiplyScalar(CLOUD_LIGHT.sky);
      seeded = false;
    },
    update({ ship, size, cam, fx, sun = null, light = null, burn = 0, glow = null, t = 0 }) {
      const cloud = fx.cloud ?? 0;
      const white = Math.min(1, fx.white ?? 0);
      const murk = Math.min(1, fx.murk ?? 0);
      const on = cloud > 0.001 || white > 0.001 || murk > 0.001;
      far.visible = near.visible = on;
      if (!on) {
        seeded = false;
        return;
      }
      if (!seeded) deckAt = ship.length();
      seeded = true;
      const r = ship.length();
      // (the deck's floor follows the ship down, so a dive held in it stays in it)
      shared.uLo.value = Math.min(deckAt + DECK.low, r - DECK.belowShip);
      shared.uHi.value = deckAt + DECK.high;
      // (a thin deck is billows with sky between them, a thick one closes up: never an even haze)
      shared.uCover.value = Math.min(1, cloud) > 0.001 ? 0.25 + 0.5 * Math.min(1, cloud) : 0;
      shared.uShip.value.copy(ship);
      shared.uSize.value = size;
      shared.uWispFreq.value = 1 / (size * DECK.wisp);
      shared.uTime.value = t;
      // (the key's colour times its strength, in the picture's unit: what lights the hull lights the cloud)
      if (light) shared.uSunCol.value.copy(light).multiplyScalar(CLOUD_LIGHT.key);
      if (sun) shared.uSun.value.copy(sun).normalize();
      else shared.uSun.value.copy(ship).normalize();
      if (glow) shared.uPlasma.value.set(glow).multiplyScalar(2.2 * burn);
      else shared.uPlasma.value.setRGB(0, 0, 0);
      // where the ship is from the eye: the far pass starts just past it, the near pass ends there
      const gap = cam ? cam.pos.distanceTo(ship) : size * 3;
      const past = gap + size * 0.6;
      farU.uFrom.value = past;
      farU.uTo.value = DECK.far;
      nearU.uFrom.value = 0;
      nearU.uTo.value = past;
      // the white-out lets through 1 − white between the eye and the ship (as the sheet it was did), and as
      // much again of what is past it; the murk thickens past the ship, a few of its lengths seen
      nearU.uWhite.value = extinctionFor(white, past);
      farU.uWhite.value = extinctionFor(white, size * THICK.whiteLengths);
      farU.uMurk.value = extinctionFor(murk, size * THICK.murkLengths);
      // (the murk takes its share of what is past the ship within its reach, as the veils it was did, and no
      // more beyond: the ground under a held dive is still glimpsed through it, the deck's billows seen)
      farU.uEvenTo.value = past + size * THICK.murkLengths;
      nearU.uEvenTo.value = past;
      nearU.uMurk.value = extinctionFor(murk * NEAR.murk, past);
      nearU.uDeckK.value = NEAR.deck;
      sizeAt.far = past;
    },
    hide() {
      far.visible = near.visible = false;
      seeded = false;
    },
    dispose() {
      far.removeFromParent();
      near.removeFromParent();
      ball.dispose();
      far.material.dispose();
      near.material.dispose();
    },
  };
}
