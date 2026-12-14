// Astra climate.js, circulation.js and cyclone.js adapted to the game's
// small spheres. All coordinates are body-fixed, time in flight seconds,
// terrain and altitude in metres. Weather never moves the saved ground.
import { temperatureAt } from '../../space/astra.js';

const { abs, asin, atan2, cos, exp, hypot, log, max, min, PI, sin, sqrt } = Math;
const sat = x => min(1, max(0, x));
const ramp = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const field = (x, y, z) => .41 * sin(x + .47*z + sin(y)) + .29 * cos(1.31*y - .68*x + cos(z))
  + .19 * sin(1.59*z - .66*y + .4*x) + .11 * cos(1.77*x + .93*y - .81*z);

// Holland pressure profile. East and north are fractions of the storm's
// radius. Use the physical radius in the Coriolis term, not chart metres.
export function cycloneAt(a, east, north, latitude, intensity, phase) {
  const r = hypot(east, north);
  const side = latitude < 0 ? -1 : 1;
  const theta = atan2(north, east);
  const q = r / (.076 * min(1.48, max(.76, a.spin ** .11 * (1 + .41 * (1 - intensity)))));
  const phi = side * theta + 3.35 * log(.078 + r) - phase;
  const bands = max(ramp(.42, .99, cos(phi)), .78 * ramp(.54, .99, -cos(phi + .3)));
  const eye = 1 - ramp(.36, .8, q);
  const wall = ramp(.55, .91, q) * (1 - ramp(1.09, 1.88, q));
  const rain = sat(wall + .95 * bands * ramp(1.34, 2.91, q) * (1 - ramp(.79, 1.06, r))
    + .31 * (1 - eye) * (1 - ramp(.18, .55, r)));
  const shape = 1.32 + .33 * intensity;
  const ambient = 1000 * a.pressure;
  const deficit = ambient * .097 * intensity ** 1.45;
  const energy = 100 * deficit * shape / max(.01, a.atmosphericDensity);
  const coriolis = 2 * PI * abs(latitude) * r * a.radiusKm * 140 / max(3600, a.spin * 86400);
  const z = min(60, max(.001, q) ** -shape);
  const wind = .875 * (sqrt(energy * z * exp(-z) + coriolis ** 2) - coriolis) * (1 - eye) + 2.1 * eye;
  return { rain, eye, wind, heading: PI/2 - theta - side * (PI/2 + .17 + .16 * ramp(1, 4, q)), pressure: ambient - deficit * (1 - exp(-z)) };
}

export function climateAt(a, [x, y, z], {
  time = 0, sun, h = 0, altitude = 0, moist = .5, water = false, ridge = 0, weather, seaAt,
}) {
  if (!a?.air || !a.pressure) return null;
  const noon = sun ? x * sun[0] + y * sun[1] + z * sun[2] : 0;
  const lat = asin(max(-1, min(1, y))), lon = atan2(z, x);
  const seed = a.seed * .079;
  const day = time / 120;
  const drift = 1.54 * day * a.jet + .8;
  const wave = (k, t, j) => field(x*k + seed + t + j, y*k - 1.91*seed + .53*j + .23*t, z*k + 3.11*seed - .72*t);
  const system = wave(21, drift, 0), front = wave(55, 2.1 * drift, 16);
  const pressure = .62 * system + .26 * front + .12 * wave(132, 5.8 * drift, 4);
  const wet = a.k === 1, ice = a.k === 6;
  // The convergence belt crosses the equator with the seasons. Over warm
  // tropical land the summer pressure gradient reverses the trade winds.
  const summer = sin(time * 2 * PI / 1200 + seed) * sin(a.tilt * PI / 180);
  const tropical = ramp(.07, .18, abs(y)) * (1 - ramp(.36, .62, abs(y)));
  const monsoon = wet && !water ? tropical * ramp(.02, .28, summer * Math.sign(y)) * ramp(.22, .6, moist) : 0;
  const phase = 5 * lon - .94 * day * a.jet + seed + Math.sign(lat) * 1.61;
  const zone = .78 * min(1.18, max(.81, a.spin ** .13));
  const side = abs(lat) - zone - .155 * sin(phase) - .037 * sin(3 * phase + .32 * drift);
  const polar = exp(-((side / .084) ** 2)) * (.66 + .34 * sin(phase - .79));
  const uplift = min(.18, max(-.36, (h - ridge) * .00016));
  const moisture = water ? .84 : sat(moist + uplift + .24 * monsoon);
  const humidity = sat(.13 + .82 * moisture + .18 * pressure - .07 * noon);
  const potential = .14 + .52 * moisture + .92 * pressure + uplift + .05 * noon + .42 * monsoon + .35 * polar;
  const available = wet ? 1 : ice ? sat(a.cloud * 2.5) * ramp(.0003, .025, a.column) : 0;
  let cloud = sat(a.cloud * (.68 + .48 * system) + available * .54 * ramp(.2, .72, potential));
  let rain = available * ramp(.59, .88, potential) * ramp(.12, .55, humidity);
  const lapse = min(9, max(3.8, 6.3 * a.gravity / 9.81));
  const height = max(0, h + altitude) / 1000;
  const local = temperatureAt(a, noon);
  const mean = wet ? a.temp + .27 * (local - a.temp) + 14.8 - 44.4 * y*y + 18 * y * summer : local;
  const temp = max(-273.15, mean - 273.15 - lapse * height - 2 * rain - 3.3 * polar);
  let wind = a.jet * (1.6 + 4.1 * abs(front) + 2.4 * abs(system) + 9.4 * rain + 10.6 * polar) * (water ? 1.33 : 1);
  let heading = (abs(y) < .49 ? -1 : 1) * PI/2 + .37 * sin(phase) + PI * monsoon;
  let storm = false;
  if (wet && a.temp > 278 && a.pressure > .08 && seaAt) {
    // One warm-water track per hemisphere. Test the actual sea mask
    // only near its centre, so it cannot spawn over a continent.
    const b = (y < 0 ? -1 : 1) * (.24 + .065 * sin(seed + day));
    const l = seed - .29 * day * a.jet + (y < 0 ? PI : 0);
    const east = z * cos(l) - x * sin(l);
    const along = x * cos(l) + z * sin(l);
    const north = y * cos(b) - sin(b) * along;
    const r = hypot(east, north) / .14;
    if (along > 0 && r < 1.25 && seaAt([cos(l)*cos(b), sin(b), sin(l)*cos(b)])) {
      const power = ramp(278, 295, a.temp) * (.61 + .39 * sin(seed + 1.7 * day));
      const cell = cycloneAt(a, east/.14, north/.14, sin(b), power, time * .065);
      const mix = (1 - ramp(.72, 1.25, r)) * ramp(0, .39, power);
      rain += (cell.rain - rain) * mix;
      cloud += ((.35 + .65 * cell.rain) * (1 - cell.eye) - cloud) * mix;
      const vx = sin(heading)*wind*(1-mix) + sin(cell.heading)*cell.wind*mix;
      const vz = cos(heading)*wind*(1-mix) + cos(cell.heading)*cell.wind*mix;
      heading = atan2(vx, vz);
      wind = hypot(vx, vz);
      storm = mix > .3;
    }
  }
  const below = altitude < 0 ? 0 : 1 - ramp(2150, 4600, altitude);
  const precipitation = ice && temp > 0 ? 0 : sat(rain * below);
  let kind = precipitation > .01 ? (temp < 0 ? 'snow' : 'rain') : 'none';
  let strength = precipitation;
  if (weather?.kind === 'spores' || weather?.kind === 'ash' || weather?.kind === 'dust') {
    kind = weather.kind;
    strength = below * (.4 + .6 * weather.amount) * sat(.64 + .32 * front + .2 * system);
    if (kind === 'dust') strength *= ramp(2, 6, wind) * (1 - ramp(7, 36, altitude));
  }
  const regime = storm ? 'cyclone' : monsoon > .5 ? 'monsoon' : polar > .54 ? 'front' : kind === 'none' ? 'clear' : kind;
  return { kind, regime, strength, cloud, precipitation, humidity: humidity * available, temp, wind: min(wind, 85), heading };
}
