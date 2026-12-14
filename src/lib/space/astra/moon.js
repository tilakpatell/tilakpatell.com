// The Moon's place and turn, for ./catalog.js.
//
// NOT Astra's yet. Astra reads them from the astronomy-engine library it
// carries whole (astra-universe src/astronomy.js, 9,674 lines: GeoMoon at
// :2764, RotationAxis). That library is not a dependency of the site, and a
// dependency gets its stack page before its first import, so until it is
// taken this gives the Moon a mean orbit: the mean elements of the
// Astronomical Almanac's low-precision series (longitude, anomaly and node
// linear in time, the largest term of each of longitude, latitude and
// distance), good to about a degree. Everything else in the port is Astra's
// to the last digit; the Moon is the one body that is not, and the lane's
// hand-off holds it as left.
//
// GeoMoon(days since J2000) → { x, y, z } in AU, J2000 mean equator (as astronomy-engine's)
// RotationAxis('Moon', days) → { north: { x, y, z } (unit, J2000 equator), spin (degrees) }

const RAD = Math.PI / 180;
const AU_KM = 149597870.7;
const TILT = 23.43928 * RAD;

export function GeoMoon(days) {
  const L = (218.316 + 13.176396 * days) * RAD;
  const M = (134.963 + 13.064993 * days) * RAD;
  const F = (93.272 + 13.22935 * days) * RAD;
  const lon = L + 6.289 * RAD * Math.sin(M);
  const lat = 5.128 * RAD * Math.sin(F);
  const r = (385001 - 20905 * Math.cos(M)) / AU_KM;
  const x = r * Math.cos(lat) * Math.cos(lon);
  const ye = r * Math.cos(lat) * Math.sin(lon);
  const ze = r * Math.sin(lat);
  return { x, y: ye * Math.cos(TILT) - ze * Math.sin(TILT), z: ye * Math.sin(TILT) + ze * Math.cos(TILT) };
}

// the IAU's mean pole of the Moon (right ascension 269.9949°, declination 66.5392°) and its prime meridian
export function RotationAxis(body, days) {
  const ra = 269.9949 * RAD;
  const dec = 66.5392 * RAD;
  return { north: { x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) }, spin: 38.3213 + 13.17635815 * days };
}
