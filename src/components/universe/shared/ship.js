// The universe's face for the ship you fly, lent to the planet flight, which
// loads it lazily: the same hull, paint and parts the map draws, and its own
// model over it when it comes (heroShip.js). Heavy (the hulls, the yard's
// modules, the cruiser with its crew aboard): never in a first chunk.
//
// And lent to the entry cutscene’s worker, which draws the map’s own ship
// over its film: dressed as the map dresses it, plumes and all, from what the
// page hands it (shipDress.js: none of it reads storage, the device or the page).

export { heroKind, loadHeroShip } from '../heroShip';
export { createPlumes, dressShip, shipMaps } from '../shipDress';
