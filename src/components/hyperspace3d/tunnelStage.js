// How a tunnel is handed to the stage (scene.js): the one shape every jump's
// tunnel takes, whatever it is drawn from (today's blue hyperspace; Rick's
// green liquid and the RV's crystal to come). The stage owns the ship, the
// camera, the clock, the hold, the exposure and the fallback; a tunnel owns
// its shape, its movement and its light. (The standard: the ships' manager's
// "one standard for every jump", 17 December 2026.)
//
// A tunnel is an object:
//   name                   its kind ('hyperspace')
//   size                   in metres: { unit, walls: [inner, outer], heart, loop, speed }:
//                          the tube's radius unit, its walls' radii, its radius at the far
//                          end, the length before it repeats, how fast its walls pass
//   seed, level            the trip's seed (the same trip again) and the quality level
//   uniforms, frag         its one full-screen program's (the stage draws it behind the ship)
//   update({ clock, amount, hole })   each frame: its own seconds, how much of it is there
//                          (0 … 1), how far its far end has opened onto the place beyond
//   light(clock, amount)   → { key, walls }: the light it throws on the ship this frame, each
//                          { dir (toward the light, unit), colour ([r, g, b] linear), level }
//   ready                  a promise: its made-ahead parts are here (or failed: it draws anyway)
//   dispose()              frees what it made; once is enough, twice does nothing
//
// The beats, the same in every jump, from the jump's own clock (timeline.js's T):
//   open (the stars stretch), in (the ship goes in, to the flash), inside (to the far end
//   opening), out (through it), arrive (ARRIVE ms, the door shut behind and its light gone)
// beatOf(t) → { beat, into, progress }: which beat, how far through it, how far through the jump
// jumpBeat(), onJumpBeat(fn) → undo, setJumpBeat(b): the running jump's beat, for the page
//   (the stage says it each frame; null between jumps), as jumpCover is said
//
// blueTunnel({ level, seed, load }) → today's blue hyperspace as such a tunnel: tunnel.js's
//   program and tunnelVolume.js's cube (`load`, its loader: tests give their own)
// BLUE_SIZE: its size in metres, and why

import { T, clamp } from './timeline';
import { TUNNEL_FRAG, TUNNEL_LOOK, tunnelUniforms } from './tunnel';
import { BAKE, loadTunnelVolume } from './tunnelVolume';
import { WALL_PASS, heartFlicker, wallPass } from './ridePicture';
import * as THREE from 'three';

export const BEATS = Object.freeze(['open', 'in', 'inside', 'out', 'arrive']);
export const ARRIVE = 600; // ms after the tunnel's end: the door shut behind, its light gone off the hull

const EDGES = [0, T.jump, T.flash, T.tunnel, T.end, T.end + ARRIVE];

export function beatOf(t) {
  const at = Math.max(0, Number(t) || 0);
  let i = BEATS.length - 1;
  while (i > 0 && at < EDGES[i]) i--;
  return { beat: BEATS[i], into: clamp((at - EDGES[i]) / (EDGES[i + 1] - EDGES[i])), progress: clamp(at / EDGES[BEATS.length]) };
}

let now = null;
const hearing = new Set();
export const jumpBeat = () => now;
export function onJumpBeat(fn) {
  hearing.add(fn);
  return () => hearing.delete(fn);
}
// (each frame's; the listeners hear a new beat only, the number goes on in jumpBeat())
export function setJumpBeat(b) {
  const was = now?.beat ?? null;
  now = b ? { beat: b.beat, into: b.into, progress: b.progress } : null;
  if ((now?.beat ?? null) !== was) for (const fn of [...hearing]) fn(now);
}

// The blue tunnel's size. The bake is in tube radii (hyperspace_bake.py); one is 100 m, so its
// clear core is 50 m round the ship and its gas 50 to 120 m out. Chosen so the ships are their
// own sizes in it (src/data/hulls.js): an X-wing, 13.4 m, is a quarter of the core's radius, and
// the Falcon, 34.75 m, over two thirds of it, so the Falcon fills the tube far more and neither
// touches the walls nor is a speck in them. The walls pass at the look's flow, in metres.
const UNIT = 100;
export const BLUE_SIZE = Object.freeze({
  unit: UNIT,
  walls: Object.freeze([BAKE.rhoIn * UNIT, BAKE.rhoOut * UNIT]),
  heart: BAKE.rhoOut * UNIT, // (it does not narrow: its far end is perspective)
  loop: BAKE.period * UNIT,
  speed: ((TUNNEL_LOOK.flow * 0.3) / 0.8) * UNIT, // (tunnelVolume.js reads the cube down at depth * 0.8 + time * flow * 0.3)
});

const unit = (v) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const KEY_DIR = unit([0.04, 0.08, -1]); // (its heart, ahead down the tube, a touch up and over)

// the light the blue tunnel throws on the ship: its heart ahead, the key, flickering; its walls
// as they pass (ridePicture.js's wallPass), two lights taking turns
export function tunnelLight(clock, amount, look = TUNNEL_LOOK) {
  const a = clamp(amount);
  return {
    key: { dir: KEY_DIR, colour: look.core ?? look.pale, level: a * heartFlicker(clock) },
    walls: [0, 1].map((i) => {
      const { dir, level } = wallPass(clock, i);
      return { dir, colour: look.azure ?? look.pale, level: a * WALL_PASS.share * level };
    }),
  };
}

export function blueTunnel({ level, seed = 0, look = TUNNEL_LOOK, load = loadTunnelVolume, view = new THREE.Vector2(1, 1) } = {}) {
  const uniforms = tunnelUniforms(look, view);
  const volume = load(uniforms, level ? { level } : undefined);
  let gone = false;
  return {
    name: 'hyperspace',
    size: BLUE_SIZE,
    seed,
    level: level ?? null,
    uniforms,
    frag: TUNNEL_FRAG,
    volume,
    ready: volume?.done ?? Promise.resolve(),
    update({ clock = 0, amount = 0, hole = 0 } = {}) {
      uniforms.uTime.value = clock;
      uniforms.uAmount.value = amount;
      uniforms.uHole.value = hole;
    },
    light: (clock, amount) => tunnelLight(clock, amount, look),
    dispose() {
      if (gone) return;
      gone = true;
      volume?.dispose?.();
    },
  };
}
