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

// `weather` (2026-12-16, the owner's "the weather needs realism and snow and particle effects"): snow
// lying on the ground drifts and blows in the wind from 5 m/s, falling or not (src/astra/weather.js's
// saltation, white). No height moves. Cost: the weather pass's own particles, drawn now on a cold
// windy world too; none where the wind is calm or no snow lies.
//
// `cover` (2026-12-16, the owner's "it looks like a painted texture for the ground", "This is for any
// generated planet"): the near ground per pixel from scanned layers by cause, joined by height, with
// parallax at every level (src/astra/cover.js), and for a world with no water cycle its kind's own
// ground (ice, dry, airless: COVER_KINDS). No height moves. Cost: one array texture, 256 MB at 2,048 px
// a layer on Mid and up and 64 MB at 1,024 on Low, in place of the forest pair it does not load; in the
// near patch nine, four or one samples of the rule table a pixel and three, two or one parallax steps,
// by level. Its frame time on a graphics chip is not measured yet.
export const ELEVATE = Object.freeze(['plants', 'sea-optics', 'air', 'clouds', 'weather', 'cover']);

// (a page that set its own list first keeps it: the proof pages and the judge)
if (globalThis.__ASTRA_ELEVATE__ == null) globalThis.__ASTRA_ELEVATE__ = [...ELEVATE];
