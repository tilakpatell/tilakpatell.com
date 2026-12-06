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
// ship sat in a door gone still, and the overlay came late, over it. Null
// for the site's own jump, which needs no fetching.
const warm = {};
export const warmCrewJump = (style) =>
  style !== 'portal' && style !== 'bluesky'
    ? null
    : (style === 'bluesky' ? import('./BlueSkyJump') : import('./PortalJump'))
        .then((m) => {
          warm[style] = m.default;
        })
        .catch(() => {});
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
export const jumpFrom = (ms) => (Number.isFinite(ms) && ms > 0 ? Math.min(ms, T.jump) : 0);
export const jumpEvent = (style = 'hyper', { onPeak, from, quiet = false } = {}) =>
  new CustomEvent('tp:hyperspace', { detail: { style: jumpStyle(style), ...(onPeak ? { onPeak } : {}), ...(jumpFrom(from) ? { from: jumpFrom(from) } : {}), ...(quiet ? { quiet: true } : {}) } });
