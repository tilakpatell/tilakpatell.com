// The universe’s face for the entry cutscene’s worker, which draws the map’s
// own ship over its film: dressed as the map dresses it, plumes and all, from
// what the page hands it (shipDress.js: none of it reads storage, the device
// or the page), and its model taken as the map takes it (shipLoad.js). Apart
// from ./ship.js, whose heroShip.js reaches the page’s code (the achievements,
// and React’s refresh in development), which a worker cannot load: nothing
// here reaches a page, now or by a later import() (shared.test.js holds it).

export { createPlumes, dressShip, shipMaps } from '../shipDress';
export { takeShip } from '../shipLoad';
