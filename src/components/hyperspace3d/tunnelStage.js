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
// A jump asks for its tunnel by name (scene.js's run({ tunnel, seed })), one of TUNNELS, each a
// maker fetched ahead: warmTunnel(name) → a promise of the maker (or null), as a page warms its
// jump; tunnelMaker(name) → the maker if it is here, else null, and the stage draws the blue
// one (nothing is fetched or linked at the jump). One line a builder in TUNNELS.
// blueTunnel({ level, seed, load }) → today's blue hyperspace as such a tunnel: tunnel.js's
//   program and tunnelVolume.js's cube (`load`, its loader: tests give their own)
// BLUE_SIZE: its size in metres, and why

import { clamp } from './timeline';
import { TUNNEL_FRAG, TUNNEL_LOOK, tunnelUniforms } from './tunnel';
import { BAKE, loadTunnelVolume } from './tunnelVolume';
import { WALL_PASS, heartFlicker, wallPass } from './ridePicture';
import * as THREE from 'three';

// (the beats are beats.js's, from main: re-exported here, where a tunnel's maker looks)
export { ARRIVE, BEATS, beatOf, jumpBeat, onJumpBeat, setJumpBeat } from './beats';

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

// A ship in the tube at its own size. The stage's units (scene.js's camera, the ship riding
// SHIP_NEAR ahead and a little off the axis) are VIEW_RADIUS to the tube's radius, so in the blue
// tube one is 50 m. A ship bigger than the Falcon widens the tube round it (tubeFor), so none fills
// more of it than the Falcon does: a Star Destroyer, 1,600 m, rides a tube some 4.6 km across.
export const VIEW_RADIUS = 2;
const MOST_SHARE = 34.75 / BLUE_SIZE.unit; // (the Falcon's length, of the tube's radius)
export const tubeFor = (metres) => Math.max(BLUE_SIZE.unit, (Number(metres) || 0) / MOST_SHARE);
// → the ship's length in the stage's units, or null for a ship of no known length
export const shipInTube = (metres) => (Number(metres) > 0 ? (metres / tubeFor(metres)) * VIEW_RADIUS : null);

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

// The tunnels by name: one line a builder (Rick's, `rick`, and the RV's, `rv`, to come from the
// portals builder: `rick: () => import('./rickTunnel').then((m) => m.rickTunnel),`)
export const TUNNELS = Object.freeze({
  hyperspace: () => Promise.resolve(blueTunnel),
});

const makers = new Map([['hyperspace', blueTunnel]]);

export function warmTunnel(name) {
  if (makers.has(name)) return Promise.resolve(makers.get(name));
  const fetch = TUNNELS[name];
  if (!fetch) return Promise.resolve(null);
  return fetch()
    .then((make) => {
      if (typeof make === 'function') makers.set(name, make);
      return makers.get(name) ?? null;
    })
    .catch(() => null);
}

export const tunnelMaker = (name) => makers.get(name ?? 'hyperspace') ?? null;
