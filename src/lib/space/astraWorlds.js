// Astra's worlds for everything generated, the one switch (the owner's rule, 2026-12-15: "Astra is the generator
// for every generated world, behind ASTRA_WORLDS"). Off, the site's own generator makes the map's planets and
// moons and the world landed on, as it always did, to the byte. On, the map's generated bodies are the Astra
// system each id opens (components/expanse/gen/astraBodies.js), a rogue world is Astra's
// (components/expanse/shared/rogues.js), and the flight opens the same world (lib/land/flight/planetSpec.js):
// the planet seen from the map is always the world landed on, so the two halves turn on together, here.
//
// It flips once the judge lane reports no high fault
// (docs/decisions/2026-12-15-generated-worlds-are-astras-behind-one-switch.md). A test of the switched-on
// state mocks this module (`*.astra.test.js`: vi.mock of this file with ASTRA_WORLDS true).
//
// ASTRA_WORLDS → false

export const ASTRA_WORLDS = false;
