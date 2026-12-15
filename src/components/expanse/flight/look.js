// The flight's look (components/worlds/looks.js): scanned and physical. Each
// planet's ground is the walkable surfaces' own material
// (lib/three/groundLook.js: the Poly Haven scans of public/cc0/galaxy/ under
// its palette), lit by three's own light with nothing laid over it and mapped
// by the filmic tone mapper at exposure 1 (lib/three/house.js's PHYSICAL,
// through houseOn; docs/decisions/2026-12-14-the-universe-is-photoreal.md),
// metered down for bright ground (./flightLight.js). The far ground is fogged
// by the depth of the planet's own air (./aerial.js, the house's `air`), in
// the sky's colour that way. Its landmarks and Coruscant's nearest towers are
// the galaxy's film-made models. What is still flat colour is owed scanned
// standard materials (docs/superpowers/HANDOFF-flight-light.md, "Left"): the
// stand-in wedge and the shared world's pieces, tinted from this strip; an
// event's, an occurrence's and the life's code-built pieces
// (./eventPlays.js, ./occurrenceScene.js, ./lifeScene.js). A wonder is its
// model, its light copy on Low (./wonderScene.js), and its code-built shape
// only until a file comes.
//
// No bloom, still: the flight draws straight to the canvas with no chain to
// bloom in, a lava world's glow is its sea's (./water.js's emissive at 0.9:
// at white's edge in the red, not far past it), and a sun low on ice is the
// sun's disc in the dome, never the ground, which the meter holds under the
// tone map's shoulder. A lamp's bloom at night is owed with the chain.

export const LOOK = {
  art: 'scanned',
  tone: 'house', // (through houseOn, its physical look: the filmic mapper)
  bloom: false,
};

// the code-built pieces' colours: snow, snow in shade, rock, ice, deep shadow, the sun's gold, the engines' red, the night
export const STRIP = ['#e9f0f7', '#c4d2e2', '#6b7a8c', '#9fb7d1', '#2b3d55', '#ffd37a', '#ff6b4a', '#1a1f2b'];
