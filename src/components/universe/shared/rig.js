// The universe's face for flying the ship as the universe map flies it, lent
// to every map the ship flies on (the galaxy's star systems, the Curve): the
// flight rig (flightRig.js: the chase camera, how fast feels, the model on
// the ship's pose and its engines), the pilot's hands on the stick
// (controls.js's steerInput), what a ship's tiers make of it and the drive
// they open (ships/profiles.js's coreStats, ship.js's pulsedSpace), and how
// it meets what's solid (handling.js's glance, scrapeSound.js's rasp).
export { FLIGHT_FEEL, HITSTOP, SCRAPE_SHAKE, camFollowK, catchUp, chaseViewOf, cockpitViewOf, createShipFollow, driveShip, feelSpeed, lensOf, newView, poseShip, rushOf } from '../flightRig';
export { steerInput } from '../controls';
export { coreStats } from '../ships/profiles';
export { pulsedSpace } from '../ship';
export { GLANCE, glanceShip } from '../handling';
export { scrapeK, scrapeSound } from '../scrapeSound';
