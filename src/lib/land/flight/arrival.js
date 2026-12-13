// Where the flight starts when a link sends it to a spot (?at=<lat>,<lon>,<bearing>,
// ./spot.js's): low over the spot, heading the way the ship was heading.
//
// A round planet is flown through a chart (./sphere.js's chartOf), and the
// chart is laid round the middle of the cell the spot is in, a cell about
// CHART_CELL a side, not round the spot itself. So everyone who comes down in
// one cell flies one chart, its places where everyone else's are, and meets
// the others in one room (the room is named by the chart: the flight's
// netKeyOf). The ship starts over the spot, within half a cell's diagonal of
// the chart's middle. A plane planet (the seeded thirteen, the named worlds)
// has one chart whatever the spot: the ship starts at the spot's point of the
// window its orbit map was baked from. A gas giant's cloud deck flies as it
// always has.
//
// Pure: runs in Node and in a worker.
//
//   ARRIVE → { up, pitch, speed }: metres over the ground, the nose's pitch, metres a second
//   CHART_CELL → metres: about how far across a chart's cell is
//   chartCellOf(lat, lon, radius) → { key: 'i,j', lat, lon }: the cell a spot is in, and its middle
//   windowPoint(lat, lon) → [x, z]: a spot on a plane planet's orbit map, in the flight's metres
//   landingOf(spec, spot) → { spec, start: [x, z], yaw, chart } | null (none to start from: no spec,
//     no spot, or a cloud deck); `spec` is the one to fly, charted round the cell, its
//     `round.noon` the spot under the sun as the ship dove when the spot names one (a unit
//     vector on its sphere: ../../../components/expanse/flight/skyLook.js's noonOf), and
//     `chart` its cell's key (null on a plane)
//   arrivalShip({ start, yaw }, groundAt) → the ship, low over the start, nose a little down
//   readSpot, spotQuery: ./spot.js's, so the page reads the spot and the chart from here

import { chartedAt } from './generated.js';
import { chartOf, dirOfLatLon, frameAt, unit } from './sphere.js';
import { PLANE_WINDOW } from './orbitMap.js';

export { readSpot, spotQuery } from './spot.js';

export const ARRIVE = { up: 320, pitch: -0.16, speed: 110 };
export const CHART_CELL = 4000; // m

export function chartCellOf(lat, lon, radius) {
  // (bands of latitude about CHART_CELL tall, and twice as many of the same step round;
  // a step's multiples taken as `* n / 180`, so lon 180 is exactly the 2n that wraps to 0)
  const n = Math.max(1, Math.round((Math.PI * radius) / CHART_CELL));
  const i = Math.max(0, Math.min(n - 1, Math.floor(((lat + 90) * n) / 180)));
  const j = (((Math.floor(((lon + 180) * n) / 180)) % (2 * n)) + 2 * n) % (2 * n);
  return { key: `${i},${j}`, lat: -90 + ((i + 0.5) * 180) / n, lon: -180 + ((j + 0.5) * 180) / n };
}

// (the plane bake's window, orbitMap.js's: u from the longitude, v from the latitude, as
// sphere.js's uvOfDir(dirOfLatLon(lat, lon)) gives them, read straight off the degrees so
// the seam and the poles are where the link says)
export const windowPoint = (lat, lon) => [((lon + 180) / 360 - 0.5) * PLANE_WINDOW + 0, ((90 - lat) / 180 - 0.5) * (PLANE_WINDOW / 2) + 0];

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// (the sun where the dive saw it, so the ground's hour is the one seen from orbit)
const withNoon = (spec, noon) =>
  finite(noon?.lat) && finite(noon?.lon) ? { ...spec, round: { ...spec.round, noon: dirOfLatLon(noon.lat, noon.lon) } } : spec;

export function landingOf(spec, spot) {
  if (!spec || spec.soft || !spot || !finite(spot.lat) || !finite(spot.lon)) return null;
  const b = ((finite(spot.bearing) ? spot.bearing : 0) * Math.PI) / 180;
  if (!spec.round) return { spec, start: windowPoint(spot.lat, spot.lon), yaw: -b + 0, chart: null };
  const { radius } = spec.round;
  const c = chartCellOf(spot.lat, spot.lon, radius);
  const charted = withNoon(chartedAt(spec, dirOfLatLon(c.lat, c.lon)), spot.noon);
  const chart = chartOf(charted.round.at, radius);
  const d = dirOfLatLon(spot.lat, spot.lon);
  const start = chart.toChart(d);
  // the bearing read on the chart: a metre that way from the spot, charted (the flight's nose is (−sin yaw, −cos yaw))
  const { east, north } = frameAt(d);
  const step = [0, 1, 2].map((k) => (north[k] * Math.cos(b) + east[k] * Math.sin(b)) / radius);
  const [ax, az] = chart.toChart(unit([d[0] + step[0], d[1] + step[1], d[2] + step[2]]));
  return { spec: charted, start, yaw: Math.atan2(-(ax - start[0]), -(az - start[1])), chart: c.key };
}

export function arrivalShip({ start, yaw }, groundAt) {
  const g = groundAt(start[0], start[1]);
  return { x: start[0], y: (Number.isFinite(g) ? g : 0) + ARRIVE.up, z: start[1], pitch: ARRIVE.pitch, yaw, roll: 0, speed: ARRIVE.speed };
}
