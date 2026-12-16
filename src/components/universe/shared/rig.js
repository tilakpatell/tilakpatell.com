// The universe's face for flying the ship as the universe map flies it, lent
// to every map the ship flies on (the galaxy's star systems, the Curve): the
// flight rig (flightRig.js: the chase camera, how fast feels, the model on
// the ship's pose and its engines) and the lens it widens from (flight.js's
// FOV), the ship's own step (ship.js: spawn, step, noseOf, SHIP), the
// pilot's hands on the stick (controls.js: steerInput, the settings read,
// the throttle set, the keys that fly), what a ship's tiers make of it and
// the drive they open (ships/profiles.js's coreStats, ship.js's pulsedSpace),
// its engine's sound (sounds.js's shipEngine), and how it meets what's solid
// (handling.js's glance, scrapeSound.js's rasp), the fight round it on its
// clock (handling.js's fightSteps); and what its cockpit's metal
// and glass reflect from the pilot's seat (seatProbe.js), and what its hull
// reflects of the scene round it (skyReflect.js's cube at the ship).
export { FLIGHT_FEEL, HITSTOP, SCRAPE_SHAKE, camFollowK, capitalFlight, catchUp, chaseViewOf, cockpitViewOf, createShipFollow, driveShip, feelSpeed, lensOf, newView, poseShip, rushOf, swapFlight } from '../flightRig';
export { FOV } from '../flight';
// and how fast looks on top of the feel, one set of numbers for every map (speedLook.js), with the dust streaming past (belt.js)
export { SPEED_LOOK, boostingAt, dustToward, fadeFlare, fadeKick, flareShown, readSpeed, shakeAtLeast } from '../speedLook';
export { createDust } from '../belt';
export { keyFlies, padAxes, readControls, steerInput, throttleMem } from '../controls';
export { veilShip } from '../shipSwap'; // (a ship's stand-in hidden till its own model is on)
export { coreStats } from '../ships/profiles';
export { SHIP, cruiseOf, noseOf, pulsedSpace, spawn, step } from '../ship';
export { boostSound, shipEngine } from '../sounds';
export { GLANCE, fightSteps, glanceShip } from '../handling';
export { scrapeK, scrapeSound } from '../scrapeSound';
export { createSeatProbe, createSeatSky, seatProbeLevel } from '../seatProbe';
export { createSkyReflect } from '../skyReflect';
