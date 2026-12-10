// What the jump’s overlay draws through a great portal (crossing.js), in
// place of hyperspace’s streaks, glow, flash and tunnel: the portal’s
// picture full screen (crossingGate.js’s for the gates, crossingRift.js’s
// for the Rift and Rick’s portal home), the traffic coming out of it
// (crossingTraffic.js), and the map’s lights for that and the ship riding
// in. scene.js runs it on its own frame, on the jump’s timeline.
//
// crossingScene(look, { from, view, aspect }) → { objects, look, pictures(),
//   shipAmount(t), covered(t), update(t, clock), dispose() }
//   `look` the ride ship’s (its engines’ colour), `view` the drawing
//   buffer’s size (scene.js keeps it), `aspect()` the camera’s now.

import * as THREE from 'three';
import { GATE_FRAG } from './crossingGate';
import { RIFT_FRAG } from './crossingRift';
import { crossingTraffic } from './crossingTraffic';
import { mapLights } from './rideShip';
import { crossCovered, eyeAt, frameOf, homeward, joinIn, mouthAt, outAt, shotOf, sideOf } from './crossing';
import { T, clamp } from './timeline';

// each side’s ship’s engines, and the rim of light from the portal ahead
// (the gate’s fire, the galaxy’s warm heart, the map’s blue gate going
// home; the goo’s lime, crossingRift.js’s)
const LOOK = {
  gate: { engine: [0.7, 0.85, 1], rim: [1, 0.82, 0.6] },
  gatehome: { engine: [0.7, 0.85, 1], rim: [0.6, 0.76, 1] },
  rift: { engine: [0.8, 1, 0.45], rim: [0.72, 1, 0.42] },
  rifthome: { engine: [0.8, 1, 0.45], rim: [0.72, 1, 0.42] },
};
// a crossing played from its start (a page’s way home) brings its ship in over this long, ms
const SHIP_IN = 300;

const SCREEN_VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// premultiplied over the page (the overlay’s canvas is clear under it)
const over = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

// The page’s own portal, taken up (a page that draws the portal it leaves
// by hands it over with its ship, `{ t, frame }`: the Curve’s,
// lib/jumpShip.js): the mouth where and as it shows (crossing.js’s
// frameOf), and its swirl carried on from its clock, so it turns on in step
// rather than jumping. Its swirl and wobble (crossingRift.js’s curvePortal)
// all come round in 2π s.
const TURN = 2 * Math.PI;

export function crossingScene(look, { from = 0, view, aspect, portal }) {
  const since = Number.isFinite(portal?.t) ? portal.t % TURN : 0;
  // (only where it joins the page’s own: played from its start, it opens in the middle)
  const mouth = (from > 0 && frameOf(look, portal?.frame)) || look;
  const inv = mouth.inv ?? [1, 0, 0, 1];
  const u = {
    uView: { value: view },
    uTime: { value: 0 },
    uMouth: { value: 0 },
    uEye: { value: new THREE.Vector2() },
    uShot: { value: shotOf(aspect(), mouth) },
    uFrameX: { value: new THREE.Vector2(inv[0], inv[1]) },
    uFrameY: { value: new THREE.Vector2(inv[2], inv[3]) },
    uJoin: { value: 0 },
    uIn: { value: -1 },
    uOut: { value: 0 },
    uHome: { value: homeward(look) ? 1 : 0 },
    uSeed: { value: Math.random() * 10 },
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const frag = sideOf(look) === 'rickmorty' ? RIFT_FRAG : GATE_FRAG;
  const pass = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, transparent: true, ...over }));
  pass.frustumCulled = false;
  pass.renderOrder = -1; // (under the traffic and the ship)

  const own = LOOK[look] ?? LOOK.gate;
  const lights = mapLights(own.rim);
  let traffic = null;
  try {
    traffic = crossingTraffic(look);
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[hyperspace] the traffic would not copy', err);
  }
  // the crossing’s own seconds from its pull (its traffic’s), and inside (its picture’s)
  let pullAt = null;
  let inAt = null;

  return {
    objects: [pass, ...lights, ...(traffic ? [traffic.holder] : [])],
    look: own,
    pictures: () => traffic?.pictures() ?? [],
    // how much of the ride’s ship shows: as the overlay comes up over the map’s
    // own mouth, or brought in at its place when nothing framed it
    shipAmount: (t) => (from > 0 ? joinIn(t, from) : clamp(t / SHIP_IN)),
    covered: (t) => crossCovered(t, aspect(), mouth, from),
    update(t, clock) {
      if (pullAt === null && t >= Math.max(from, T.drift)) pullAt = clock;
      if (inAt === null && t >= T.jump) inAt = clock;
      const out = outAt(t);
      u.uTime.value = since + clock; // (the overlay’s clock starts as the page hands over)
      u.uMouth.value = mouthAt(t, aspect(), mouth);
      u.uShot.value = shotOf(aspect(), mouth);
      u.uEye.value.set(...eyeAt(t, mouth, aspect(), from));
      u.uJoin.value = joinIn(t, from);
      u.uIn.value = inAt === null ? -1 : clock - inAt;
      u.uOut.value = out;
      traffic?.update(pullAt === null ? -1 : clock - pullAt, out);
    },
    dispose() {
      traffic?.dispose(); // (first: its copies wrap the models’, not freed with the rest)
      for (const l of lights) {
        l.removeFromParent();
        l.dispose();
      }
    },
  };
}
