// What state the sea is in, from the wind over it: how high the waves stand, how long they are, how
// much is wind sea and how much swell from far off, how readily it breaks. Metres, seconds and m/s.
// From Astra's seas (astra-universe, src/seas.js), whose fetch and duration curves are the US Army
// Corps of Engineers' estimates. The swell's bearing and the lattice of waves are the basin's for
// good (its seed's); only their energies answer the weather.
//
//   windWaveHeight(speed, reach, seconds, g?) → metres: the wind sea a wind raises over a fetch
//   seaState(body, wind, rain?, cyclone?, local?) → { seed, g, heading, windHeading, fetch, strength,
//     swell, windHeight, offshore, significant, waveLength, period, windShare, breaking, roughness, fresh }
//     body: { seed, g, pressure }; wind m/s; local: { fresh, reach, depth, duration, windHeading, gust, following }
//   whitecapCover(speed) → 0…1: the share of the sea that is breaking white under a wind
//   seaOf(spec, weathering?, local?) → a generated planet's sea state from its own spec and weather

const { sin, min, max, sqrt, tanh, hypot, PI } = Math;
const sat = (x) => min(1, max(0, x));
export const G_EARTH = 9.80665;
// (the textures' summed root mean square times four: a sea's and a lake's significant height at strength 1)
export const RMS4 = Object.freeze({ salt: 2.11, fresh: 0.139 });
export const STRENGTH = Object.freeze([0.065, 2.74]);
// the weather's wind is kept as a share of this many m/s (./../weathering.js)
export const WIND_FULL = 33;

export function windWaveHeight(speed, reach, seconds, g = G_EARTH) {
  if (!(speed > 0 && reach > 0 && seconds > 0 && g > 0)) return 0;
  const length = (speed * speed) / g;
  return length * min(0.2433, 0.0016 * sqrt(reach / length), 0.0000851 * ((g * seconds) / speed) ** (5 / 7));
}

export function seaState(body, wind, rain = 0, cyclone = 0, local = {}) {
  const seed = body.seed ?? 0, g = max(0.08, body.g || G_EARTH);
  const heading = 0.37 + PI * 1.75 * sin(seed * 0.836 + 2.54);
  const fetch = 1 + 0.14 * sin(seed * 11.27);
  const air = min(1.45, max(0.16, sqrt(max(0, (body.pressure ?? 1) * 1.225) / 1.225)));
  const speed = max(0.01, wind * air), fresh = !!local.fresh;
  const reach = max(1, local.reach ?? (fresh ? 1200 : 320000));
  const duration = max(0, local.duration ?? 24000);
  const windHeight = windWaveHeight(speed, reach, duration, g);
  const depth = max(0.01, local.depth ?? Infinity);
  const factor = max(0.001, tanh(0.833 * ((g * depth) / (speed * speed)) ** 0.375));
  const period = ((7.54 * speed) / g) * factor * tanh((0.077 * ((g * reach) / (speed * speed)) ** 0.25) / factor);
  const waveLength = (g * period * period) / (2 * PI);
  // (waves from far off outlast the wind; a sheltered inlet lets far less of them in)
  const exposure = sqrt(reach / (reach + 19500));
  const background = (local.background ?? 0.84) * fetch * min(1.5, (G_EARTH / g) ** 0.23);
  const residual = local.residual ?? cyclone * 3.9;
  const farSwell = fresh ? 0 : hypot(background, residual) * (0.2 + 0.8 * exposure);
  const offshore = hypot(windHeight, farSwell);
  const significant = min(0.78 * depth, offshore);
  const strength = min(STRENGTH[1], max(STRENGTH[0], significant / (fresh ? RMS4.fresh : RMS4.salt)));
  const steepness = windHeight / max(1, waveLength);
  const opposed = max(0, -(local.following ?? 0));
  const breaking = sat((speed - 3) * 0.049 + max(0, steepness - 0.028) * 3.1 + 0.12 * rain + 0.21 * cyclone + 0.13 * opposed + 0.08 * min(1, residual / 3));
  const windShare = windHeight ** 2 / max(0.0001, offshore ** 2);
  const roughness = sat((speed + 0.24 * max(0, (local.gust ?? wind) - wind)) / 16 + 0.16 * rain + 0.11 * opposed);
  // (the longest cascade's metres: the far swell's own, a share of the whole so the sum stays the sea's)
  const swell = min(0.39 * depth, 0.5 * farSwell) * min(1, significant / max(0.001, offshore));
  return { seed, g, heading, fetch, strength, swell, breaking, windShare, windHeight, offshore, significant,
    depth, reach, period, waveLength, roughness, fresh, speed, windHeading: local.windHeading ?? heading };
}

// Monahan and O’Muircheartaigh’s fit of whitecap cover to the wind at ten metres, W = 3.84e-6 U^3.41.
export function whitecapCover(speed) {
  return sat(3.84e-6 * max(0, speed) ** 3.41);
}

// A generated planet's own: its gravity and air from its physical profile (lib/space/astra.js), its
// wind the weather's where there is weather, else what its sea's chop says of its usual wind.
export function seaOf(spec, weathering, local = {}) {
  const a = spec.astra ?? {};
  const w = spec.water ?? {};
  const fresh = local.fresh ?? w.kind === 'lake';
  const usual = 2 + 14 * (w.chop ?? (fresh ? 0.23 : min(0.92, 0.42 + 0.32 * (a.jet ?? 0.5))));
  const blown = weathering ? WIND_FULL * (weathering.wind ?? 0) : 0;
  const wind = max(blown, weathering ? 0.35 * usual : usual);
  const body = { seed: a.seed ?? ((spec.seed ?? 0) % 1024), g: a.gravity, pressure: a.pressure || 1 };
  return seaState(body, wind, weathering?.rain ?? 0, 0, { ...local, fresh, windHeading: local.windHeading ?? weathering?.heading });
}
