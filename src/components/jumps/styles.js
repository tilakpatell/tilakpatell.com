// The ways a jump across the map can look. The site's own is the jump to
// lightspeed (components/Hyperspace.jsx); the crews on the universe map each
// go their own way (universe/crews.js says which): Rick's cruiser through a
// portal (PortalJump.jsx), Walt and Jesse's RV by crystallising into Blue
// Sky and shattering out of it (BlueSkyJump.jsx). All of them run on the
// hyperspace jump's timeline, so the pages that ask for one needn't know
// which plays. Pure, so it's tested in Node.

import { T } from '../hyperspace3d/timeline';
import { CROSSINGS } from '../hyperspace3d/crossing';
import { keepShader } from './jumpGL';
import { strainOf } from './strain';

export const JUMP_STYLES = ['hyper', 'portal', 'bluesky'];

// a jump style, or the site's own for anything that isn't one
export const jumpStyle = (v) => (JUMP_STYLES.includes(v) ? v : 'hyper');

// Fetch the crew's overlay while its bolt is still on the way out, and keep
// it: App.jsx draws a warmed one at once (warmJump). Through React's lazy
// alone the first jump suspended, and React holds a suspended boundary's
// reveal back about 300 ms, so the overlay came in after the ship had
// reached the mouth.
// The pages warm their crew's as they open (and the universe map Rick's
// portal, which any ship can fly into): fetched only at the shot, it was
// still loading seconds after the ship reached the mouth on a slow line, the
// ship sat in a door gone still, and the overlay came late, over it. The
// site's own too (any style but a crew's): a flight map's hyperspace ship
// plays its launch in the scene and the overlay joins at its flash
// (lib/flight/jump.js), with no drift of its own to load under, and a
// first jump fetched then came in seconds after the ship had gone. A crew's
// shader is linked then too (its overlay's `shader`: jumpGL.js's keepShader),
// so it draws it from its first frame, not a 2D stand-in swapped for it mid-crossing.
const warm = {};
const fetchers = { portal: () => import('./PortalJump'), bluesky: () => import('./BlueSkyJump'), hyper: () => import('../Hyperspace') };
export const warmCrewJump = (style) => {
  const s = jumpStyle(style);
  return fetchers[s]()
    .then((m) => {
      warm[s] = m.default;
      if (m.default?.shader) keepShader(m.default.shader);
    })
    .catch(() => {});
};
// the crew's overlay if it's been fetched, or undefined
export const warmJump = (style) => warm[style];

// the event App.jsx listens for: window.dispatchEvent(jumpEvent(style, {
// onPeak, onExit, from, quiet, ride })). `quiet`: without its own sound (the page plays the
// moment's). `onPeak` is called once, when the jump has the screen dark (its
// flash), or when it ends or another takes its place without getting there,
// for a page to change under it; App marks the event `taken` when it will.
// `onExit`: as a crew's overlay begins its way out (JumpCanvas.jsx's, after
// any hold), for the scene to bring its ship out of the far mouth then;
// never called by the site's own jump, nor by one cut short.
// `from`: ms along the timeline it starts at, for a jump whose opening has
// already happened in the scene (the universe map's ship flown into a Rick
// portal drawn in 3D: the goo filling the view is where its jump begins);
// up to the flash at most, so a page waiting on the dark still gets it.
// `ride`: the ship goes through with the jump, seen ahead of the camera:
// { look: 'hyper' } in the films’ tunnel; or one of the great portals’ four
// crossings, the portal sucking it in and its own picture playing
// (hyperspace3d/crossing.js): 'gate' (the Star Wars gate, into the galaxy),
// 'gatehome' (the galaxy’s gate home), 'rift' (the Curve Rift, into the
// Central Finite Curve), 'rifthome' (Rick’s portal home, out of it). The
// site’s own jump draws it, in 3D only (hyperspace3d/scene.js, its ship from
// lib/jumpShip.js); anything else is no ride.
// `strain`: how hard a black hole had the ship as it went, 0 to 1, for a jump
// that strained against it first (universe/escape.js's strainFor; the galaxy's
// too): the hole carried on over the jump (StrainCover.jsx); none, no strain.
export const jumpFrom = (ms) => (Number.isFinite(ms) && ms > 0 ? Math.min(ms, T.jump) : 0);
export const RIDE_LOOKS = ['hyper', ...CROSSINGS];
export const rideOf = (v) => (v && typeof v === 'object' && RIDE_LOOKS.includes(v.look) ? { look: v.look } : null);
export const jumpEvent = (style = 'hyper', { onPeak, onExit, from, quiet = false, ride, strain, tunnel, seed } = {}) =>
  new CustomEvent('tp:hyperspace', { detail: { style: jumpStyle(style), ...(onPeak ? { onPeak } : {}), ...(typeof onExit === 'function' ? { onExit } : {}), ...(jumpFrom(from) ? { from: jumpFrom(from) } : {}), ...(quiet ? { quiet: true } : {}), ...(rideOf(ride) ? { ride: rideOf(ride) } : {}), ...(strainOf(strain) ? { strain: strainOf(strain) } : {}), ...(typeof tunnel === 'string' && tunnel ? { tunnel } : {}), ...(Number.isFinite(seed) ? { seed } : {}) } });
