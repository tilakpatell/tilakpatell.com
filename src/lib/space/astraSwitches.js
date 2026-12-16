// The switches of Astra's lifted picture that the site asks for, set before
// any of Astra's modules loads.
//
// Astra reads its switches once, as its first module loads (src/astra/
// elevate.js, from `globalThis.__ASTRA_ELEVATE__`), and builds its shader
// text and picks its CPU paths from them as each module loads after. The
// site's own modules load Astra long before a planet is flown (./world.js
// reads its height and climate for the map), so a list set when the flight
// begins comes too late: until 2026-12-16 the hosted flight set it there, and
// every generated planet was drawn as Astra's baseline with no switch on.
//
// So the list is set here, as this module loads, and every site file that
// imports from src/astra imports this one first (astraSwitches.test.js holds
// each to it; the hosted flight checks what Astra answers before it draws).
// A page or a test that has already set the list keeps its own.
//
// The list is one for every level (components/expanse/flight/hosted/levels.js
// says why: a switch is part of the picture, and one that moves the ground
// must be the same for every visitor) and for the terrain worker, which
// loads Astra's height in its own global and must stand on the same ground.
//
//   ASTRA_SWITCHES → the names, each one of src/astra/elevate.js's ELEVATIONS

export const ASTRA_SWITCHES = Object.freeze(['plants', 'sea-optics', 'air', 'clouds']);

globalThis.__ASTRA_ELEVATE__ ??= [...ASTRA_SWITCHES];
