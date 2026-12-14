// The universe's face for its crews' figures, lent to the planet flight's
// walk, which loads it lazily: who steps out of each ship, each one's
// figure in its own model and the body the wardrobe has them in, plainly
// lit (plainCrew.js's loadCrewFigure: the cruiser's two from the Meshy cast
// in its plain paint), the figure built in code that stands in where one
// can't be had, as footScene.js's landing stands one in (footFigures.js's
// built), and which ship the visitor flies (crews.js). It reaches no toon
// ramp: the cast as the map paints it and the classic wardrobe's gear draw
// in one, and stay footScene.js's (crewFigures.js), so the flight, a
// scanned world, keeps to one art. Never footScene.js, whose whole graph
// (the guns, the landings, the physics, the troops) would come with it.

export { PARTY, built as builtFigure } from '../footFigures';
export { loadCrewFigure } from '../plainCrew';
export { SHIP_KEY, parseShip } from '../crews';
// (the gun in a figure's hand, held and aimed as the map's landings hold it, and one alone for a
// view out of their eyes: gunplay.js's, no toon ramp in it)
export { buildGun, createGunplay } from '../gunplay';
