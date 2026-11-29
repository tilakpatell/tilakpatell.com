// The universe's face for its crews' figures, lent to the planet flight's
// walk, which loads it lazily: who steps out of each ship and their figures
// in the classic wardrobe (crewFigures.js), and which ship the visitor flies
// (crews.js). Never footScene.js, whose whole graph (the guns, the landings,
// the physics, the troops) would come with it.

export { PARTY, crewCast, loadParty as loadPartyFigure } from '../crewFigures';
export { SHIP_KEY, parseShip } from '../crews';
