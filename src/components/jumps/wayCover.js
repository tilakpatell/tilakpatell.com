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
//   coverWay(colour, arrival?, { up }?) → takes it (a second take has the latest colour); arrival: the
//     way the next page is come into (universe/playAs.js's arrivalOf), drawn under it (arrival.js);
//     up: the next page is up already (an entry cutscene that couldn't play hands over to the cover
//     after the route has changed: cutscene/Cutscene.jsx), so its world's time to draw starts now
//   liftWay() → lets it go (harmless with none)
//   wayCover() → { colour, id, taken, arrival } | null
//   onWayCover(fn) → off()
//   liftNow({ now, taken, arrived, drawing }) → whether it goes now (pure)
//   carriesOn({ now, arrived, drawing }) → whether its colour carries on into the world's own loading veil (pure)
//   DRAWING: the selector of a world on the page that hasn't drawn its first frame (what the cover
//     waits on; the entry cutscene's overlay asks the same, so the two never disagree on a world's
//     being ready)

export const COVER = Object.freeze({
  most: 8000, // ms at most a cover is held, from its taking (as long as a jump waits for its dark: jumpOut.js's JUMP_WAIT)
  settle: 150, // ms the next page is up before it's taken to have no world to draw (a world near the view says so only once the browser has said it's near: lib/three/useScene)
  wait: 2000, // ms the next page's world has to draw its first frame before its own loading line is shown instead
  read: 1800, // ms at least a world's page is covered once up when the cover says who you are there (its card, whole by 1.05 s: wayCover.css)
});

// a world on the page that hasn't drawn its first frame: useWorld and
// useScene mark their box data-gl="loading" till then, the runtime marks a
// fresh mount's data-fresh, and a world fetching itself shows its loading
// card (worlds/LoadingVeil.jsx) before either (so the cloud waits its
// COVER.wait on it, rather than parting onto the card)
export const DRAWING = 'main [data-gl="loading"], main [data-fresh], main .loading-veil:not(.is-done), main [data-fallback], main .feed-loading, main [data-loading-fallback]';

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

export function coverWay(colour, arrival = null, { up = false } = {}) {
  if (typeof colour !== 'string' || !colour) return;
  clearTimeout(timer);
  held = { colour, id: ++ids, taken: now(), arrival, ...(up ? { up: true } : {}) };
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

// Whether a cover that goes now leaves its colour on in the next page's
// loading veil: it went because the world was slow (up COVER.wait and still
// drawing), not because the page was ready, so the veil comes up in the
// colour the way was taken in rather than in its own dark, till the world has
// drawn (WayCover.jsx, wayCover.css's [data-way-carried]).
export function carriesOn({ now: t, arrived = null, drawing = false }) {
  return Boolean(drawing) && arrived != null && t - arrived >= COVER.wait;
}
