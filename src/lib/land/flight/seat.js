// How anything stands on a generated planet's ground: the one rule every placed thing keeps
// (clutter, trees, wonders, landmarks), so nothing hovers on a slope's high corner and nothing
// floats. The owner, 2026-12-15: “in the generated worlds there should be no random floating or
// phase through things”.
//
// A thing of footprint radius `r` at (x, z) stands on the lowest ground its footprint covers: its
// middle and points round its rim (one every SEAT_SPACING, `ring` at least; a wide one a ring
// halfway in too), sunk `sink` metres more; the high side is buried
// instead. Heights are read through the one function handed in (`heightAt`), the ground as it is
// drawn: the flight's leaves today, Astra's CPU height when its renderer draws the ground. A
// point with no height (NaN) is passed over (`whole`: it is no seat at all); with none, no seat.
//
// Pure: runs in Node and in a worker. Tested beside.
//
//   SEAT_RING → the fewest points round a footprint's rim; SEAT_SPACING → metres at most between them
//   seatOn(heightAt, x, z, r, { ring, sink, whole }) → { y, low, high } | null: y the foot's height
//     (low, less what a slope hides between the ring's points, less sink), low and high the
//     footprint's lowest and highest ground found
//   CLUTTER_FOOT[kind] → metres: a clutter kind's footprint radius at a row's scale 1, as
//     expanse/flight/ground.js builds its shape (a kit's model stands in the same footprint)

export const SEAT_RING = 8;
export const SEAT_SPACING = 3; // m at most between two points read round a footprint's rim

export function seatOn(heightAt, x, z, r = 0, { ring = SEAT_RING, spacing = SEAT_SPACING, sink = 0, whole = false } = {}) {
  let low = Infinity;
  let high = -Infinity;
  let holes = 0;
  const take = (h) => {
    if (!Number.isFinite(h)) return void holes++;
    if (h < low) low = h;
    if (h > high) high = h;
  };
  take(heightAt(x, z));
  // (round the rim a point every `spacing` at most, `ring` at least; a wide footprint a ring
  // halfway in as well, so a hollow inside it is stood in, not bridged)
  const n = r > 0 ? Math.max(ring, Math.ceil((2 * Math.PI * r) / spacing)) : 0;
  const rings = r > 2 * spacing ? [r, r / 2] : r > 0 ? [r] : [];
  for (const rr of rings) {
    const m = rr === r ? n : Math.max(ring, Math.ceil(n / 2));
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      take(heightAt(x + Math.cos(a) * rr, z + Math.sin(a) * rr));
    }
  }
  if (!Number.isFinite(low) || (whole && holes)) return null;
  // (a slope's lowest point can fall between two of the rim's. On a plane of slope s it is at most
  // r·s·(1 − cos(π / n)) under the lowest found, and the rise found is at least 2·r·s·cos(π / n),
  // so the foot goes the rise found over 2·cos(π / n), times 1 − cos(π / n), deeper)
  const c = Math.cos(Math.PI / Math.max(n, 1));
  const gap = n > 0 ? ((high - low) / (2 * c)) * (1 - c) : 0;
  return { y: low - gap - sink, low, high };
}

export const CLUTTER_FOOT = Object.freeze({ rock: 3.6, spire: 3, debris: 2.4, trunk: 2.6, hive: 9, crystal: 3.2, block: 4.3, tower: 22.7, slab: 22, needle: 9 });
