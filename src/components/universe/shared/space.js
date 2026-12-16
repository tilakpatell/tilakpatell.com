// The universe's face for its one space: the hand-made places, the sectors
// they sit in and which sector a point is in, and the map's palette, for the
// expanse's generator. palette.js imports nothing, so the worker carries no
// more for it. trenchOf and trenchBand: the trench run's channel round a
// place and the band a ship flies in it, which the galaxy's Death Star cuts
// its own trench to (galaxy/deathStarLook.js); TRENCH_PLATING and
// platingUrls: the trench run's plating, which his walls wear too
// (galaxy/deathStarTrench.js).

export { PLACES, WONDERS, trenchBand, trenchOf } from '../deep';
export { MOVERS, ringAt, systemOf } from '../systems';
export { SECTORS, SECTOR_RADIUS, SUN, mapSectorOf, sectorOf } from '../layout';
export { PALETTE, tint } from '../palette';
export { TRENCH_PLATING, platingUrls } from '../trenchPlating';
