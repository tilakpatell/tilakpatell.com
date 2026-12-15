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
// Drawn into the runtime's half-float chain in scene light and developed in
// its last draw (lib/three/light/develop.js, through the output pass's
// `develop`): a veil of the frame's own blur with no threshold, so a lamp,
// the lava sea and a sun low on ice glow by how bright they are and a white
// wall by almost nothing; an exposure opened for the shade and closed for
// the sunlit ground round it; the filmic map; then the grade. The meter
// still holds bright ground under the map's shoulder (./flightLight.js).
// Every level draws all of it; a weaker chip starts the veil's chain
// smaller and reaches less far.

export const LOOK = {
  art: 'scanned',
  tone: 'house', // (through houseOn, its physical look: the filmic mapper)
  // (the veil: VEIL of the light, no threshold, as far as the level's chain reaches)
  bloom: { threshold: 0, strength: 0.04, radius: 1 },
  why: { bloom: 'a lens scatters a share of all the light it takes, so the veil has no threshold: a lamp glows by its brightness, a white wall by almost nothing (lib/three/light/develop.js)' },
};

// the code-built pieces' colours: snow, snow in shade, rock, ice, deep shadow, the sun's gold, the engines' red, the night
export const STRIP = ['#e9f0f7', '#c4d2e2', '#6b7a8c', '#9fb7d1', '#2b3d55', '#ffd37a', '#ff6b4a', '#1a1f2b'];
