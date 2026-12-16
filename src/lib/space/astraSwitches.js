// The switches of Astra's lifted picture the site draws, and their delivery.
//
// Astra reads its switches once, when its first module is evaluated
// (src/astra/elevate.js, from `globalThis.__ASTRA_ELEVATE__`): its shader text
// and its height function are built from them as its modules load. The flight
// reaches Astra's modules by static imports long before it makes a renderer
// (./world.js reads its height, and so do the ground's own files), and so do the
// workers, so a list set as the renderer is loaded arrives after Astra has
// already answered "nothing asked". That was the site until 2026-12-16: the
// levels named four switches and none was on.
//
// So the list is set here, as this module is evaluated, and every site file
// that imports one of Astra's modules imports this one first: a module's
// imports are evaluated in order, so whichever file reaches Astra first, in
// the page or in a worker, has set the list before Astra reads it.
// ./astraSwitches.test.js scans src/ and fails for a file that does not.
//
// The list is one for every level (hosted/levels.js says why): a switch is
// part of the picture, and one that moves the ground must be on for every
// visitor or none.
//
//   ELEVATE → the switches, in Astra's names
//   `?elevate=` on the address still adds to them (Astra reads both)

// `relief`, `dunes` (which rides relief) and `cover` are the ground's own (2026-12-16, on the owner's "it looks like
// a painted texture for the ground"): detail from 6 km to 0.75 m, sand seas on dry worlds, and the near ground's
// scanned layers by slope, height and wetness. `relief` and `dunes` move the ground, so they are on for every
// level and thread here, and the ground's version (TERRAIN_VERSION) went to 9 with them.
// `air` is off (2026-12-16): in the site's hosted flight it drew Astra's whole frame, ground and sky, black
// (Astra's own proof pages draw it), so it stays off until it is seen drawing on the site's own route (#3116's
// decision). The clouds keep Astra's baseline air for their light.
export const ELEVATE = Object.freeze(['plants', 'sea-optics', 'clouds', 'relief', 'dunes', 'cover']);

// (a page that set its own list first keeps it: the proof pages and the judge)
if (globalThis.__ASTRA_ELEVATE__ == null) globalThis.__ASTRA_ELEVATE__ = [...ELEVATE];
