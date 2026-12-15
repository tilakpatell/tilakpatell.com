// Run with node --test tests/tides.mjs from the source directory.
// These are equilibrium heights, not predictions for a particular port.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix3, Vector3 as V } from 'three'
import { Libration } from '../astronomy.js'
import { AU, DAY, J2000, earth, frame, orbit, rad, solar, updateSolar } from '../catalog.js'
import { tides } from '../tides.js'

const moon = solar[9]
const x = new V(1, 0, 0), y = new V(0, 1, 0), z = new V(0, 0, 1)
const identity = new Matrix3()
const date = utc => (Date.parse(utc) - J2000) / DAY
const near = (actual, expected, tolerance, label) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, got ${actual}`)
const vectorNear = (a, b, eps, label) => near(a.distanceTo(b), 0, eps, label)

test('Lunar orbit uses geocentric kilometres, the scene axes and the Earth–Moon barycentre', () => {
  // Rounded regression snapshots for the bundled geocentric ephemeris.
  // The engine maps equatorial coordinates (X,Y,Z) into scene (X,Z,-Y).
  for (const [day, reference] of [
    [0, [-291560, -76119, 266752]],
    [1, [-229640, -100242, 317808]],
    [20, [-207274, 118515, -271451]]
  ]) vectorNear(orbit(9, day), new V(...reference), 2, 'reference position in km')

  for (const day of [-73048, -1.5, 0, 20.25, 8864.26, 18626]) {
    updateSolar(day)
    const lunar = moon.pos.clone().sub(earth.pos)
    vectorNear(lunar, orbit(9, day), 1e-6, 'Earth-relative Moon')
    vectorNear(earth.pos.clone().addScaledVector(lunar, .0121505856),
      orbit(3, day), 1e-6, 'barycentre')
    near(lunar.length(), Libration(day).dist_km, .01, 'distance in km')
    vectorNear(orbit(9, day, Math.PI), orbit(9, day + moon.period / 2), .01, 'orbit preview phase')
  }
})

test('The lunar near side follows Earth with signed longitude and latitude libration', () => {
  const longitude = [], latitude = []
  for (let day = -40; day <= 400; day += 2.5) {
    const basis = frame(moon, day), local = basis.clone().transpose()
    // The app uses east-positive texture longitude in a reflected basis.
    near(basis.determinant(), -1, 1e-12, 'basis orientation')
    for (const axis of [x, y, z]) {
      vectorNear(axis.clone().applyMatrix3(basis).applyMatrix3(local), axis, 1e-12, 'orthogonality')
    }
    const toEarth = orbit(9, day).normalize().negate().applyMatrix3(local)
    const lon = Math.atan2(toEarth.z, toEarth.x) / rad, lat = Math.asin(toEarth.y) / rad
    const lib = Libration(day)
    // The pole model and the library's libration series differ slightly.
    near(lon, lib.elon, .07, 'sub-Earth longitude in degrees')
    near(lat, lib.elat, .07, 'sub-Earth latitude in degrees')
    longitude.push(lon)
    latitude.push(lat)
  }
  for (const angles of [longitude, latitude]) {
    assert.ok(Math.min(...angles) < -5 && Math.max(...angles) > 5, 'libration must remain visible')
  }
})

test('Lunar sidereal motion, synodic phase, perigee and apogee remain distinct', () => {
  // Integrate signed, unwrapped angles over a year to average orbital eccentricity.
  const span = 365, ranges = []
  let sidereal = 0, synodic = 0, previous, previousDelta
  const longitude = v => Math.atan2(v.y * Math.sin(23.43928 * rad) - v.z * Math.cos(23.43928 * rad), v.x)
  const unwrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  for (let day = 0; day <= span; day++) {
    updateSolar(day)
    const delta = moon.pos.clone().sub(earth.pos), lon = longitude(delta)
    const phase = lon - longitude(earth.pos.clone().negate())
    if (day) {
      sidereal += unwrap(lon - previous)
      synodic += unwrap(phase - previousDelta)
    }
    previous = lon
    previousDelta = phase
    ranges.push(delta.length())
  }
  near(span * 2 * Math.PI / sidereal, 27.32166, .1, 'sidereal month in days')
  near(span * 2 * Math.PI / synodic, 29.53059, .11, 'synodic month in days')
  near(Math.min(...ranges), 357000, 2500, 'closest sampled approach in km')
  near(Math.max(...ranges), 406500, 1800, 'farthest sampled approach in km')
})

test('Mean-distance lunar and solar equilibrium bulges have the correct scale and spring/neap geometry', () => {
  // Controlled fixture with both bodies on the equator at fixed distances.
  // These are independent numerical targets in metres at 6371 km, 9.81 m/s².
  const solarBulge = .164014256935, lunarBulge = .357141445513
  const planet = { k: 1, r: 6371, g: 9.81, localPos: new V(-AU, 0, 0), moons: [] }
  const satellite = { i: 9, localPos: new V() }
  const read = n => tides(planet, n, identity, x)
  near(read(x).level, solarBulge, 1e-10, 'subsolar equilibrium tide')
  near(read(y).level, -solarBulge / 2, 1e-10, 'solar quadrature')
  assert.equal(read(x).moon, null)
  vectorNear(read(x).axis, new V(), 0, 'no phantom moon')

  planet.moons.push(satellite)
  const position = (axis, km = 384400) => satellite.localPos.copy(planet.localPos).addScaledVector(axis, km)
  position(x)
  const spring = read(x)
  near(spring.peak, lunarBulge + solarBulge, 1e-10, 'sum of amplitudes')
  near(spring.level, spring.peak, 1e-12, 'new moon high water')
  near(read(x.clone().negate()).level, spring.level, 1e-12, 'opposite bulge')
  near(read(y).level, -spring.peak / 2, 1e-12, 'spring low water')
  near(spring.illumination, 0, 1e-12, 'new moon')
  near(spring.altitude, 90, 1e-10, 'zenith')
  position(x, -384400)
  near(read(x).illumination, 1, 1e-12, 'full moon')
  near(read(x).altitude, -90, 1e-10, 'nadir')
  near(read(x).level, spring.level, 1e-12, 'full moon high water')
  position(z)
  near(read(x).illumination, .5, 1e-12, 'quarter moon')
  near(read(z).level - read(x).level, 1.5 * (lunarBulge - solarBulge), 1e-10, 'equatorial neap range')
  near(read(x).level + read(y).level + read(z).level, 0, 1e-12, 'degree-two trace')
  position(x, 768800)
  near(read(x).level - solarBulge, lunarBulge / 8, 1e-10, 'inverse cube of distance')
})

test('Earth-fixed moon direction and illuminated fraction agree at opposite syzygies', () => {
  for (const [epoch, phase] of [['2024-04-08T18:20:00Z', 0], ['2025-03-14T06:58:00Z', 1]]) {
    const day = date(epoch)
    updateSolar(day)
    const local = frame(earth, day).transpose(), sun = earth.pos.clone().negate().normalize()
    const result = tides(earth, x, local, sun)
    assert.equal(result.moon, moon)
    vectorNear(result.axis, orbit(9, day).normalize().applyMatrix3(local), 1e-11, 'lunar direction')
    near(result.illumination, phase, .0001, 'illuminated fraction')
    near(result.altitude, Math.asin(result.axis.x) / rad, 1e-10, 'equatorial altitude')
    assert.ok(result.peak > .44 && result.peak < .65)
  }
})

function meanHighTideInterval(series) {
  const peaks = []
  for (let i = 1; i < series.length - 1; i++) {
    const a = series[i - 1], b = series[i], c = series[i + 1]
    if (b > a && b > c) peaks.push(i + .5 * (a - c) / (a - 2 * b + c))
  }
  assert.ok(peaks.length > 340 && peaks.length < 380, 'expected two daily maxima')
  return (peaks.at(-1) - peaks[0]) / (peaks.length - 1)
}

test('A fixed equatorial site resolves M2, S2 and the spring/neap beat', t => {
  const solarOnly = { k: 1, g: earth.g, r: earth.r, moons: [] }
  const lunarSeries = [], solarSeries = []
  for (let hour = 0; hour <= 24 * 184; hour++) {
    const day = hour / 24
    updateSolar(day)
    const local = frame(earth, day).transpose(), sun = earth.pos.clone().normalize().negate()
    solarOnly.localPos = earth.pos
    const solarLevel = tides(solarOnly, x, local, sun).level
    const total = tides(earth, x, local, sun)
    solarSeries.push(solarLevel)
    lunarSeries.push(total.level - solarLevel)
    assert.ok(total.level <= total.peak + 1e-12 && total.level >= -.5 * total.peak - 1e-12)
  }
  const m2 = meanHighTideInterval(lunarSeries), s2 = meanHighTideInterval(solarSeries)
  const beat = 1 / (1 / s2 - 1 / m2) / 24
  near(m2, 12.4206, .008, 'lunar semidiurnal hours')
  near(s2, 12, .002, 'solar semidiurnal hours')
  near(beat, 14.7653, .28, 'spring/neap beat in days')
  t.diagnostic(`M2 ${m2.toFixed(5)} h, S2 ${s2.toFixed(5)} h, beat ${beat.toFixed(4)} d`)
})

test('Generated moons contribute independently, use local positions and respect the display cap', () => {
  const planet = { k: 1, r: 6371, g: 9.81, star: { ms: 1 }, localPos: new V(-AU, 0, 0),
    pos: new V(1e21, 1e21, 1e21), moons: [] }
  const satellite = (axis, km, m) => ({
    m, pos: planet.pos.clone(), localPos: planet.localPos.clone().addScaledVector(axis, km)
  })
  const large = satellite(y, 500000, .02), small = satellite(z, 200000, .004)
  const read = (moons, n = y) => tides({ ...planet, moons }, n, identity, x)
  const both = read([large, small])
  assert.equal(both.moon, small)
  assert.equal(read([small, large]).moon, small)
  vectorNear(both.axis, z, 1e-12, 'direction of strongest forcing')
  near(both.level, read([large]).level + read([small]).level - read([]).level, 1e-12, 'superposition')
  const close = satellite(y, 20000, .02)
  assert.equal(read([close], y).level, 25)
  assert.equal(read([close], z).level, -25)
  const dry = tides(solar[4], y, identity, x)
  assert.equal(dry.level, 0)
  assert.equal(dry.axis.lengthSq(), 0)
})
