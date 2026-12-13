// A ride's other seats: where your crewmate sits while you drive, on a ride
// whose spec lists `seats` ([[x, y, z], …] in its own frame, as its `seat`
// is). None of the galaxy's rides has any, so there the mate waits where you
// got on, as before; the Rick and Morty planets' skiff and sled carry two.
// Pure, tested; scene.js seats the mate by it.
//
//   passengerSeat(spec) → the first of its seats, or null
//   seatAt(at, seat) → [x, y, z] in the world: `at` the ride's { x, y, z, yaw }
//   offAt(at, radius, side) → [x, z] beside it to get off at (side 1 the
//     driver's, -1 the other)

export const passengerSeat = (spec) => (Array.isArray(spec?.seats) && spec.seats.length ? spec.seats[0] : null);

export function seatAt(at, seat) {
  const c = Math.cos(at.yaw);
  const s = Math.sin(at.yaw);
  return [at.x + seat[0] * c + seat[2] * s, at.y + seat[1], at.z - seat[0] * s + seat[2] * c];
}

export function offAt(at, radius, side = 1) {
  const d = (radius + 0.9) * side;
  return [at.x + Math.cos(at.yaw) * d, at.z - Math.sin(at.yaw) * d];
}
