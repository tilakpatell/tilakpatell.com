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
//   ELEVATE → the switches, in Astra's names: every one of elevate.js's ELEVATIONS
//   `?elevate=` on the address still adds to them (Astra reads both)

// `weather` (2026-12-16, the owner's "the weather needs realism and snow and particle effects"): snow
// lying on the ground drifts and blows in the wind from 5 m/s, falling or not (src/astra/weather.js's
// saltation, white). No height moves. Cost: the weather pass's own particles, drawn now on a cold
// windy world too; none where the wind is calm or no snow lies.
// `relief`, `dunes` (which rides relief) and `cover` are the ground's own (2026-12-16, on the owner's "it looks like
// a painted texture for the ground"): detail from 6 km to 0.75 m, sand seas on dry worlds, and the near ground's
// scanned layers by slope, height and wetness. `relief` and `dunes` move the ground, so they are on for every
// level and thread here, and the ground's version (TERRAIN_VERSION) went to 9 with them.
// Every switch (2026-12-16, the owner's "Why are these switched off nothing should be switched off"): the list is
// Astra's whole ELEVATIONS, written out (this module must not import elevate.js: it is evaluated before Astra reads
// the list), and ./astraSwitches.test.js holds the two equal, so a switch a lane adds to elevate.js is added here in
// the same change, on for every visitor. One that breaks something is fixed, never left off. `plates`, `landforms`
// and `drainage` move the ground: the ground's version (TERRAIN_VERSION) went to 12 with them.
// `streams` alone follows, in its own change, the day #3157 lands: on main it has no footprint gate (10 ms a CPU
// sample, so an orbit map never finishes) and no shader twin (the walker would stand in valleys the picture does
// not draw). It is not kept off: STREAMS_AFTER names it, and the test lets nothing else wait.
export const STREAMS_AFTER = Object.freeze(['streams']);
export const ELEVATE = Object.freeze([
  'plates', 'relief', 'drainage', 'cache', 'cover', 'plants', 'air', 'clouds', 'sea-optics', 'sea-spectrum', 'stars', 'lava',
  'variants', 'dunes', 'weather', 'landforms', 'dunefields', 'lavafields', 'true-ground',
  // `exact-taps` (2026-12-16, one world per seed): the shader's height reads its noise exactly, never through a
  // GPU's 8-bit filter, so every machine draws the ground collision reads (docs/decisions/2026-12-16-one-world-
  // per-seed.md). No CPU height moves: no ground version. Its frame time on the RTX 5090 is still to be taken.
  'exact-taps',
  // `gullies` (2026-12-17, the owner's decision on generated worlds): the relief's water-cut gullies only where the
  // ground falls, so a plain carries none. It moves the ground: TERRAIN_VERSION went to 14 with it.
  'gullies',
  // `host-depth`: Astra writes its depth between the host flight camera's planes and hands the ground's depth
  // texture to the host's hook (`frame.groundDepth`). No CPU height moves: no ground version.
  'host-depth',
]);

// (a page that set its own list first keeps it: the proof pages and the judge)
if (globalThis.__ASTRA_ELEVATE__ == null) globalThis.__ASTRA_ELEVATE__ = [...ELEVATE];
