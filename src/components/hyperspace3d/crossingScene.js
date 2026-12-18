// What the jump’s overlay draws through a great portal (crossing.js), in
// place of hyperspace’s streaks, glow, flash and tunnel: the portal’s
// picture full screen (crossingGate.js’s for the gates, crossingRift.js’s
// for the Rift and Rick’s portal home), the traffic coming out of it
// (crossingTraffic.js), and the map’s key for that, in the one picture
// (`key`, `rim`: scene.js joins it, ./ridePicture.js). Through the Star
// Wars gates, once the gate’s mouth has swallowed the view, it is
// hyperspace’s own tunnel inside (scene.js’s, the films’: `hyper`, and how
// much of its streaks show, `hyperAt`), the gate’s picture gone under it;
// and into the galaxy, the tunnel ends as the films drop out of lightspeed
// (reversion.js: its streaks snapped back to points, a lurch and a quick
// blue-white flash, `reversion(t)`, the ride ship held at its place, `shipAt`,
// onto the galaxy’s page and its own ship, and the overlay done at `end`).
// scene.js runs it on its own frame, on the jump’s timeline.
//
// And the fire at the ship as it rides (crossingBolts.js, crossingFire.js):
// the Star Destroyer’s turbolasers through the gates, Gromflomites through
// the Rift, at the ship where the ride has it (`aim`), each bolt deflected
// with a timed press (deflect.js), till the hold lets the ship go on; one
// let through shakes the view (`shake`). The ride ship answers it (`aim`’s
// `ship`, rideShip.js’s react and evade): weaving while the fire’s on,
// flicking its roll toward a bolt as the deflector goes up, knocked aside
// by one let through.
//
// crossingScene(look, { from, view, aspect }) → { objects, key, rim, look, hyper, end,
//   pictures(), shipAmount(t), covered(t), hyperAt(t), reversion(t), shipAt(t),
//   aim(fn, ship), shake(), update(t, clock), dispose() }
//   `look` the ride ship’s (its engines’ colour), `view` the drawing
//   buffer’s size (scene.js keeps it), `aspect()` the camera’s now; `key` the
//   map’s light, `rim` the portal’s colour ([r, g, b]), its light in the dome.

import * as THREE from 'three';
import { GATE_FRAG } from './crossingGate';
import { RIFT_FRAG } from './crossingRift';
import { crossingTraffic } from './crossingTraffic';
import { REVERSION, REVERSION_END, reversionAt } from './reversion';
import { crossingBolts } from './crossingBolts';
import { deflectInput } from './deflect';
import { firesIn } from './crossingFire';
import { mapLights } from './rideShip';
import { tunnelLight } from './tunnelStage';
import { TUNNEL_LOOK } from './tunnel';
import { END, EYE_TAN, SHIP_NEAR, crossCovered, eyeAt, frameOf, homeward, joinIn, mouthAt, outAt, seeAt, shotOf, sideOf } from './crossing';
import { HOLD_AT, T, clamp } from './timeline';

// each side’s ship’s engines, and the rim of light from the portal ahead
// (the Star Wars gates' Houdini Pyro blue tunnel, the goo’s lime, crossingRift.js’s)
const LOOK = {
  gate: { engine: [0.7, 0.85, 1], rim: [...TUNNEL_LOOK.azure] },
  gatehome: { engine: [0.7, 0.85, 1], rim: [...TUNNEL_LOOK.azure] },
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

// A page hands over its projected lip and its last drawn face. The swirl's time
// also drives its noise, so it must continue from the full source clock.
// the Rift's mouth going in, handed no frame: an upright oval, 0.86 as wide as it's high (crossing.js's MOUTH)
export const RIFT_OVAL = Object.freeze([1 / 0.86, 0, 0, 1]);

export function crossingScene(look, { from = 0, view, aspect, portal }) {
  const since = Number.isFinite(portal?.t) ? portal.t : 0;
  const spin = portal?.spin ?? 0.5 * since;
  // (only where it joins the page’s own: played from its start, it opens in the middle)
  const mouth = (from > 0 && frameOf(look, portal?.frame)) || look;
  const inv = mouth.inv ?? (look === 'rift' ? RIFT_OVAL : [1, 0, 0, 1]);
  const u = {
    uView: { value: view },
    uTime: { value: 0 },
    uFaceTime: { value: since },
    uFaceSeed: { value: portal?.seed ?? 2.3 },
    uFaceSpin: { value: spin },
    uFaceEffect: { value: new THREE.Vector4() },
    uMouth: { value: 0 },
    uEye: { value: new THREE.Vector2() },
    uShot: { value: shotOf(aspect(), mouth) },
    uFrameX: { value: new THREE.Vector2(inv[0], inv[1]) },
    uFrameY: { value: new THREE.Vector2(inv[2], inv[3]) },
    uJoin: { value: 0 },
    uSee: { value: 0 },
    uIn: { value: -1 },
    uOut: { value: 0 },
    uHome: { value: homeward(look) ? 1 : 0 },
    uSeed: { value: Math.random() * 10 },
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const frag = sideOf(look) === 'rickmorty' ? RIFT_FRAG : GATE_FRAG;
  const pass = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, ...over }));
  pass.frustumCulled = false;
  pass.renderOrder = -2; // (behind hyperspace's tunnel at -1, and under the traffic and ship)

  const own = LOOK[look] ?? LOOK.gate;
  const lights = mapLights(); // (its key: the one picture's, ./ridePicture.js, with the portal's light in its dome)
  // through a Star Wars gate, hyperspace inside it; into the galaxy, dropped out of it there
  const hyper = sideOf(look) === 'starwars';
  const walls = hyper ? [0, 1].map(() => new THREE.DirectionalLight(new THREE.Color(...TUNNEL_LOOK.azure), 0)) : [];
  const applyLight = (light, base = 1) => {
    if (!light) return;
    const key = lights[0];
    if (key && light.key) {
      const [dx, dy, dz] = light.key.dir;
      key.position.set(dx * 10, dy * 10, dz * 10);
      if (light.key.colour) key.color.setRGB(light.key.colour[0], light.key.colour[1], light.key.colour[2], THREE.LinearSRGBColorSpace);
      key.intensity = base * light.key.level;
    }
    walls.forEach((l, i) => {
      const { dir, level, colour } = light.walls?.[i] ?? { dir: [0, 0, -1], level: 0 };
      l.position.set(dir[0] * 10, dir[1] * 10, dir[2] * 10);
      if (colour) l.color.setRGB(colour[0], colour[1], colour[2], THREE.LinearSRGBColorSpace);
      l.intensity = base * level;
    });
  };
  let traffic = null;
  try {
    traffic = crossingTraffic(look);
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[hyperspace] the traffic would not copy', err);
  }
  const reverts = look === 'gate';
  const revAt = (t) => (reverts && t >= T.tunnel ? reversionAt(t - T.tunnel) : null);
  // (the flash at its peak, past which nothing of the tunnel’s is left to see but the white)
  const flashed = T.tunnel + REVERSION.flash[0] + REVERSION.flash[1];
  // the fire at the ship, and the deflector’s say
  let fire = null;
  if (firesIn(look)) {
    try {
      fire = crossingBolts(look);
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[hyperspace] the fire would not build', err);
    }
  }
  let rider = null; // (the ride ship, to answer the fire: rideShip.js’s react and evade)
  const say = fire
    ? deflectInput({
        look,
        press: () => {
          const up = fire.press();
          if (up) rider?.react?.('raise', fire.incoming());
          return up;
        },
      })
    : null;
  let aimed = null; // () → the ride ship on the screen (rideShip.js’s screen), or null
  // (the ship on the screen, half-heights, as the crossing’s camera has it SHIP_NEAR ahead: ride units)
  const targetOf = (seen) => {
    if (!seen || !(seen.shown > 0.5)) return null;
    const k = EYE_TAN * SHIP_NEAR;
    return { at: [seen.x * k, seen.y * k, -SHIP_NEAR], half: [Math.max(seen.half[0] * k, 0.05), Math.max(seen.half[1] * k, 0.03)] };
  };
  // the crossing’s own seconds from its pull (its traffic’s), and inside (its picture’s)
  let pullAt = null;
  let inAt = null;
  let lastRev = null; // (the drop out of hyperspace as it was this frame)

  return {
    key: lights[0],
    rim: own.rim,
    objects: [pass, ...lights, ...walls, ...(traffic ? [traffic.holder] : []), ...(fire ? [fire.holder] : [])],
    look: own,
    hyper,
    lightBy: applyLight,
    end: reverts ? REVERSION_END : END,
    get holding() {
      return fire?.holding ?? false;
    },
    pictures: () => [...(traffic?.pictures() ?? []), ...(fire?.pictures() ?? [])],
    // where the ship riding it is on the screen, for the fire at it; and the ship, to answer the fire
    aim(fn, ship = null) {
      aimed = typeof fn === 'function' ? fn : null;
      rider = ship;
    },
    // how hard the view shakes, 0 … 1: a bolt let through to the shields, or the lurch out of hyperspace
    shake: () => Math.max(fire?.shake ?? 0, (lastRev?.lurch ?? 0) * REVERSION.shake),
    // hyperspace’s streaks and glow: none over the page, all once the gate’s mouth has the view
    hyperAt: (t) => (hyper ? clamp((t - (T.jump - 200)) / 250) : 0),
    // into the galaxy, the drop out of hyperspace as the way out begins (reversion.js), null till then and elsewhere
    reversion: revAt,
    // the ride ship held at its place through it, its jolt and how much of it shows (rideShip.js’s fly)
    shipAt(t) {
      const r = revAt(t);
      return r ? { fade: r.ship, lurch: r.lurch } : null;
    },
    // how much of the ride’s ship shows: as the overlay comes up over the map’s
    // own mouth, or brought in at its place when nothing framed it
    shipAmount: (t) => (from > 0 ? joinIn(t, from) : clamp(t / SHIP_IN)),
    covered: (t) => crossCovered(t, aspect(), mouth, from) || (revAt(t)?.cover ?? 0) >= 1, // (and into the galaxy, till the tunnel lifts)
    update(t, clock) {
      if (pullAt === null && t >= Math.max(from, T.drift)) pullAt = clock;
      if (inAt === null && t >= T.jump) inAt = clock;
      const out = outAt(t);
      u.uTime.value = clock;
      u.uFaceTime.value = since + clock;
      u.uFaceSpin.value = spin + 0.5 * clock;
      u.uFaceEffect.value.set(
        clamp((portal?.burp ?? 1) + clock / 0.9),
        (portal?.surge ?? 0) * (1 - clamp(clock)),
        Math.max(0, (portal?.arc ?? 0) - clock / 0.18),
        portal?.bolt ?? 0,
      );
      u.uMouth.value = mouthAt(t, aspect(), mouth);
      u.uShot.value = shotOf(aspect(), mouth);
      u.uEye.value.set(...eyeAt(t, mouth, aspect(), from));
      u.uJoin.value = joinIn(t, from);
      u.uSee.value = seeAt(t, aspect(), mouth, from); // (the page dived into its portal: its goo, not this one's, till the gulp)
      u.uIn.value = inAt === null ? -1 : clock - inAt;
      u.uOut.value = out;
      traffic?.update(pullAt === null ? -1 : clock - pullAt, out);
      // (the gate’s picture behind hyperspace’s tunnel, hidden immediately once the tunnel reaches 98%; the traffic stays in the tunnel)
      const tunnelOn = hyper ? clamp((t - (T.jump - 40)) / 100) : 0;
      pass.visible = !(hyper && tunnelOn >= 0.98);
      lastRev = revAt(t);
      if (hyper && t >= T.jump) applyLight(tunnelLight(clock, tunnelOn * (lastRev?.cover ?? 1), TUNNEL_LOOK), 1);
      // (dropped out of hyperspace, nothing of it is left behind the flash: the traffic and the foes stay in it)
      if (reverts) for (const o of [traffic?.holder, fire?.holder]) if (o) o.visible = t < flashed;
      // (fired on while the ride holds inside, from where the ship is; none once the hold lets it go on)
      if (fire) {
        const s = pullAt === null ? -1 : clock - pullAt;
        const held = t <= HOLD_AT + 1; // (held, t is HOLD_AT give or take a rounding: scene.js)
        fire.update(s, { target: held ? targetOf(aimed?.()) : null, firing: held });
        say?.set(fire.state);
        for (const e of fire.takeEvents()) rider?.react?.(e.how, e.dir);
        rider?.evade?.(held && s >= 0 && fire.holding ? 1 : 0);
      }
    },
    dispose() {
      say?.dispose();
      fire?.dispose();
      traffic?.dispose(); // (first: its copies wrap the models’, not freed with the rest)
      for (const l of [...lights, ...walls]) {
        l.removeFromParent();
        l.dispose();
      }
    },
  };
}
