// The spot a link to the flight lands on: where on the planet, and which way
// the ship was heading, as the query `?at=<lat>,<lon>,<bearing>`. Light on
// purpose: the universe writes it through the flight's face on its own page.
//
// Pure: imports nothing.
//
//   spotQuery({ lat, lon, bearing }) → 'at=<lat>,<lon>,<bearing>' (degrees, four places; the
//     bearing clockwise from north, 0 to 360)
//   readSpot(search) → { lat, lon, bearing } | null, from a location's search ('?…&at=…'). The
//     latitude is −90 to 90 and the longitude −180 to 180, or nothing is read; the bearing is
//     0 when left out, and wrapped into 0 to 360. Anything else reads as null.

// (+ 0 turns −0 into 0, so a spot just south of the equator isn't written '-0.0000')
const places = (v) => (Math.round(v * 1e4) / 1e4 + 0).toFixed(4);
const wrap = (deg) => ((deg % 360) + 360) % 360 + 0;

export const spotQuery = ({ lat, lon, bearing = 0 }) => `at=${places(lat)},${places(lon)},${places(wrap(bearing))}`;

// a plain decimal, signed, perhaps with an exponent: never '', ' 1', 'NaN' or 'Infinity'
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const numberOf = (s) => {
  if (!NUMBER.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

export function readSpot(search) {
  if (typeof search !== 'string') return null;
  const pair = search.replace(/^\?/, '').split('&').find((p) => p.startsWith('at='));
  if (!pair) return null;
  let value;
  try {
    value = decodeURIComponent(pair.slice(3));
  } catch {
    return null;
  }
  const parts = value.split(',');
  if (parts.length < 2 || parts.length > 3) return null;
  const [lat, lon, bearing] = parts.map(numberOf);
  if (lat === null || lon === null || (parts.length === 3 && bearing === null)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat: lat + 0, lon: lon + 0, bearing: wrap(bearing ?? 0) };
}
