// A fighter launched from a big hull's ventral bay while it holds over a world (./bigHull.js's
// hover): it is released inside the bay, drops clear of the keel under the bay's own light, lights
// its engines once it is a hull's length under, and is flown from there as any fighter is, down
// through ./entry.js's approach to its own landing. The site's own fighter models are flown;
// this places them. Pure. Tested beside.
//
//   LAUNCH → { drop: s, clear: m under the keel before the engines light, bay: m from the hull's
//     middle to the bay, positive aft, height: m above the lowest point }
//   launchAt(t, carrier, fighter) → { x, y, z, pitch, heading, speed, phase: 'bay' | 'drop' | 'away',
//     engines: bool, handOver: bool }
//     carrier: { x, keel, z, heading } (keel: the height of its keel); fighter: { length }
//
// The rule itself is src/lib/flight/carrierLaunch.js's, shared with the Star Destroyer's hangar
// station: this file is the planet flight's name for it.

export { LAUNCH, launchAt } from '../../flight/carrierLaunch';
