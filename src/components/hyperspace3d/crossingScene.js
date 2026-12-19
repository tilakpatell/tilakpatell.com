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
// Through the Rift and Rick’s portal home the portal’s own light falls on
// what flies it (`riftLight`): two lights of its green on the traffic and
// the Gromflomites, and two more in the ride ship’s own scene once it is
// handed over (`aim`), from the mouth ahead and from the gas going round.
// Its picture is the one portal fluid (lib/three/portal/): the face’s atlas
// and the tunnel wall’s are asked for as the crossing is built (the face’s
// is the map’s own, most often there already), each bound to a placeholder
// till it comes and faded in from the procedural fluid as it does.
//
// crossingScene(look, { from, view, aspect }) → { objects, key, rim, look, hyper, end,
//   pictures(), shipAmount(t), covered(t), hyperAt(t), reversion(t), shipAt(t),
//   aim(fn, ship), shake(), update(t, clock), dispose() }
//   `look` the ride ship’s (its engines’ colour), `view` the drawing
//   buffer’s size (scene.js keeps it), `aspect()` the camera’s now; `key` the
//   map’s light, `rim` the portal’s colour ([r, g, b]), its light in the dome.
// riftLight(clock, { pull, inside, out }) → { mouth, wall }: each { dir, level, colour }

import * as THREE from 'three';
import { GATE_FRAG } from './crossingGate';
import { FACE_TURN, RIFT_FRAG } from './crossingRift';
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
import { atlasRamp, placeholderTexture } from '../../lib/three/portal/assets';
import { takeAtlas, takeTunnel } from '../../lib/three/portal/shared';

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

// The portal’s light on what rides a Rick crossing, by where the ride is:
// `pull` how far the mouth has swollen over the page (0 … 1), `inside` the
// seconds since the gas took the view (under 0 before), `out` the way out
// (0 … 1). `mouth` is the light from ahead: the portal as it swells, the
// exit’s far mouth inside, brighter and paler as it rushes up, and gone once
// you are through it. `wall` is the flume’s gas going round the ship, turning
// as its arms do and beating as its hoops go by. Each a direction to the
// light, a level (of the map’s key) and a linear colour. Pure.
const GLOW = Object.freeze({ lime: [0.4, 1, 0.14], crest: [0.62, 1, 0.06], gas: [0.26, 1, 0.2] });
const ease = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export function riftLight(clock, { pull = 0, inside = -1, out = 0 } = {}) {
  const o = clamp(out);
  const through = 1 - ease(0.55, 1, o);
  const within = inside < 0 ? 0 : ease(0, 0.45, inside);
  const rush = ease(0, 0.6, o);
  const mouth = (0.85 * clamp(pull) * (1 - within) + (0.55 + 0.3 * (1 - Math.exp(-Math.max(inside, 0) / 2)) + 1.5 * rush) * within) * through;
  const turn = clock * 0.55;
  const beat = 0.8 + 0.2 * Math.sin(clock * 2 * Math.PI * 0.66);
  return {
    mouth: { dir: [0, 0.12, -1], level: mouth, colour: GLOW.lime.map((c, i) => c + (GLOW.crest[i] - c) * rush) },
    wall: { dir: [Math.cos(turn), Math.sin(turn), 0.3], level: 0.6 * within * beat * (1 - o), colour: GLOW.gas },
  };
}

// A page hands over its projected lip and its last drawn face. The swirl's time
// also drives its noise, so it must continue from the full source clock.
// the Rift's mouth going in, handed no frame: an upright oval, 0.86 as wide as it's high (crossing.js's MOUTH)
export const RIFT_OVAL = Object.freeze([1 / 0.86, 0, 0, 1]);

export function crossingScene(look, { from = 0, view, aspect, portal }) {
  const since = Number.isFinite(portal?.t) ? portal.t : 0;
  const spin = portal?.spin ?? FACE_TURN * since;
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
  // through a Rick crossing, the portal’s fluid: its atlases as they come (crossingRift.js)
  const rick = sideOf(look) === 'rickmorty';
  const letGo = [];
  if (rick) {
    const blank = placeholderTexture();
    Object.assign(u, { uSwirl: { value: blank }, uFlow: { value: blank }, uTunnel: { value: blank }, uTunnelFlow: { value: blank }, uHasAtlas: atlasRamp(), uHasTunnel: atlasRamp() });
    letGo.push(
      takeAtlas(undefined, null, (set) => {
        u.uSwirl.value = set.swirl;
        u.uFlow.value = set.flow;
      }, u.uHasAtlas),
      takeTunnel(undefined, null, (set) => {
        u.uTunnel.value = set.tunnel;
        u.uTunnelFlow.value = set.flow;
      }, u.uHasTunnel),
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const frag = rick ? RIFT_FRAG : GATE_FRAG;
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
  // through a Rick crossing, the portal’s light on the traffic and the foes, and on the ride ship in its own scene
  const glow = rick ? [0, 1].map(() => new THREE.DirectionalLight(0xffffff, 0)) : [];
  const riderGlow = rick ? [0, 1].map(() => new THREE.DirectionalLight(0xffffff, 0)) : [];
  const shine = (set, { mouth, wall }, base, at) => {
    [mouth, wall].forEach(({ dir, level, colour }, i) => {
      const l = set[i];
      l.position.set((at?.x ?? 0) + dir[0] * 10, (at?.y ?? 0) + dir[1] * 10, (at?.z ?? 0) + dir[2] * 10);
      l.color.setRGB(colour[0], colour[1], colour[2], THREE.LinearSRGBColorSpace);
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
    objects: [pass, ...lights, ...walls, ...glow, ...(traffic ? [traffic.holder] : []), ...(fire ? [fire.holder] : [])],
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
      // (the ride ship is drawn in a scene of its own: the portal’s light goes in with it, aimed at it)
      if (ship?.scene && ship.holder) {
        for (const l of riderGlow) {
          l.target = ship.holder;
          ship.scene.add(l);
        }
      }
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
      u.uFaceSpin.value = spin + FACE_TURN * clock;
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
      if (rick) {
        const rl = riftLight(clock, { pull: u.uJoin.value * clamp((u.uMouth.value - 0.3) / 1.6), inside: u.uIn.value, out });
        const base = lights[0].intensity;
        shine(glow, rl, base, null);
        if (riderGlow[0].parent) shine(riderGlow, rl, Math.max(1.8, base * 1.65), rider?.holder?.position);
      }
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
      for (const stop of letGo) stop();
      say?.dispose();
      fire?.dispose();
      traffic?.dispose(); // (first: its copies wrap the models’, not freed with the rest)
      for (const l of [...lights, ...walls, ...glow, ...riderGlow]) {
        l.removeFromParent();
        l.dispose();
      }
    },
  };
}
