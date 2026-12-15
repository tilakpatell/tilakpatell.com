// A fighter let go from a big hull's ventral bay: held on its clamps, dropped clear of the keel,
// its engines lit once it is clear, and away ahead of the carrier. The one carrier launch of the
// site: a hull hovering over a world drops its fighter by it, and the Star Destroyer's hangar
// station uses it in space, in the ship's own frame (src/runtime/imperial/capital/sortieRules.js).
// It is kept here so that every flight that launches from a carrier shares the one rule. Pure.
//
//   LAUNCH → { hold: s on the clamps, drop: s, clear: m under the keel before the engines light,
//     bay: m from the hull's middle to the bay, positive aft, height: m the bay stands above the
//     keel's lowest point, away: s before the hand-over, g }
//   launchAt(t, carrier, fighter) → { x, y, z, pitch, heading, speed, phase: 'bay' | 'drop' | 'away',
//     engines: bool, handOver: bool }
//     carrier: { x, keel, z, heading } (keel: the height of its keel); fighter: { length }

// On the Imperial model the bay opens from z = -20 to -200, some 70 m
// above the reactor dome at the lowest point of the keel.
export const LAUNCH = Object.freeze({ hold: 1.5, drop: 5, clear: 30, bay: -110, height: 70, away: 3, g: 9.81 });

export function launchAt(t, carrier, fighter) {
  const { hold, drop, clear, bay, away, g } = LAUNCH;
  const h = carrier.heading ?? 0;
  const bx = carrier.x + Math.sin(h) * bay;
  const bz = carrier.z + Math.cos(h) * bay;
  const inBay = carrier.keel + LAUNCH.height + fighter.length * 0.6;
  if (t < hold) return { x: bx, y: inBay, z: bz, pitch: 0, heading: h, speed: 0, phase: 'bay', engines: false, handOver: false };
  const td = t - hold;
  // a free fall, eased off the clamps, until it is `clear` under the keel
  const fall = Math.min(0.5 * g * td * td, inBay - carrier.keel + clear + fighter.length);
  if (td < drop && fall < inBay - carrier.keel + clear) {
    return { x: bx, y: inBay - fall, z: bz, pitch: -0.05 * td, heading: h, speed: g * td, phase: 'drop', engines: false, handOver: false };
  }
  // engines lit: it pitches down and away ahead of the carrier, picking up speed
  const tFall = Math.sqrt((2 * (inBay - carrier.keel + clear)) / g);
  const ta = Math.max(0, td - Math.min(drop, tFall));
  const y0 = carrier.keel - clear;
  const v = g * Math.min(drop, tFall) + 60 * ta;
  const along = 30 * ta * ta;
  return {
    x: bx - Math.sin(h) * along,
    // (the fall's speed carried on, flattening out as the wings take the air)
    y: y0 - (g * Math.min(drop, tFall) * ta) / (1 + 0.3 * ta),
    z: bz - Math.cos(h) * along,
    pitch: -Math.min(0.5, 0.2 + 0.1 * ta),
    heading: h,
    speed: v + 60 * ta,
    phase: 'away',
    engines: true,
    handOver: ta >= away,
  };
}
