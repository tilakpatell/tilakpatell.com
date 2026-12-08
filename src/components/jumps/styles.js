// The ways a jump across the map can look. The site's own is the jump to
// lightspeed (components/Hyperspace.jsx); the crews on the universe map each
// go their own way (universe/crews.js says which): Rick's cruiser through a
// portal (PortalJump.jsx), Walt and Jesse's RV by crystallising into Blue
// Sky and shattering out of it (BlueSkyJump.jsx). All of them run on the
// hyperspace jump's timeline, so the pages that ask for one needn't know
// which plays. Pure, so it's tested in Node.

import { T } from '../hyperspace3d/timeline';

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
// first jump fetched then came in seconds after the ship had gone.
const warm = {};
const fetchers = { portal: () => import('./PortalJump'), bluesky: () => import('./BlueSkyJump'), hyper: () => import('../Hyperspace') };
export const warmCrewJump = (style) => {
  const s = jumpStyle(style);
  return fetchers[s]()
    .then((m) => {
      warm[s] = m.default;
    })
    .catch(() => {});
};
// the crew's overlay if it's been fetched, or undefined
export const warmJump = (style) => warm[style];

// the event App.jsx listens for: window.dispatchEvent(jumpEvent(style, {
// onPeak, from, quiet })). `quiet`: without its own sound (the page plays the
// moment's). `onPeak` is called once, when the jump has the screen dark (its
// flash), or when it ends or another takes its place without getting there,
// for a page to change under it; App marks the event `taken` when it will.
// `from`: ms along the timeline it starts at, for a jump whose opening has
// already happened in the scene (the universe map's ship flown into a Rick
// portal drawn in 3D: the goo filling the view is where its jump begins);
// up to the flash at most, so a page waiting on the dark still gets it.
// `to` and `seconds`: where a flight map's jump is going and the seconds
// it's held past its tunnel for its length (lib/flight/jump.js), for the
// caption over it (JumpCaption.jsx); none, no caption.
export const jumpFrom = (ms) => (Number.isFinite(ms) && ms > 0 ? Math.min(ms, T.jump) : 0);
export const jumpEvent = (style = 'hyper', { onPeak, from, quiet = false, to = null, seconds = 0 } = {}) =>
  new CustomEvent('tp:hyperspace', {
    detail: {
      style: jumpStyle(style),
      ...(onPeak ? { onPeak } : {}),
      ...(jumpFrom(from) ? { from: jumpFrom(from) } : {}),
      ...(quiet ? { quiet: true } : {}),
      ...(typeof to === 'string' && to ? { to, seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0 } : {}),
    },
  });
