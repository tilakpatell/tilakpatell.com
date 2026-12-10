// The colour a page leaves in, held over the change to the next one until
// that page's world has drawn (pages/Universe.jsx: a dive, a portal or a
// crash going on into a place). The map washes out in the cloud's colour,
// and the router keeps it up while the next page's code comes; but the next
// page came up bare, the site's bar on its plain backdrop, for as long as its
// world took to draw its first frame, and only then the world. Held, the
// colour is one sheet from the cloud to the world (WayCover.jsx draws it).
//
// The cover is taken as the page changes, not as the fade starts, so it
// always has a page coming to let it go; and it never outstays COVER.most,
// whatever happens to that page (one that fails, or never comes).
//
//   coverWay(colour, arrival?) → takes it (a second take has the latest colour); arrival: the
//     way the next page is come into (universe/playAs.js's arrivalOf), drawn under it (arrival.js)
//   liftWay() → lets it go (harmless with none)
//   wayCover() → { colour, id, taken, arrival } | null
//   onWayCover(fn) → off()
//   liftNow({ now, taken, arrived, drawing }) → whether it goes now (pure)

export const COVER = Object.freeze({
  most: 8000, // ms at most a cover is held, from its taking (as long as a jump waits for its dark: jumpOut.js's JUMP_WAIT)
  settle: 150, // ms the next page is up before it's taken to have no world to draw (a world near the view says so only once the browser has said it's near: lib/three/useScene)
  wait: 2000, // ms the next page's world has to draw its first frame before its own loading line is shown instead
  read: 1800, // ms at least a world's page is covered once up when the cover says who you are there (its card, whole by 1.05 s: wayCover.css)
});

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

let held = null;
let ids = 0;
let timer = null;
const fns = new Set();
const tell = () => {
  for (const fn of fns) fn();
};

export const wayCover = () => held;

export function onWayCover(fn) {
  fns.add(fn);
  return () => fns.delete(fn);
}

export function liftWay() {
  clearTimeout(timer);
  timer = null;
  if (!held) return;
  held = null;
  tell();
}

export function coverWay(colour, arrival = null) {
  if (typeof colour !== 'string' || !colour) return;
  clearTimeout(timer);
  held = { colour, id: ++ids, taken: now(), arrival };
  timer = setTimeout(liftWay, COVER.most);
  tell();
}

// Whether a cover goes now. `taken`: when it was taken; `arrived`: when the
// next page was first up under it (null: not yet); `drawing`: a world on that
// page hasn't drawn its first frame. It goes once the page has been up
// COVER.settle with nothing left to draw, or COVER.wait after the page came if
// its world is slow (its own loading line is better than a blank colour), and
// never past COVER.most. `hold`: ms at least the page stays covered once up (the
// card saying who you are there, read before the cloud parts; COVER.read).
export function liftNow({ now: t, taken, arrived = null, drawing = false, hold = 0 }) {
  if (t - taken >= COVER.most) return true;
  if (arrived == null) return false;
  const up = t - arrived;
  return (!drawing && up >= Math.max(COVER.settle, hold)) || up >= COVER.wait;
}
