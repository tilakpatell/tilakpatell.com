// The flight's look (components/worlds/looks.js): scanned. Each planet's
// ground is the walkable surfaces' own material (lib/three/groundLook.js:
// the Poly Haven scans of public/cc0/galaxy/ under its palette), its
// landmarks and Coruscant's nearest towers the galaxy's film-made models, on
// the house look; the ship and the rest of the clutter are code-built in
// flat colours from this strip. The house tone (Neutral, through houseOn),
// metered down for bright ground (./flightLight.js). No bloom, still, after
// the high-definition audit asked whether any planet earns it: the flight
// draws straight to the canvas with no chain to bloom in, a lava world's
// glow is its sea's (./water.js's emissive at 0.9: at white's edge in the
// red, not far past it, so a bloom would only haze the shore),
// and a sun low on ice is the sun's disc in the dome, never the ground,
// which the meter now holds under the tone map's shoulder. A planet that
// gets something truly brighter than white (an eruption, a star's flare)
// would be the time to put the flight on the runtime's chain and bloom it.

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: false,
};

// the code-built pieces' colours: snow, snow in shade, rock, ice, deep shadow, the sun's gold, the engines' red, the night
export const STRIP = ['#e9f0f7', '#c4d2e2', '#6b7a8c', '#9fb7d1', '#2b3d55', '#ffd37a', '#ff6b4a', '#1a1f2b'];
