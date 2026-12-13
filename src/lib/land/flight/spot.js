// The spot a link to the flight lands on: where on the planet, which way the
// ship was heading, and where its sun stood overhead as it dove (its noon), as
// the query `?at=<lat>,<lon>,<bearing>[,<noon lat>,<noon lon>]`. Light on
// purpose: the universe writes it through the flight's face on its own page.
//
// Pure: imports nothing.
//
//   spotQuery({ lat, lon, bearing, noon }) → 'at=<lat>,<lon>,<bearing>' (degrees, four places;
//     the bearing clockwise from north, 0 to 360), and ',<lat>,<lon>' after it for a noon
//     ({ lat, lon }: the spot under the sun as the ship dove; none for a world with no sun)
//   readSpot(search) → { lat, lon, bearing, noon: { lat, lon } | null } | null, from a
//     location's search ('?…&at=…'). Each latitude is −90 to 90 and each longitude −180 to
//     180, or nothing is read; the bearing is 0 when left out, and wrapped into 0 to 360; the
//     noon is null when left out (the planet's own seeded one, ../../../components/expanse/
//     flight/skyLook.js). Two, three or five numbers; anything else reads as null.

// (+ 0 turns −0 into 0, so a spot just south of the equator isn't written '-0.0000')
const places = (v) => (Math.round(v * 1e4) / 1e4 + 0).toFixed(4);
const wrap = (deg) => ((deg % 360) + 360) % 360 + 0;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
export const spotQuery = ({ lat, lon, bearing = 0, noon = null }) =>
  `at=${places(lat)},${places(lon)},${places(wrap(bearing))}${finite(noon?.lat) && finite(noon?.lon) ? `,${places(noon.lat)},${places(noon.lon)}` : ''}`;

// a plain decimal, signed, perhaps with an exponent: never '', ' 1', 'NaN' or 'Infinity'
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const numberOf = (s) => {
  if (!NUMBER.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
};

const onSphere = (lat, lon) => lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;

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
  if (parts.length < 2 || parts.length > 5 || parts.length === 4) return null;
  const [lat, lon, bearing, noonLat, noonLon] = parts.map(numberOf);
  if (lat === null || lon === null || (parts.length >= 3 && bearing === null)) return null;
  if (!onSphere(lat, lon)) return null;
  let noon = null;
  if (parts.length === 5) {
    if (noonLat === null || noonLon === null || !onSphere(noonLat, noonLon)) return null;
    noon = { lat: noonLat + 0, lon: noonLon + 0 };
  }
  return { lat: lat + 0, lon: lon + 0, bearing: wrap(bearing ?? 0), noon };
}
