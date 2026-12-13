// The galaxy map's feel (docs/superpowers/specs/2026-10-08-game-feel-
// design.md, the 2B row): what scene.js's knocks and shakes are made of,
// pure. The shake is lib/three/feel.js's (trauma², held still under reduced
// motion), the universe map's own (universe/flightRig.js's FLIGHT_FEEL: k² ×
// 0.09 world units, decaying 1.4 a second, no roll), and so is the hitstop;
// the touch stick's dead zone is the universe map's too (controls.js's
// stickInput), so the galaxy keeps none of its own.
//
//   MAP_FEEL { offset, decay, roll }: the feel's numbers for the map (the rig's)
//   HITSTOP { kill, crash }: ms the game holds on each (the rig's)
//   knockForce(e, crash) → a bump's or a crash's force for the hit law
//     (lib/impact.js): the speed into it × KNOCK_MASS, full at the crash
//     speed (a bump that doesn't say its speed is guessed by `hard`)
//   atLeast(feel, k): the trauma raised to k (the map's shakes were a
//     floor, `max(shake, k)`, held while a thing goes on; never piled up)

export { FLIGHT_FEEL as MAP_FEEL, HITSTOP } from '../universe/shared/rig';
export const KNOCK_MASS = 50; // × 2.4, the crash speed: 120, the law's full

export function knockForce(e, crash) {
  const speed = e.type === 'crash' ? e.speed ?? crash : e.into ?? (e.hard ? crash * 0.8 : crash * 0.35);
  return Math.max(0, speed) * KNOCK_MASS;
}

export function atLeast(feel, k) {
  const has = feel.state().trauma;
  if (k > has) feel.trauma(k - has);
}
